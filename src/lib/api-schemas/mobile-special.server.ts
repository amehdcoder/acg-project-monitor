// Server-only: which special forms the caller is offered, by the web app's own rules
// (src/lib/projectFormCatalogue.ts `specialCollectionCodes`, src/hooks/useIrfFormAccess.ts), and what fills their choices.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { IRF_CATEGORY_FORMS } from "@/lib/irf/categoryForms";
import { NIGERIA_ADMIN_DATA } from "@/lib/nigeriaAdminData";

import { memberProjects, type MemberProject } from "./mobile-access.server";
import { irfCode, NO_CHOICES, specialId, specialMeta, type FacilityRow, type SchoolRow, type SpecialChoices } from "./mobile-special";

type Client = SupabaseClient<Database>;

export interface OfferedSpecial {
  id: string;
  code: string;
  project: MemberProject;
  /** The form row the web keeps for it in this project, when there is one. */
  storedFormId: string | null;
  updatedAt: string;
}

type Settings = Record<string, unknown>;
const settingsOf = (value: unknown): Settings => (value && typeof value === "object" && !Array.isArray(value) ? (value as Settings) : {});
const SARMAAN_NAME = /sarmaan\s+acsm\s*&\s*mda\s+supervision/i;

/** The special form a stored form row stands for, or null for an ordinary form. */
export function storedSpecialCode(form: { name: string; settings: unknown }): "bloomberg" | "sarmaan" | "irf" | null {
  const settings = settingsOf(form.settings);
  if (settings["bloomberg_kind"] === "form") return "bloomberg";
  if (settings["irf_kind"] === "form") return "irf";
  if (settings["sarmaan_acsm"] === true || SARMAAN_NAME.test(form.name)) return "sarmaan";
  return null;
}

export async function offeredSpecialForms(supabase: Client, userId: string): Promise<OfferedSpecial[]> {
  const projects = await memberProjects(supabase, userId);
  if (!projects.length) return [];
  const ids = projects.map((project) => project.id);
  const [admin, owner, profile, assigned, restricted, disabled, bmz, irfAdmin, irfGrants, forms] = await Promise.all([
    supabase.rpc("is_admin", { _user_id: userId }),
    supabase.rpc("is_owner_level", { _user_id: userId }),
    supabase.from("profiles").select("designation").eq("user_id", userId).maybeSingle(),
    supabase.from("user_standard_form_assignments").select("form_code").eq("user_id", userId).limit(1000),
    supabase.from("standard_form_user_restrictions").select("user_id").eq("user_id", userId).limit(1),
    supabase.from("standard_form_disabled").select("form_code").limit(1000),
    supabase.from("bmz_project_assignments").select("project_id").limit(1000),
    supabase.rpc("is_irf_admin"),
    supabase.from("irf_form_access").select("project_id, user_id, designation, grant_type, form_category").limit(5000),
    supabase.from("forms").select("id, name, project_id, settings").eq("status", "active").in("project_id", ids).limit(1000),
  ]);
  for (const result of [admin, owner, profile, assigned, restricted, disabled, bmz, irfAdmin, irfGrants, forms]) if (result.error) throw result.error;

  const isAdmin = admin.data === true;
  const designation = profile.data?.designation ?? null;
  const explicit = new Set((assigned.data ?? []).map((row) => row.form_code));
  const off = new Set((disabled.data ?? []).map((row) => row.form_code));
  // Ad-hoc and restricted accounts get only the standard forms they were given by name.
  const named = (!isAdmin && designation === "adhoc_user") || ((restricted.data ?? []).length > 0 && !isAdmin);
  const allowed = (code: string) => !off.has(code) && (!named || explicit.has(code));
  const stored = (forms.data ?? []).flatMap((form) => {
    const code = storedSpecialCode(form);
    return code ? [{ code, id: form.id, projectId: form.project_id }] : [];
  });
  const storedIn = (projectId: string, code: string) => stored.find((form) => form.projectId === projectId && form.code === code)?.id ?? null;
  const bmzProjects = new Set((bmz.data ?? []).map((row) => row.project_id));
  const grants = (irfGrants.data ?? []).filter((grant) => (grant.grant_type === "user" ? grant.user_id === userId : !!designation && grant.designation === designation));

  // The Eye Health daily report: projects that opted in, where this account may report.
  const eyeProjects = (await supabase.from("eye_report_projects").select("project_id").in("project_id", ids).limit(1000)).data ?? [];
  const eye = new Set<string>();
  await Promise.all(
    eyeProjects.map(async (row) => {
      const permitted = await supabase.rpc("can_eye_report", { _user: userId, _project: row.project_id });
      if (!permitted.error && permitted.data === true) eye.add(row.project_id);
    }),
  );

  // See Clear is open to everyone unless switched off or the account is limited to named forms. It is listed under
  // the See Clear project; an account given it by name with no such project gets it under each of its projects.
  const seeclearNamed = projects.filter((project) => /see\s*clear/i.test(project.name));
  const seeclearProjects = new Set<string>(!allowed("seeclear_form") ? [] : seeclearNamed.length ? seeclearNamed.map((project) => project.id) : explicit.has("seeclear_form") ? ids : []);

  const out: OfferedSpecial[] = [];
  const offer = (code: string, project: MemberProject, storedFormId: string | null) => {
    const meta = specialMeta(code);
    if (meta) out.push({ id: specialId(code, project.id), code, project, storedFormId, updatedAt: meta.version });
  };
  for (const project of projects) {
    const bloomberg = storedIn(project.id, "bloomberg");
    if (allowed("bloomberg_form") && (bloomberg || ((owner.data === true || explicit.has("bloomberg_form")) && /bloomberg/i.test(project.name)))) offer("bloomberg", project, bloomberg);
    if (eye.has(project.id)) {
      offer("eye_daily", project, null);
      offer("eye_wg", project, null);
    }
    // ACSM and SBC reporting are open in every project unless switched off or the account is limited to named forms.
    if (allowed("acsm_form")) offer("acsm", project, null);
    if (allowed("sbc_form")) offer("sbc", project, null);
    if (seeclearProjects.has(project.id)) offer("seeclear", project, null);
    if (allowed("bmz_form") && (bmzProjects.has(project.id) || (explicit.has("bmz_form") && /bmz/i.test(project.name)))) offer("bmz", project, null);
    // The checklist is a form of its project: who may see that form is decided where forms are.
    const sarmaan = storedIn(project.id, "sarmaan");
    if (sarmaan) offer("sarmaan", project, sarmaan);
    const irf = storedIn(project.id, "irf");
    const irfHere = !!irf || /sarmaan/i.test(project.name) || grants.some((grant) => grant.project_id === project.id);
    if (irfHere && allowed("irf_form")) {
      for (const form of IRF_CATEGORY_FORMS) {
        const granted = irfAdmin.data === true || grants.some((grant) => grant.form_category === form.id && (!grant.project_id || grant.project_id === project.id));
        if (granted) offer(irfCode(form.id), project, irf);
      }
    }
  }
  return out;
}

