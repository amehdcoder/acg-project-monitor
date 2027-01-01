import { useState, useCallback, useEffect, memo, useMemo, useRef } from "react";
import { microplanArtwork } from "./microplanArtwork";
import { useAuth } from "@/hooks/useAuth";
import { readDeviceSession } from "@/lib/deviceSession";
import type { ProjectScope } from "@/lib/projectScope";
import MicroplanWizardChrome from "./MicroplanWizardChrome";
import ScrollRail from '@/components/ProgrammeModule/ScrollRail';
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, ChevronsUpDown, MapPin, Navigation, Building2, Users, Shield, UserCheck, Save, X, Calendar, Info, Eye, Plus } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { getAllStates, getLGAsForState, getWardsForLGA } from "@/lib/nigeriaAdminData";
import { useProjectScope } from "@/hooks/useProjectScope";
import { filterStates, filterLgas, filterWards } from "@/lib/projectScope";
import { getHealthFacilitiesByWard, getSettlements, getGrid3FacilitiesWithCoords, getGrid3SettlementsWithCoords, FacilityWithCoords } from "@/lib/grid3NigeriaData";
import LinkedFencedCommunitiesPanel, { FencedCommunity } from "./LinkedFencedCommunitiesPanel";
import MicroplanBankingFields from "./MicroplanBankingFields";
import { Field, SearchableFieldCombobox, nativeSelectClass } from "./microplanFormParts";
import MicroplanSettlementCards, { SettlementSummary } from "./MicroplanSettlementCards";
import type { MdaType } from "@/lib/microplanning/settlementEntry";
import { resizeSettlementUnits, newEntryId, settlementEntries, settlementHasData, settlementProblem, settlementTotals, SETTLEMENT_MAX, type SettlementEntry, type SettlementUnit } from "@/lib/microplanning/settlementEntry";
import { useMicroplanBanks } from "@/hooks/useMicroplanBanks";
import { microplanBankingSchema, validatedCddDetails, cddLegacyColumns, cddDetailsFromLegacy, type CddDetail } from "@/lib/microplanning/banking";
import { Trash2 } from "lucide-react";

const MDA_CHOICES: { value: MdaType; title: string; note: string; icon: typeof Eye }[] = [
  { value: "trachoma", title: "Trachoma MDA", note: "Population by trachoma age group: 0–5 months, 6 months–6 years, 7–14 years and 15+", icon: Eye },
  { value: "standard", title: "Standard MDA", note: "Population by standard age group: 0–4, 5–14 and 15+ years", icon: Users },
];

interface MicroplanEntryFormProps {
  projectId: string;
  initialData?: Partial<MicroplanFormData> | undefined;
  onSubmit: (data: MicroplanFormData) => Promise<void>;
  /**
   * Saves a community recorded by its settlements: the community's own entry first, then one per settlement, each
   * with its id and mark. The question about settlements is asked only where this is given.
   */
  onSubmitSettlements?: ((entries: SettlementEntry[]) => Promise<void>) | undefined;
  onCancel: () => void;
  isSubmitting?: boolean | undefined;
  scopeOverride?: ProjectScope | undefined;
  accountFree?: boolean | undefined;
  /** The kind of MDA a new entry starts on when this device has not chosen one yet (the project's own target). */
  defaultMdaType?: MdaType | undefined;
}

export interface MicroplanFormData {
  state: string;
  lga: string;
  ward: string;
  flhf_name: string;
  flhf_incharge_name: string;
  flhf_incharge_phone: string;
  flhf_account_name: string;
  flhf_account_number: string;
  flhf_bank: string;
  community_name: string;
  community_leader_name: string;
  community_leader_phone: string;
  community_distance_to_flhf_km: number | null;
  settlement_name: string;
  settlement_mai_unguwa: string;
  settlement_distance_to_flhf_km: number | null;
  terrain_type: string;
  accessibility: string;
  security_clearance: string;
  estimated_total_population: number | null;
  estimated_children_5_14: number | null;
  estimated_adults_15_plus: number | null;
  estimated_children_0_4: number | null;
  number_of_households: number | null;
  trachoma_0_5_months: number | null;
  trachoma_6m_6y: number | null;
  trachoma_7_14y: number | null;
  trachoma_15_plus: number | null;
  trachoma_1_9_male: number | null;
  trachoma_1_9_female: number | null;
  cdd_names: string;
  cdd_phone_numbers: string;
  cdd_account_name: string;
  cdd_account_number: string;
  cdd_bank: string;
  cdd_from_community: boolean;
  cdd_details: CddDetail[];
  community_latitude: number | null;
  community_longitude: number | null;
  community_gps_accuracy: number | null;
  settlement_latitude: number | null;
  settlement_longitude: number | null;
  flhf_latitude: number | null;
  flhf_longitude: number | null;
  campaign_type: string;
  notes: string;
  year_of_microplanning: number | null;
  population_source: string;
  /** The kind of MDA the entry plans for, as chosen on the form. */
  mda_type?: MdaType | null | undefined;
  // Disability disaggregation (by disability type)
  pwd_total: number | null;
  pwd_visual: number | null;
  pwd_hearing: number | null;
  pwd_physical: number | null;
  pwd_intellectual: number | null;
  pwd_communication: number | null;
  pwd_selfcare: number | null;
  pwd_albinism: number | null;
}

const defaultFormData: MicroplanFormData = {
  state: "", lga: "", ward: "",
  flhf_name: "", flhf_incharge_name: "", flhf_incharge_phone: "",
  flhf_account_name: "", flhf_account_number: "", flhf_bank: "",
  community_name: "", community_leader_name: "", community_leader_phone: "",
  community_distance_to_flhf_km: null,
  settlement_name: "", settlement_mai_unguwa: "",
  settlement_distance_to_flhf_km: null,
  terrain_type: "", accessibility: "", security_clearance: "",
  estimated_total_population: null, estimated_children_5_14: null,
  estimated_adults_15_plus: null, estimated_children_0_4: null,
  number_of_households: null,
  trachoma_0_5_months: null, trachoma_6m_6y: null,
  trachoma_7_14y: null, trachoma_15_plus: null,
  trachoma_1_9_male: null, trachoma_1_9_female: null,
  cdd_names: "", cdd_phone_numbers: "", cdd_from_community: false, cdd_details: [],
  cdd_account_name: "", cdd_account_number: "", cdd_bank: "",
  community_latitude: null, community_longitude: null, community_gps_accuracy: null,
  settlement_latitude: null, settlement_longitude: null,
  flhf_latitude: null, flhf_longitude: null,
  campaign_type: "ntd", notes: "",
  year_of_microplanning: new Date().getFullYear(),
  population_source: "",
  pwd_total: null, pwd_visual: null, pwd_hearing: null, pwd_physical: null,
  pwd_intellectual: null, pwd_communication: null, pwd_selfcare: null, pwd_albinism: null,
};

