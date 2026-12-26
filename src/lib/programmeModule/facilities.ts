// Registered health facilities, focal persons and facility-scoped helpers for
// the Longitudinal Beneficiary Record.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { cachedRead } from "./offlineReadCache";

export interface FacilityRow {
  id: string;
  name: string;
  /** Short facility code used in beneficiary case IDs, e.g. EEHK. */
  code?: string | null | undefined;
  facility_type: "phc" | "secondary" | "tertiary";
  state: string | null;
  lga: string | null;
  ward: string | null;
  contact_person: string | null;
  contact_phone: string | null;
  latitude?: number | null | undefined;
  longitude?: number | null | undefined;
  /** Storage path (or URL) of the facility logo shown on beneficiary hand cards. */
  logo_url?: string | null | undefined;
}

export type FacilityAccessLevel = "view" | "record" | "manage";

export interface FocalPersonRow {
  id: string;
  facility_id: string;
  user_id: string;
  role: string;
  access_level: FacilityAccessLevel;
  is_active: boolean;
  created_at: string;
}

/** How much of a facility's beneficiary records a team member may work with. */
export const ACCESS_LEVELS: { value: FacilityAccessLevel; label: string; hint: string }[] = [
  { value: "view", label: "View only", hint: "Can read beneficiary records and history." },
  { value: "record", label: "Record services", hint: "Can add services, referrals and follow-ups." },
  { value: "manage", label: "Full management", hint: "Can edit profiles, status and referrals." },
];

export const ACCESS_LEVEL_LABEL: Record<FacilityAccessLevel, string> = {
  view: "View only",
  record: "Record services",
  manage: "Full management",
};

export const FACILITY_TYPE_LABEL: Record<FacilityRow["facility_type"], string> = {
  phc: "Primary Health Centre",
  secondary: "Secondary Health Facility",
  tertiary: "Tertiary Health Facility",
};

export const URGENCY_OPTIONS = [
  { value: "routine", label: "Routine" },
  { value: "urgent", label: "Urgent" },
  { value: "emergency", label: "Emergency" },
];

/** All facilities the signed-in user may see (project register). */
export const useFacilities = (projectId?: string) => {
  const { user } = useAuth();
  const [facilities, setFacilities] = useState<FacilityRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("health_facilities")
      .select("id,name,code,facility_type,state,lga,ward,contact_person,contact_phone,latitude,longitude,logo_url")
      .order("name")
      .limit(2000);
    if (projectId) q = q.or(`project_id.eq.${projectId},project_id.is.null`);
    // Kept on the device per account so offline registration can still pick a facility.
    const { data, fromCache } = user
      ? await cachedRead(`facilities:${projectId || "all"}`, () => q, 12_000, user.id)
      : await q.then((r) => ({ data: r.data, fromCache: false }));
    if (fromCache && data === null) { setLoading(false); return; }
    setFacilities((data as FacilityRow[]) || []);
    setLoading(false);
  }, [projectId, user?.id]);

  useEffect(() => { void load(); }, [load]);

  return { facilities, loading, reload: load };
};

/** Facilities where the signed-in user is an active focal person. */
export const useMyFacilities = () => {
  const [facilityIds, setFacilityIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // getSession works offline; getUser needs the network.
      const { data: sess } = await supabase.auth.getSession();
      const auth = { user: sess.session?.user };
      if (!auth.user) { if (!cancelled) { setFacilityIds([]); setLoading(false); } return; }
      const uid = auth.user.id;
      const { data } = await cachedRead(`my-facilities`, () => supabase
        .from("facility_focal_persons")
        .select("facility_id")
        .eq("user_id", uid)
        .eq("is_active", true), 12_000, uid);
      if (cancelled) return;
      setFacilityIds(((data as { facility_id: string }[]) || []).map((r) => r.facility_id));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  return { facilityIds, loading };
};

/** Access level the signed-in user holds at each facility. */
export const useMyFacilityAccess = () => {
  const { user } = useAuth();
  const [levels, setLevels] = useState<Record<string, FacilityAccessLevel>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLevels({});
    void (async () => {
      if (!user) { if (!cancelled) { setLevels({}); setLoading(false); } return; }
      const { data, fromCache } = await cachedRead(`facility-access:${user.id}`, () => supabase
        .from("facility_focal_persons")
        .select("facility_id,access_level")
        .eq("user_id", user.id)
        .eq("is_active", true));
      if (cancelled) return;
      // No successful read or offline copy: do not interpret failure as unrestricted access.
      if (fromCache && data === null) return;
      const map: Record<string, FacilityAccessLevel> = {};
      for (const r of (data as { facility_id: string; access_level: FacilityAccessLevel }[]) || []) {
        map[r.facility_id] = r.access_level;
      }
      setLevels(map);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  return { levels, loading };
};