const SCHOOL_COLUMNS = "school_key, school_name, school_code, school_type, school_level, ownership, state, lga, ward, location, state_label, lga_label, ward_label, location_label";

/** The schools the caller may validate: what the database lets them read, narrowed to their cascade assignments. */
async function bloombergSchools(supabase: Client, userId: string): Promise<SchoolRow[]> {
  const all: SchoolRow[] = [];
  const PAGE = 1000;
  for (let from = 0; from < 20_000; from += PAGE) {
    const { data, error } = await supabase
      .from("bloomberg_schools")
      .select(SCHOOL_COLUMNS)
      .order("school_name", { ascending: true })
      .order("school_key", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) break;
  }
  const scope = await supabase.from("user_cascade_assignments").select("field_key, value").eq("user_id", userId).eq("form_id", "bloomberg_enrolment").limit(5000);
  if (scope.error) throw scope.error;
  if (!scope.data.length) return all;
  const byField = new Map<string, Set<string>>();
  for (const row of scope.data) byField.set(row.field_key, (byField.get(row.field_key) ?? new Set()).add(row.value));
  return all.filter((school) => [...byField].every(([field, values]) => values.has(String((school as unknown as Record<string, unknown>)[field] ?? ""))));
}

export async function bloombergSchool(supabase: Client, key: string): Promise<SchoolRow | null> {
  if (!key) return null;
  const { data, error } = await supabase.from("bloomberg_schools").select(SCHOOL_COLUMNS).eq("school_key", key).maybeSingle();
  if (error) throw error;
  return data;
}

export async function eyeFacilities(supabase: Client, projectId: string): Promise<FacilityRow[]> {
  const { data, error } = await supabase.from("health_facilities").select("id, name, state, lga").eq("project_id", projectId).order("name", { ascending: true }).limit(2000);
  if (error) throw error;
  return data;
}

/** What fills a form's choices when it is downloaded. */
export async function specialChoices(supabase: Client, userId: string, code: string, projectId: string): Promise<SpecialChoices> {
  if (code === "eye_daily" || code === "eye_wg") return { ...NO_CHOICES, facilities: await eyeFacilities(supabase, projectId) };
  if (code === "bloomberg") return { ...NO_CHOICES, schools: await bloombergSchools(supabase, userId) };
  if (code === "bmz") return { ...NO_CHOICES, lgas: Object.keys(NIGERIA_ADMIN_DATA["Jigawa"] ?? {}).sort() };
  return NO_CHOICES;
}