const Section = memo(({ id, title, icon: Icon, children, number }: { id?: string | undefined; title: string; icon: any; children: React.ReactNode; number?: number | undefined }) => {
  const art = microplanArtwork[id || ""];
  return <section id={`section-${id}`} className={`microplan-section microplan-tone-${id}`}>
    <div className="microplan-section-heading">
      {art && <img src={art.image} alt="" width={512} height={256} loading="lazy" className="microplan-section-photo" />}
      <div className="microplan-section-copy"><span className="microplan-section-number">{number || art?.number || <Icon className="h-4 w-4" />}</span><div><h2>{title}</h2><p>{art?.description}</p></div></div>
    </div>
    <div className="microplan-section-fields">{children}</div>
  </section>;
});
Section.displayName = "Section";

// Section ids used by the wizard chrome to anchor / navigate between steps.
export const MICROPLAN_WIZARD_SECTIONS = [
  { id: "campaign",     title: "Campaign & Year" },
  { id: "admin",        title: "Administrative Hierarchy" },
  { id: "flhf",         title: "Frontline Health Facility" },
  { id: "community",    title: "Community Information" },
  { id: "settlement",   title: "Settlement Information" },
  { id: "terrain",      title: "Terrain & Accessibility" },
  { id: "population",   title: "Estimated Population" },
  { id: "disability",   title: "Disability Disaggregation" },
  { id: "trachoma", title: "Trachoma" },
  { id: "cdd",          title: "CDD Information" },
  { id: "notes",        title: "Additional Notes" },
] as const;

// Haversine distance calculation (returns km)
const haversineDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // Round to 1 decimal
};

// The steps of a community recorded by its settlements: its own terrain, people, disability and CDD steps give way to one for the settlements.
const SETTLEMENT_WIZARD_SECTIONS = [
  { id: "campaign", title: "Campaign & Year" },
  { id: "admin", title: "Administrative Hierarchy" },
  { id: "flhf", title: "Frontline Health Facility" },
  { id: "community", title: "Community Information" },
  { id: "settlement", title: "Settlements", icon: MapPin },
  { id: "notes", title: "Additional Notes", icon: Info },
];

