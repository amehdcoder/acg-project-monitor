// Server-only helpers for the mobile app's Beneficiary Records operations.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";

import { toMobileQuestions, type MobileQuestionShape } from "./mobile";
import { allowedComponents, resolveAccess, type RecordsAccessShape } from "./mobile-records";

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const order = (value: Raw): number => (typeof value["order"] === "number" ? value["order"] : 0);

export interface RecordsSetup {
  moduleId: string;
  projectId: string;
  title: string;
  statuses: { value: string; label: string; tone: string }[];
  serviceStatuses: { value: string; label: string; tone: string }[];
  components: { key: string; label: string; color: string | null; services: string[]; questions: MobileQuestionShape[] }[];
  sections: { id: string; label: string; questions: MobileQuestionShape[] }[];
}

function statusOptions(raw: unknown): RecordsSetup["statuses"] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!isObject(item)) return [];
    const value = text(item["value"]);
    return value ? [{ value, label: text(item["label"]) ?? value, tone: text(item["tone"]) ?? "neutral" }] : [];
  });
}

/** Reads the project's active Beneficiary Records set-up; the caller's row-level access decides whether it is visible. */
export async function loadRecordsSetup(supabase: SupabaseClient<Database>, projectId: string): Promise<RecordsSetup> {
  const { data, error } = await supabase
    .from("programme_modules")
    .select("id, project_id, name, config")
    .eq("project_id", projectId)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "Beneficiary Records is not set up for this project");
  const config: Raw = isObject(data.config) ? data.config : {};
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  const workflow = isObject(config["workflow"]) ? config["workflow"] : {};
  const branding = isObject(config["branding"]) ? config["branding"] : {};
  const components = list(config["components"])
    .filter((item): item is Raw => isObject(item) && item["hidden"] !== true && !!text(item["key"]))
    .sort((a, b) => order(a) - order(b))
    .map((item) => ({
      key: text(item["key"]) as string,
      label: text(item["label"]) ?? (text(item["key"]) as string),
      color: text(item["color"]),
      services: list(item["services"]).filter((s): s is string => typeof s === "string" && !!s.trim()),
      questions: toMobileQuestions(item["questions"]),
    }));
  const sections = list(config["sections"])
    .filter((item): item is Raw => isObject(item) && item["hidden"] !== true && item["placement"] !== "hidden")
    .sort((a, b) => order(a) - order(b))
    .map((item, index) => ({
      id: text(item["id"]) ?? `section-${index + 1}`,
      label: text(item["label"]) ?? `Section ${index + 1}`,
      questions: toMobileQuestions(item["questions"]),
    }))
    .filter((section) => section.questions.length > 0);
  return {
    moduleId: data.id,
    projectId: data.project_id,
    title: text(branding["title"]) ?? data.name,
    statuses: statusOptions(workflow["statuses"]),
    serviceStatuses: statusOptions(workflow["serviceStatuses"]),
    components,
    sections,
  };
}

/** A stored answer as one readable line; objects and empty values give null. */
export function readableValue(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.trim() || null;
  if (Array.isArray(value)) {
    const parts = value.map((item) => readableValue(item)).filter((item): item is string => !!item);
    return parts.length ? parts.join(", ") : null;
  }
  return null;
}

export interface CaseFacility {
  id: string;
  name: string;
  state: string | null;
  lga: string | null;
  ward: string | null;
}

/** Facilities of the project the caller may record at: every active one for administrators, otherwise those they hold record or manage access to. */
export async function recordableFacilities(supabase: SupabaseClient<Database>, projectId: string, admin: boolean): Promise<CaseFacility[]> {
  const { data, error } = await supabase
    .from("health_facilities")
    .select("id, name, state, lga, ward")
    .eq("project_id", projectId)
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(200);
  if (error) throw error;
  if (admin) return data;
  const levels = await Promise.all(data.map((facility) => supabase.rpc("facility_access_level", { _facility_id: facility.id })));
  return data.filter((_, index) => {
    const level = levels[index]?.data;
    return level === "record" || level === "manage";
  });
}

export interface RecordsAccessFacts {
  admin: boolean;
  access: RecordsAccessShape;
  /** Programme areas the caller is limited to; null means every area. */
  components: string[] | null;
  facilities: CaseFacility[];
}

/** What the caller may see and record in one project's Beneficiary Records, by the web app's rule. */
export async function loadRecordsAccess(supabase: SupabaseClient<Database>, userId: string, projectId: string): Promise<RecordsAccessFacts> {
  const [adminCheck, effective] = await Promise.all([
    supabase.rpc("is_admin", { _user_id: userId }),
    supabase.rpc("effective_programme_permissions", { _uid: userId, _project: projectId }),
  ]);
  if (adminCheck.error) throw adminCheck.error;
  if (effective.error) throw effective.error;
  const admin = adminCheck.data === true;
  const permissions = isObject(effective.data) ? effective.data : null;
  const facilities = await recordableFacilities(supabase, projectId, admin);
  return {
    admin,
    access: resolveAccess({ admin, permissions, facilityCount: facilities.length }),
    components: allowedComponents({ admin, permissions }),
    facilities,
  };
}