const MicroplanEntryForm = ({ projectId, initialData, onSubmit, onSubmitSettlements, onCancel, isSubmitting, scopeOverride, accountFree = false, defaultMdaType }: MicroplanEntryFormProps) => {
  const { user } = useAuth();
  const device = accountFree ? readDeviceSession() : null;
  const { banks, addBank } = useMicroplanBanks(projectId, accountFree ? undefined : user?.id, device?.deviceId);
  const draftKey = `microplan:draft:${accountFree ? `device:${device?.deviceId}` : user?.id || 'signed-out'}:${projectId}:${(initialData as any)?.id || 'new'}`;
  const [form, setForm] = useState<MicroplanFormData>(() => {
    try { const draft = localStorage.getItem(draftKey); if (draft) return { ...defaultFormData, ...JSON.parse(draft) }; } catch { /* unavailable */ }
    const base = { ...defaultFormData, ...initialData } as MicroplanFormData;
    return { ...base, cdd_details: cddDetailsFromLegacy(base) };
  });
  // A community with settlements under it is recorded settlement by settlement; a saved entry is edited as it is.
  const canSettle = !!onSubmitSettlements && !(initialData as any)?.id;
  const settlementDraftKey = `${draftKey}:settlements`;
  const [settlementDraft] = useState<{ on: boolean; units: SettlementUnit[] }>(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(settlementDraftKey) || "null");
      if (kept && Array.isArray(kept.units)) return { on: kept.on === true, units: kept.units as SettlementUnit[] };
    } catch { /* unavailable */ }
    return { on: false, units: [] };
  });
  const [hasSettlements, setHasSettlements] = useState(settlementDraft.on);
  const [units, setUnits] = useState<SettlementUnit[]>(settlementDraft.units);
  const [countText, setCountText] = useState(settlementDraft.units.length ? String(settlementDraft.units.length) : "");
  const [openUnit, setOpenUnit] = useState<string | null>(settlementDraft.units[0]?.key ?? null);
  const settleMode = canSettle && hasSettlements;
  // A new entry names settlements only through the settlements switch; an entry being edited keeps its own settlement step.
  const ownSettlement = !canSettle;
  const step = (number: number) => (ownSettlement ? number : number - 1);
  // The id each entry is saved under, kept while the form is open so saving again after a failure adds nothing twice.
  const entryIds = useRef(new Map<string, string>());
  useEffect(() => {
    if (!canSettle) return;
    try { localStorage.setItem(settlementDraftKey, JSON.stringify({ on: hasSettlements, units })); } catch { /* unavailable */ }
  }, [canSettle, settlementDraftKey, hasSettlements, units]);
  useEffect(() => { if (units.length) setCountText(String(units.length)); }, [units.length]);
  
  /** Sets how many settlements there are: blank ones are added at the end, the last ones are taken off after asking. */
  const applySettlementCount = (text: string) => {
    setCountText(text);
    const asked = Number(text);
    if (text.trim() === "" || !Number.isInteger(asked) || asked < 1) return;
    const want = Math.min(asked, SETTLEMENT_MAX);
    const dropped = units.slice(want).filter(settlementHasData);
    if (dropped.length && !window.confirm(`This removes ${dropped.length} settlement${dropped.length === 1 ? "" : "s"} already filled in (${dropped.map(unit => unit.settlement_name.trim() || "unnamed").join(", ")}). Continue?`)) {
      setCountText(String(units.length));
      return;
    }
    const next = resizeSettlementUnits(units, want);
    setUnits(next);
    if (want !== asked) setCountText(String(want));
    if (!next.some(unit => unit.key === openUnit)) setOpenUnit((next.find(unit => !unit.settlement_name.trim()) ?? next[0])?.key ?? null);
  };
  const formScrollRef = useRef<HTMLFormElement | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  useEffect(() => {
    try { localStorage.setItem(draftKey, JSON.stringify(form)); setLastSavedAt(Date.now()); }
    catch { setLastSavedAt(null); }
  }, [form, draftKey]);
  const [wardPickerOpen, setWardPickerOpen] = useState(false);
  // The kind of MDA decides which age groups the population is asked in. A saved entry shows the kind its figures
  // are in; a new one starts on the kind last chosen here for this project, then the project's own.
  const isSavedEntry = !!(initialData as any)?.id;
  const mdaKey = `microplan:mda:${accountFree ? `device:${device?.deviceId}` : user?.id || 'signed-out'}:${projectId}`;
  const [mdaType, setMdaType] = useState<MdaType | null>(() => {
    const saved = (initialData as any)?.mda_type;
    if (saved === "trachoma" || saved === "standard") return saved;
    if (isSavedEntry) return [form.trachoma_0_5_months, form.trachoma_6m_6y, form.trachoma_7_14y, form.trachoma_15_plus, form.trachoma_1_9_male, form.trachoma_1_9_female].some(value => value != null) ? "trachoma" : "standard";
    try { const kept = localStorage.getItem(mdaKey); if (kept === "trachoma" || kept === "standard") return kept; } catch { /* unavailable */ }
    return defaultMdaType ?? null;
  });
  const chooseMda = (kind: MdaType) => {
    setMdaType(kind);
    if (!isSavedEntry) try { localStorage.setItem(mdaKey, kind); } catch { /* unavailable */ }
  };
  const showTrachoma = mdaType === "trachoma";
  // Every settlement card follows the form's kind of MDA.
  const mdaUnits = useMemo(() => units.map(unit => (unit.trachoma_enabled === showTrachoma ? unit : { ...unit, trachoma_enabled: showTrachoma })), [units, showTrachoma]);
  const settlementTotalsNow = useMemo(() => settlementTotals(mdaUnits), [mdaUnits]);

  // GRID3 data with coordinates
  const [grid3Facilities, setGrid3Facilities] = useState<FacilityWithCoords[]>([]);
  const [grid3Settlements, setGrid3Settlements] = useState<FacilityWithCoords[]>([]);

  // Project geographic scope (limits the State/LGA/Ward cascade)
  const { scope: loadedScope } = useProjectScope(accountFree ? null : projectId);
  const scope = scopeOverride || loadedScope;

  // Cascaded admin hierarchy, restricted to the project's scope
  const allStates = filterStates(getAllStates(), scope);
  const lgaOptions = form.state ? filterLgas(form.state, getLGAsForState(form.state), scope) : [];
  const wardOptions = form.state && form.lga ? filterWards(form.state, form.lga, getWardsForLGA(form.state, form.lga), scope) : [];

  // Load GRID3 facilities when state/lga/ward changes
  useEffect(() => {
    if (!form.state || !form.lga) { setGrid3Facilities([]); return; }
    getGrid3FacilitiesWithCoords(form.state, form.lga, form.ward || undefined)
      .then(setGrid3Facilities)
      .catch(() => setGrid3Facilities([]));
  }, [form.state, form.lga, form.ward]);

  // Load GRID3 settlements when state/lga/ward changes
  useEffect(() => {
    if (!form.state || !form.lga) { setGrid3Settlements([]); return; }
    getGrid3SettlementsWithCoords(form.state, form.lga, form.ward || undefined)
      .then(setGrid3Settlements)
      .catch(() => setGrid3Settlements([]));
  }, [form.state, form.lga, form.ward]);

  // Build FLHF options — merge GRID3 JSON data with legacy static data
  const flhfOptionsWithCoords = useMemo(() => {
    // Start with GRID3 JSON entries (have coords)
    const map = new Map<string, FacilityWithCoords>();
    for (const f of grid3Facilities) {
      map.set(f.name.toLowerCase(), f);
    }
    // Add legacy static entries (no coords) if not already present
    const legacyNames = (form.state && form.lga && form.ward) ? getHealthFacilitiesByWard(form.state, form.lga, form.ward) : [];
    for (const name of legacyNames) {
      if (!map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { name, latitude: null, longitude: null });
      }
    }
    return Array.from(map.values());
  }, [grid3Facilities, form.state, form.lga, form.ward]);

  const flhfOptions = useMemo(() => flhfOptionsWithCoords.map(f => f.name), [flhfOptionsWithCoords]);


  // Build Settlement options — merge GRID3 JSON with legacy
  const settlementOptionsWithCoords = useMemo(() => {
    const map = new Map<string, FacilityWithCoords>();
    for (const s of grid3Settlements) {
      map.set(s.name.toLowerCase(), s);
    }
    // Legacy settlement data
    const legacyNames = form.community_name ? getSettlements(form.community_name) : [];
    for (const name of legacyNames) {
      if (!map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { name, latitude: null, longitude: null });
      }
    }
    return Array.from(map.values());
  }, [grid3Settlements, form.community_name]);

  const settlementOptions = useMemo(() => settlementOptionsWithCoords.map(s => s.name), [settlementOptionsWithCoords]);

  const set = useCallback((field: keyof MicroplanFormData, value: any) => {
    setForm(prev => ({ ...prev, [field]: value }));
  }, []);

  const setNum = useCallback((field: keyof MicroplanFormData, value: string) => {
    setForm(prev => ({ ...prev, [field]: value === "" ? null : Number(value) }));
  }, []);

  // Cascade: when state changes, clear LGA, ward, and downstream fields
  const handleStateChange = useCallback((state: string) => {
    setWardPickerOpen(false);
    setForm(prev => ({ ...prev, state, lga: "", ward: "", flhf_name: "", flhf_account_name: "", flhf_account_number: "", flhf_bank: "", community_name: "", settlement_name: "", flhf_latitude: null, flhf_longitude: null, settlement_latitude: null, settlement_longitude: null }));
  }, []);

  const handleLgaChange = useCallback((lga: string) => {
    setWardPickerOpen(false);
    setForm(prev => ({ ...prev, lga, ward: "", flhf_name: "", flhf_account_name: "", flhf_account_number: "", flhf_bank: "", community_name: "", settlement_name: "", flhf_latitude: null, flhf_longitude: null, settlement_latitude: null, settlement_longitude: null }));
  }, []);

  // When ward changes, clear FLHF, Community, Settlement
  const handleWardSelect = useCallback((ward: string) => {
    setForm(prev => ({ ...prev, ward, flhf_name: "", flhf_account_name: "", flhf_account_number: "", flhf_bank: "", community_name: "", settlement_name: "", flhf_latitude: null, flhf_longitude: null, settlement_latitude: null, settlement_longitude: null }));
    setWardPickerOpen(false);
  }, []);

  // Auto-compute community distance to FLHF using Haversine
  useEffect(() => {
    if (form.community_latitude && form.community_longitude && form.flhf_latitude && form.flhf_longitude) {
      const dist = haversineDistance(form.community_latitude, form.community_longitude, form.flhf_latitude, form.flhf_longitude);
      setForm(prev => ({ ...prev, community_distance_to_flhf_km: dist }));
    }
  }, [form.community_latitude, form.community_longitude, form.flhf_latitude, form.flhf_longitude]);

  // Auto-compute settlement distance to FLHF using Haversine
  useEffect(() => {
    if (form.settlement_latitude && form.settlement_longitude && form.flhf_latitude && form.flhf_longitude) {
      const dist = haversineDistance(form.settlement_latitude, form.settlement_longitude, form.flhf_latitude, form.flhf_longitude);
      setForm(prev => ({ ...prev, settlement_distance_to_flhf_km: dist }));
    }
  }, [form.settlement_latitude, form.settlement_longitude, form.flhf_latitude, form.flhf_longitude]);

  // Auto-populate total population from the standard age disaggregation
  useEffect(() => {
    const c04 = form.estimated_children_0_4 ?? 0;
    const c514 = form.estimated_children_5_14 ?? 0;
    const a15 = form.estimated_adults_15_plus ?? 0;
    if (form.estimated_children_0_4 !== null || form.estimated_children_5_14 !== null || form.estimated_adults_15_plus !== null) {
      const total = c04 + c514 + a15;
      if (total > 0) {
        setForm(prev => ({ ...prev, estimated_total_population: total }));
      }
    }
  }, [form.estimated_children_0_4, form.estimated_children_5_14, form.estimated_adults_15_plus]);

  // Auto-populate total population from trachoma age disaggregation when trachoma section is active
  useEffect(() => {
    if (!showTrachoma) return;
    const t1 = form.trachoma_0_5_months ?? 0;
    const t2 = form.trachoma_6m_6y ?? 0;
    const t3 = form.trachoma_7_14y ?? 0;
    const t4 = form.trachoma_15_plus ?? 0;
    if (form.trachoma_0_5_months !== null || form.trachoma_6m_6y !== null || form.trachoma_7_14y !== null || form.trachoma_15_plus !== null) {
      const total = t1 + t2 + t3 + t4;
      if (total > 0) {
        setForm(prev => ({ ...prev, estimated_total_population: total }));
      }
    }
  }, [form.trachoma_0_5_months, form.trachoma_6m_6y, form.trachoma_7_14y, form.trachoma_15_plus, showTrachoma]);

  const captureGPS = useCallback((latField: keyof MicroplanFormData, lngField: keyof MicroplanFormData, accField?: keyof MicroplanFormData) => {
    if (!navigator.geolocation) {
      toast({ title: "GPS not available", variant: "destructive" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm(prev => ({
          ...prev,
          [latField]: pos.coords.latitude,
          [lngField]: pos.coords.longitude,
          ...(accField ? { [accField]: pos.coords.accuracy } : {}),
        }));
        toast({ title: "📍 GPS captured", description: `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}` });
      },
      (err) => toast({ title: "GPS Error", description: err.message, variant: "destructive" }),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }, []);


  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.state || !form.lga || !form.ward || !form.flhf_name || !form.community_name) {
      toast({ title: "Required fields missing", description: "State, LGA, Ward, FLHF, and Community are required.", variant: "destructive" });
      return;
    }
    if (!mdaType) {
      toast({ title: "Choose the type of MDA", description: "Pick Trachoma MDA or Standard MDA so the population is asked in the right age groups.", variant: "destructive" });
      formScrollRef.current?.querySelector('#section-campaign')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (settleMode) {
      const at = (selector: string) => formScrollRef.current?.querySelector(selector)?.scrollIntoView({ block: 'center' });
      if (!units.length) {
        toast({ title: "How many settlements?", description: "Enter how many settlements the community has, or turn the settlements switch off.", variant: "destructive" });
        at('#section-community');
        return;
      }
      if (form.community_latitude == null || form.community_longitude == null) {
        toast({ title: "Community GPS needed", description: "A community with settlements needs its own GPS, so it and each settlement are drawn where they are.", variant: "destructive" });
        at('#section-community');
        return;
      }
      const problem = settlementProblem(units);
      if (problem) {
        const unit = units[problem.index];
        toast({ title: "A settlement needs attention", description: problem.message, variant: "destructive" });
        if (unit) { setOpenUnit(unit.key); window.setTimeout(() => at(`#settlement-card-${unit.key}`), 60); }
        return;
      }
    }
    // The community's own CDD and its bank are not asked when it is recorded by its settlements.
    const banking = microplanBankingSchema.safeParse(settleMode ? { ...form, cdd_account_name: "", cdd_account_number: "", cdd_bank: "" } : form);
    if (!banking.success) {
      const issue = banking.error.issues[0];
      const kind = String(issue?.path[0]).startsWith('cdd_') ? 'CDD' : 'FLHF';
      toast({ title: `Invalid ${kind} banking details`, description: issue?.message, variant: "destructive" });
      formScrollRef.current?.querySelector(`#section-${kind.toLowerCase()}`)?.scrollIntoView({ block: 'center' });
      return;
    }
    let cdds: CddDetail[];
    try { cdds = settleMode ? [] : validatedCddDetails(form.cdd_details); }
    catch (err) {
      toast({ title: "Invalid CDD details", description: (err as Error).message, variant: "destructive" });
      formScrollRef.current?.querySelector('#section-cdd')?.scrollIntoView({ block: 'center' });
      return;
    }
    // With no settlement step, nothing left in an earlier draft or filled from the community list is saved as one.
    const noSettlement = ownSettlement || settleMode ? {} : { settlement_name: "", settlement_mai_unguwa: "", settlement_distance_to_flhf_km: null, settlement_latitude: null, settlement_longitude: null };
    const normalizedForm = { ...form, ...noSettlement, mda_type: mdaType, cdd_details: cdds, ...cddLegacyColumns(cdds), ...Object.fromEntries(Object.entries(banking.data).map(([key, value]) => [key, value || ''])) };
    // A new Trachoma MDA entry carries no standard age groups; a saved entry keeps the ones it already holds.
    const submitData = showTrachoma ? (isSavedEntry ? normalizedForm : { ...normalizedForm, estimated_children_0_4: null, estimated_children_5_14: null, estimated_adults_15_plus: null }) : {
      ...normalizedForm,
      trachoma_0_5_months: null, trachoma_6m_6y: null, trachoma_7_14y: null, trachoma_15_plus: null,
      trachoma_1_9_male: null, trachoma_1_9_female: null,
    };
    if ([submitData.trachoma_1_9_male, submitData.trachoma_1_9_female].some(value => value != null && (!Number.isSafeInteger(value) || value < 0 || value > 100000000))) {
      toast({ title: "Invalid children 5–9 count", description: "Enter a whole number of zero or more for each sex, or leave it blank.", variant: "destructive" });
      return;
    }
    try {
      if (settleMode && onSubmitSettlements) {
        const idOf = (slot: string) => entryIds.current.get(slot) ?? (entryIds.current.set(slot, newEntryId()), entryIds.current.get(slot)!);
        await onSubmitSettlements(settlementEntries(submitData as MicroplanFormData, mdaUnits, idOf));
      } else await onSubmit(submitData as MicroplanFormData);
      localStorage.removeItem(draftKey);
      localStorage.removeItem(settlementDraftKey);
    } catch {
      // Caller reports the persistence error; the draft remains available.
    }
  }, [form, onSubmit, onSubmitSettlements, showTrachoma, mdaType, isSavedEntry, draftKey, settlementDraftKey, settleMode, ownSettlement, units, mdaUnits]);

  const GPSRow = ({ latField, lngField, accField, latVal, lngVal }: { latField: keyof MicroplanFormData; lngField: keyof MicroplanFormData; accField?: keyof MicroplanFormData | undefined; latVal: number | null; lngVal: number | null }) => (
    <div className="col-span-1 sm:col-span-2 lg:col-span-3 grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
      <Field label="Latitude">
        <Input value={latVal ?? ""} onChange={e => setNum(latField, e.target.value)} type="number" step="any" className="h-8 text-xs" />
      </Field>
      <Field label="Longitude">
        <Input value={lngVal ?? ""} onChange={e => setNum(lngField, e.target.value)} type="number" step="any" className="h-8 text-xs" />
      </Field>
      <Button type="button" variant="outline" size="sm" onClick={() => captureGPS(latField, lngField, accField)} className="h-8 px-2 text-[11px] mb-0">
        <Navigation className="h-3 w-3 mr-1" /> Get GPS
      </Button>
    </div>
  );

  const stdTotal = (form.estimated_children_0_4 ?? 0) + (form.estimated_children_5_14 ?? 0) + (form.estimated_adults_15_plus ?? 0);
  const tracTotal = (form.trachoma_0_5_months ?? 0) + (form.trachoma_6m_6y ?? 0) + (form.trachoma_7_14y ?? 0) + (form.trachoma_15_plus ?? 0);

  // Check if community distance was auto-computed
  const communityDistAutoComputed = !!(form.community_latitude && form.community_longitude && form.flhf_latitude && form.flhf_longitude);
  const settlementDistAutoComputed = !!(form.settlement_latitude && form.settlement_longitude && form.flhf_latitude && form.flhf_longitude);

  return (
    <div className="microplan-entry relative min-h-0 flex-1 flex flex-col">

    <form onSubmit={handleSubmit} ref={formScrollRef} className="microplan-entry-scroll space-y-2 overflow-y-auto min-h-0 flex-1">
      <MicroplanWizardChrome
        sections={settleMode ? SETTLEMENT_WIZARD_SECTIONS : (MICROPLAN_WIZARD_SECTIONS as unknown as { id: string; title: string }[]).filter(section => section.id !== (showTrachoma ? "population" : "trachoma") && (ownSettlement || section.id !== "settlement"))}
        scrollContainerRef={formScrollRef as unknown as React.RefObject<HTMLDivElement>}
        lastSavedAt={lastSavedAt}
      />
      {/* Year & Campaign */}
      <Section id="campaign" title="Campaign & Year" icon={Calendar}>
        <Field label="Year of Microplanning" required>
          <Input value={form.year_of_microplanning ?? ""} onChange={e => setNum("year_of_microplanning", e.target.value)} type="number" min={2000} max={2100} placeholder="2026" className="h-8 text-xs" />
        </Field>
        <Field label="Campaign Type">
          <select className={nativeSelectClass} value={form.campaign_type} onChange={e => set("campaign_type", e.target.value)}>
            <option value="ntd">NTD (MDA)</option>
            <option value="polio">Polio (SIA)</option>
            <option value="malaria">Malaria (ITN/IRS)</option>
            <option value="routine_immunization">Routine Immunization</option>
            <option value="covid19">COVID-19 Vaccination</option>
            <option value="nutrition">Nutrition</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Source of Population Data">
          <select className={nativeSelectClass} value={form.population_source} onChange={e => set("population_source", e.target.value)}>
            <option value="">Select source</option>
            <option value="census">National Census</option>
            <option value="cdd_census_census_update">CDD Census/Census Update</option>
            <option value="projected">Census Projection</option>
            <option value="community_leader">Community Leader Estimate</option>
            <option value="health_facility">Health Facility Records</option>
            <option value="household_listing">Household Listing</option>
            <option value="survey">Survey/Study</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <div className="col-span-full" role="radiogroup" aria-label="Type of MDA">
          <Label className="text-[11px] font-medium text-muted-foreground">Type of MDA <span className="text-destructive">*</span></Label>
          <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MDA_CHOICES.map(({ value, title, note, icon: Icon }) => {
              const on = mdaType === value;
              return (
                <button key={value} type="button" role="radio" aria-checked={on} onClick={() => chooseMda(value)}
                  className={`group grid min-h-[56px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary ${on ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary" : "border-border bg-card hover:border-primary/50 hover:bg-muted/40"}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-foreground">{title}</span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">{note}</span>
                  </span>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${on ? "scale-100 border-primary bg-primary text-primary-foreground" : "scale-90 border-border text-transparent"}`}><Check className="h-3 w-3" /></span>
                </button>
              );
            })}
          </div>
          {!mdaType && <p className="mt-1 text-[11px] text-muted-foreground">Choose one to continue: the population is then asked in that MDA's age groups only.</p>}
        </div>
      </Section>

      {/* Administrative Hierarchy - Cascaded */}
      <Section id="admin" title="Administrative Hierarchy" icon={Building2}>
        <Field label="State" required>
          <select className={nativeSelectClass} value={form.state} onChange={e => handleStateChange(e.target.value)}>
            <option value="">Select State</option>
            {allStates.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="LGA" required>
          <select className={nativeSelectClass} value={form.lga} onChange={e => handleLgaChange(e.target.value)} disabled={!form.state}>
            <option value="">{form.state ? "Select LGA" : "Select State first"}</option>
            {lgaOptions.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </Field>
        <Field label="Ward" required>
          <Popover open={wardPickerOpen} onOpenChange={setWardPickerOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={wardPickerOpen}
                disabled={!form.lga}
                className="h-8 w-full justify-between px-2 text-xs font-normal"
              >
                <span className="truncate text-left">
                  {form.lga
                    ? (form.ward || `Search and select ward (${wardOptions.length} available)`)
                    : "Select LGA first"}
                </span>
                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[320px] max-w-[calc(100vw-2rem)] p-0 z-[10000]" align="start">
              <Command>
                <CommandInput placeholder="Search wards..." />
                <CommandList>
                  <CommandEmpty>No ward found.</CommandEmpty>
                  <CommandGroup>
                    {wardOptions.map((ward) => (
                      <CommandItem
                        key={ward}
                        value={ward}
                        onSelect={() => handleWardSelect(ward)}
                        className="text-xs"
                      >
                        <Check className={`mr-2 h-4 w-4 ${form.ward === ward ? "opacity-100" : "opacity-0"}`} />
                        <span className="truncate">{ward}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </Field>
      </Section>

      {/* FLHF Information */}
      <Section id="flhf" title="Frontline Health Facility (FLHF)" icon={Building2}>
        <SearchableFieldCombobox
          label="Name of FLHF"
          required
          value={form.flhf_name}
          options={flhfOptions}
          onSelect={v => {
            const match = flhfOptionsWithCoords.find(f => f.name === v);
            setForm(prev => ({
              ...prev,
              flhf_name: v,
              ...(prev.flhf_name !== v ? { flhf_account_name: "", flhf_account_number: "", flhf_bank: "" } : {}),
              ...(match?.latitude != null ? { flhf_latitude: match.latitude } : {}),
              ...(match?.longitude != null ? { flhf_longitude: match.longitude } : {}),
            }));
          }}
          onAddCustom={name => setForm(prev => ({ ...prev, flhf_name: name, flhf_account_name: "", flhf_account_number: "", flhf_bank: "" }))}
          placeholder="Search or add FLHF..."
        />
        <Field label="FLHF In-charge Name">
          <Input value={form.flhf_incharge_name} onChange={e => set("flhf_incharge_name", e.target.value)} className="h-8 text-xs" />
        </Field>
        <Field label="FLHF In-charge Phone Number">
          <Input value={form.flhf_incharge_phone} onChange={e => set("flhf_incharge_phone", e.target.value)} type="tel" className="h-8 text-xs" />
        </Field>
        <MicroplanBankingFields kind="FLHF" accountName={form.flhf_account_name || ''} accountNumber={form.flhf_account_number || ''} bank={form.flhf_bank || ''} banks={banks} onChange={(field, value) => set(`flhf_${field}`, value)} onAddBank={addBank} />
        {form.flhf_latitude != null && form.flhf_longitude != null && (
          <p className="text-[10px] text-primary col-span-full">📍 Auto-populated from GRID3 database — editable below</p>
        )}
        <GPSRow latField="flhf_latitude" lngField="flhf_longitude" latVal={form.flhf_latitude} lngVal={form.flhf_longitude} />
      </Section>

      {/* Linked Fenced Communities (CES) — auto-populates from Locator-saved communities */}
      {!accountFree && projectId && (form.state || form.lga || form.ward) && (
        <LinkedFencedCommunitiesPanel
          projectId={projectId}
          state={form.state}
          lga={form.lga}
          ward={form.ward}
          onUse={(c: FencedCommunity) => {
            set("community_name", c.community_name);
            if (c.settlement_name) set("settlement_name", c.settlement_name);
            if (c.flhf_name && !form.flhf_name) set("flhf_name", c.flhf_name);
            if (c.center_lat != null) setNum("community_latitude", String(c.center_lat));
            if (c.center_lng != null) setNum("community_longitude", String(c.center_lng));
            toast({ title: "Community autofilled", description: `${c.community_name} from CES Locator records.` });
          }}
        />
      )}

      {/* Community Information */}
      <Section id="community" title="Community Information" icon={Users}>
        <Field label="Community Name" required>
          <Input value={form.community_name} onChange={e => set("community_name", e.target.value)} className="h-8 text-xs" placeholder="Type community name..." />
        </Field>
        {canSettle && (
          <div className="microplan-settlement-ask" data-on={hasSettlements}>
            <div className="flex min-h-[44px] items-center gap-3">
              <Switch className="shrink-0" id="microplan-has-settlements" checked={hasSettlements} onCheckedChange={setHasSettlements} />
              <div className="min-w-0">
                <Label htmlFor="microplan-has-settlements" className="text-sm font-semibold text-foreground">Does this community have settlements under it?</Label>
                <p className="text-[11px] leading-snug text-muted-foreground">{hasSettlements ? "Yes — population, disability, CDDs and terrain are recorded for each settlement, not for the community." : "No — its population, disability, CDDs and terrain are recorded for the community itself."}</p>
              </div>
            </div>
            {hasSettlements && (
              <div className="microplan-settlement-count">
                <Label htmlFor="microplan-settlement-count" className="text-xs font-medium text-muted-foreground">How many settlements?<span className="text-destructive ml-0.5">*</span></Label>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon" aria-label="One settlement fewer" className="h-11 w-11 shrink-0" disabled={units.length <= 1} onClick={() => applySettlementCount(String(units.length - 1))}>−</Button>
                  <Input id="microplan-settlement-count" value={countText} onChange={e => applySettlementCount(e.target.value)} type="number" inputMode="numeric" min={1} max={SETTLEMENT_MAX} step={1} placeholder="e.g. 3" className="h-8 w-24 text-center text-sm font-semibold" />
                  <Button type="button" variant="outline" size="icon" aria-label="One settlement more" className="h-11 w-11 shrink-0" disabled={units.length >= SETTLEMENT_MAX} onClick={() => applySettlementCount(String(units.length + 1))}>+</Button>
                  <span className="text-[11px] text-muted-foreground">{units.length ? `${units.length} settlement card${units.length === 1 ? "" : "s"} below` : `Up to ${SETTLEMENT_MAX}; a card appears for each`}</span>
                </div>
              </div>
            )}
            {hasSettlements && units.length > 0 && <SettlementSummary count={units.length} totals={settlementTotalsNow} />}
          </div>
        )}
        <Field label="Community Leader">
          <Input value={form.community_leader_name} onChange={e => set("community_leader_name", e.target.value)} className="h-8 text-xs" />
        </Field>
        <Field label="Community Leader's Phone Number">
          <Input value={form.community_leader_phone} onChange={e => set("community_leader_phone", e.target.value)} type="tel" className="h-8 text-xs" />
        </Field>
        <Field label={`Distance to FLHF (KM)${communityDistAutoComputed ? " — auto-computed ✓" : ""}`}>
          <Input
            value={form.community_distance_to_flhf_km ?? ""}
            onChange={e => setNum("community_distance_to_flhf_km", e.target.value)}
            type="number" step="0.1"
            className={`h-8 text-xs ${communityDistAutoComputed ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300" : ""}`}
            readOnly={communityDistAutoComputed}
          />
          {communityDistAutoComputed && <p className="text-[10px] text-emerald-600">Haversine distance from GPS coordinates</p>}
        </Field>
        <GPSRow latField="community_latitude" lngField="community_longitude" accField="community_gps_accuracy" latVal={form.community_latitude} lngVal={form.community_longitude} />
      </Section>

      {settleMode ? (
        <section id="section-settlement" className="microplan-settlements microplan-tone-settlement">
          <header className="microplan-settlements-head">
            <span className="microplan-section-number">5</span>
            <div className="min-w-0">
              <h2>Settlements under {form.community_name.trim() || "this community"}</h2>
              <p>{units.length ? "Open each settlement to record its details, terrain, population, disability and CDDs." : "Enter how many settlements the community has, above, and a card appears for each."}</p>
            </div>
          </header>
          {units.length > 0 && (
            <MicroplanSettlementCards mdaType={mdaType} units={mdaUnits} onChange={setUnits} open={openUnit} onOpen={setOpenUnit} options={settlementOptionsWithCoords} flhfLat={form.flhf_latitude} flhfLng={form.flhf_longitude} banks={banks} onAddBank={addBank} />
          )}
        </section>
      ) : (<>
      {/* Settlement Information */}
      {ownSettlement && <Section id="settlement" title="Settlement Information" icon={MapPin}>
        <SearchableFieldCombobox
          label="Settlement Name"
          value={form.settlement_name}
          options={settlementOptions}
          onSelect={v => {
            const match = settlementOptionsWithCoords.find(s => s.name === v);
            setForm(prev => ({
              ...prev,
              settlement_name: v,
              ...(match?.latitude != null ? { settlement_latitude: match.latitude } : {}),
              ...(match?.longitude != null ? { settlement_longitude: match.longitude } : {}),
            }));
          }}
          onAddCustom={name => set("settlement_name", name)}
          placeholder="Search or add settlement..."
        />
        <Field label="Mai Unguwa">
          <Input value={form.settlement_mai_unguwa} onChange={e => set("settlement_mai_unguwa", e.target.value)} className="h-8 text-xs" />
        </Field>
        <Field label={`Distance to FLHF (KM)${settlementDistAutoComputed ? " — auto-computed ✓" : ""}`}>
          <Input
            value={form.settlement_distance_to_flhf_km ?? ""}
            onChange={e => setNum("settlement_distance_to_flhf_km", e.target.value)}
            type="number" step="0.1"
            className={`h-8 text-xs ${settlementDistAutoComputed ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300" : ""}`}
            readOnly={settlementDistAutoComputed}
          />
          {settlementDistAutoComputed && <p className="text-[10px] text-emerald-600">Haversine distance from GPS coordinates</p>}
        </Field>
        {form.settlement_latitude != null && form.settlement_longitude != null && (
          <p className="text-[10px] text-primary col-span-full">📍 Auto-populated from GRID3 database — editable below</p>
        )}
        <GPSRow latField="settlement_latitude" lngField="settlement_longitude" latVal={form.settlement_latitude} lngVal={form.settlement_longitude} />
      </Section>}

      {/* Terrain & Access */}
      <Section id="terrain" title="Terrain & Accessibility" icon={Shield} number={step(6)}>
        <Field label="Type of Terrain">
          <select className={nativeSelectClass} value={form.terrain_type} onChange={e => set("terrain_type", e.target.value)}>
            <option value="">Select terrain</option>
            <option value="flat">🌾 Flat</option>
            <option value="hilly">⛰️ Hilly</option>
            <option value="mountainous">🏔️ Mountainous</option>
            <option value="riverine">🌊 Riverine</option>
            <option value="swampy">🏝️ Swampy</option>
            <option value="desert">🏜️ Desert</option>
            <option value="forest">🌲 Forest</option>
          </select>
        </Field>
        <Field label="Accessibility">
          <select className={nativeSelectClass} value={form.accessibility} onChange={e => set("accessibility", e.target.value)}>
            <option value="">Select</option>
            <option value="accessible">✅ Accessible</option>
            <option value="hard_to_reach">⚠️ Hard to Reach</option>
            <option value="inaccessible">🚫 Inaccessible</option>
            <option value="seasonal">🌧️ Seasonal Access</option>
          </select>
        </Field>
        <Field label="Security Clearance">
          <select className={nativeSelectClass} value={form.security_clearance} onChange={e => set("security_clearance", e.target.value)}>
            <option value="">Select</option>
            <option value="cleared">🟢 Cleared</option>
            <option value="partial">🟡 Partial</option>
            <option value="not_cleared">🔴 Not Cleared</option>
            <option value="unknown">⚪ Unknown</option>
          </select>
        </Field>
      </Section>

      {/* Population Estimates - Standard */}
      {!mdaType && (
        <Section id="population" title="Estimated Population" icon={Users} number={step(7)}>
          <p className="col-span-full rounded-md border border-dashed p-3 text-xs text-muted-foreground">Choose <strong>Trachoma MDA</strong> or <strong>Standard MDA</strong> under Campaign &amp; Year, and the population is asked here in that MDA's age groups.</p>
        </Section>
      )}
      {mdaType === "standard" && <Section id="population" title="Estimated Population (Standard)" icon={Users} number={step(7)}>
        <Field label="Total Population">
          <Input
            value={form.estimated_total_population ?? ""}
            onChange={e => setNum("estimated_total_population", e.target.value)}
            type="number"
            placeholder="Auto-calculated or enter manually"
            className="h-8 text-xs bg-muted/30"
            readOnly={stdTotal > 0}
          />
          {stdTotal > 0 && <p className="text-[10px] text-muted-foreground">Sum of age groups: {stdTotal.toLocaleString()}</p>}
        </Field>
        <Field label="Children 0-4 yrs">
          <Input value={form.estimated_children_0_4 ?? ""} onChange={e => setNum("estimated_children_0_4", e.target.value)} type="number" placeholder="e.g. 800" className="h-8 text-xs" />
        </Field>
        <Field label="Children 5-14 yrs">
          <Input value={form.estimated_children_5_14 ?? ""} onChange={e => setNum("estimated_children_5_14", e.target.value)} type="number" placeholder="e.g. 1200" className="h-8 text-xs" />
        </Field>
        <Field label="Adults 15+ yrs">
          <Input value={form.estimated_adults_15_plus ?? ""} onChange={e => setNum("estimated_adults_15_plus", e.target.value)} type="number" placeholder="e.g. 3000" className="h-8 text-xs" />
        </Field>
        <Field label="Number of Households">
          <Input value={form.number_of_households ?? ""} onChange={e => setNum("number_of_households", e.target.value)} type="number" placeholder="e.g. 450" className="h-8 text-xs" />
        </Field>
      </Section>}
      {showTrachoma && <Section id="trachoma" title="Estimated Population (Trachoma)" icon={Eye} number={step(7)}>
            <Field label="0 - 5 Months">
              <Input value={form.trachoma_0_5_months ?? ""} onChange={e => setNum("trachoma_0_5_months", e.target.value)} type="number" placeholder="e.g. 150" className="h-8 text-xs" />
            </Field>
            <Field label="6 Months - 6 Years">
              <Input value={form.trachoma_6m_6y ?? ""} onChange={e => setNum("trachoma_6m_6y", e.target.value)} type="number" placeholder="e.g. 900" className="h-8 text-xs" />
            </Field>
            <Field label="7 - 14 Years">
              <Input value={form.trachoma_7_14y ?? ""} onChange={e => setNum("trachoma_7_14y", e.target.value)} type="number" placeholder="e.g. 1100" className="h-8 text-xs" />
            </Field>
            <Field label="15+ Years">
              <Input value={form.trachoma_15_plus ?? ""} onChange={e => setNum("trachoma_15_plus", e.target.value)} type="number" placeholder="e.g. 2800" className="h-8 text-xs" />
            </Field>
            <Field label="Total Population">
              <Input value={tracTotal > 0 ? tracTotal : ""} readOnly className="h-8 text-xs bg-muted/30 font-semibold" />
              {tracTotal > 0 && <p className="text-[10px] text-muted-foreground">Auto-calculated: {tracTotal.toLocaleString()}</p>}
            </Field>
            <Field label="Number of Households">
              <Input value={form.number_of_households ?? ""} onChange={e => setNum("number_of_households", e.target.value)} type="number" placeholder="e.g. 450" className="h-8 text-xs" />
            </Field>
            <div className="col-span-full border-t border-border pt-3 mt-1">
              <h4 className="text-xs font-semibold mb-3">Children 5–9 years · sex disaggregation (Optional)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Male · 5–9 years">
                  <Input aria-label="Male children 5–9 years" value={form.trachoma_1_9_male ?? ""} onChange={e => setNum("trachoma_1_9_male", e.target.value)} type="number" min={0} max={100000000} step={1} className="h-8 text-xs" />
                </Field>
                <Field label="Female · 5–9 years">
                  <Input aria-label="Female children 5–9 years" value={form.trachoma_1_9_female ?? ""} onChange={e => setNum("trachoma_1_9_female", e.target.value)} type="number" min={0} max={100000000} step={1} className="h-8 text-xs" />
                </Field>
              </div>
            </div>
      </Section>}

      {/* Disability Disaggregation (by disability type) */}
      <Section id="disability" title="Disability Disaggregation (by Type)" icon={Users} number={step(8)}>
        <Field label="Total Persons with Disability">
          {(() => {
            const pwdSum =
              (form.pwd_visual ?? 0) + (form.pwd_hearing ?? 0) + (form.pwd_physical ?? 0) +
              (form.pwd_intellectual ?? 0) + (form.pwd_communication ?? 0) +
              (form.pwd_selfcare ?? 0) + (form.pwd_albinism ?? 0);
            return (
              <>
                <Input
                  value={pwdSum > 0 ? pwdSum : (form.pwd_total ?? "")}
                  onChange={e => setNum("pwd_total", e.target.value)}
                  type="number"
                  placeholder="Auto-calculated or enter manually"
                  className="h-8 text-xs bg-muted/30"
                  readOnly={pwdSum > 0}
                />
                {pwdSum > 0 && <p className="text-[10px] text-muted-foreground">Sum of disability types: {pwdSum.toLocaleString()}</p>}
              </>
            );
          })()}
        </Field>
        <Field label="Visual / Seeing">
          <Input value={form.pwd_visual ?? ""} onChange={e => setNum("pwd_visual", e.target.value)} type="number" placeholder="e.g. 12" className="h-8 text-xs" />
        </Field>
        <Field label="Hearing">
          <Input value={form.pwd_hearing ?? ""} onChange={e => setNum("pwd_hearing", e.target.value)} type="number" placeholder="e.g. 8" className="h-8 text-xs" />
        </Field>
        <Field label="Physical / Mobility">
          <Input value={form.pwd_physical ?? ""} onChange={e => setNum("pwd_physical", e.target.value)} type="number" placeholder="e.g. 15" className="h-8 text-xs" />
        </Field>
        <Field label="Intellectual / Cognitive">
          <Input value={form.pwd_intellectual ?? ""} onChange={e => setNum("pwd_intellectual", e.target.value)} type="number" placeholder="e.g. 5" className="h-8 text-xs" />
        </Field>
        <Field label="Communication / Speech">
          <Input value={form.pwd_communication ?? ""} onChange={e => setNum("pwd_communication", e.target.value)} type="number" placeholder="e.g. 4" className="h-8 text-xs" />
        </Field>
        <Field label="Self-care">
          <Input value={form.pwd_selfcare ?? ""} onChange={e => setNum("pwd_selfcare", e.target.value)} type="number" placeholder="e.g. 3" className="h-8 text-xs" />
        </Field>
        <Field label="Albinism">
          <Input value={form.pwd_albinism ?? ""} onChange={e => setNum("pwd_albinism", e.target.value)} type="number" placeholder="e.g. 2" className="h-8 text-xs" />
        </Field>
      </Section>


      {/* CDD Information */}
      <Section id="cdd" title="CDD Information" icon={UserCheck} number={step(9)}>
        <div className="col-span-1 sm:col-span-2 lg:col-span-3 space-y-3">
          {form.cdd_details.length === 0 && <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">No CDDs added yet. Add each CDD individually with their phone and account details.</p>}
          {form.cdd_details.map((cdd, i) => {
            const update = (patch: Partial<CddDetail>) => setForm(prev => ({ ...prev, cdd_details: prev.cdd_details.map((c, j) => j === i ? { ...c, ...patch } : c) }));
            return (
              <div key={i} className="rounded-lg border bg-muted/30 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-primary">CDD {i + 1}{cdd.name ? ` · ${cdd.name}` : ''}</p>
                  <Button type="button" variant="ghost" size="sm" aria-label={`Remove CDD ${i + 1}`} className="h-7 px-2 text-destructive" onClick={() => setForm(prev => ({ ...prev, cdd_details: prev.cdd_details.filter((_, j) => j !== i) }))}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="CDD Name"><Input aria-label={`CDD ${i + 1} name`} value={cdd.name} maxLength={150} onChange={e => update({ name: e.target.value })} className="h-8 text-xs" /></Field>
                  <Field label="Phone Number"><Input aria-label={`CDD ${i + 1} phone number`} type="tel" inputMode="tel" maxLength={30} value={cdd.phone} onChange={e => update({ phone: e.target.value })} className="h-8 text-xs" /></Field>
                  <MicroplanBankingFields kind="CDD" accountName={cdd.account_name} accountNumber={cdd.account_number} bank={cdd.bank} banks={banks} onChange={(field, value) => update({ [field]: value } as Partial<CddDetail>)} onAddBank={addBank} />
                </div>
              </div>
            );
          })}
          <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => setForm(prev => ({ ...prev, cdd_details: [...prev.cdd_details, { name: "", phone: "", account_name: "", account_number: "", bank: "" }] }))}><Plus className="mr-1 h-3.5 w-3.5" /> Add CDD</Button>
        </div>
        <div className="flex items-center gap-3 pt-2">
          <Switch checked={form.cdd_from_community} onCheckedChange={v => set("cdd_from_community", v)} />
          <Label className="text-xs">CDD(s) from Community/Settlement</Label>
        </div>
      </Section>

      </>)}

      {/* Notes */}
      <Section id="notes" title="Additional Notes" icon={Info} number={settleMode ? 6 : step(10)}>
        <div className="col-span-1 sm:col-span-2 lg:col-span-3">
          <Field label="Notes">
            <Textarea value={form.notes} onChange={e => set("notes", e.target.value)} rows={2} className="text-xs" />
          </Field>
        </div>
      </Section>

      {/* Actions — appear after all fields, at the end of the form */}
      <div className="microplan-footer flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" size="default" onClick={() => { try { localStorage.removeItem(draftKey); localStorage.removeItem(settlementDraftKey); } catch { /* unavailable */ } onCancel(); }} disabled={isSubmitting} className="min-h-[44px] min-w-[90px]">
          <X className="h-4 w-4 mr-1" /> Cancel
        </Button>
        <Button type="submit" size="default" className="microplan-save min-h-[44px] min-w-[140px] font-semibold" disabled={isSubmitting}>
          <Save className="h-4 w-4 mr-1" /> {isSubmitting ? "Saving..." : settleMode && units.length ? `Save community and ${units.length} settlement${units.length === 1 ? "" : "s"}` : "Save Microplan Entry"}
        </Button>
      </div>
    </form>

      <ScrollRail target={formScrollRef} />
    </div>
  );
};

export default MicroplanEntryForm;
