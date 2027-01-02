// Submission sync for account-free enrolled devices.
//
// The browser never writes to the database directly in device mode — every
// queued record is posted here with the device bearer token, verified, and
// written with the service role against the project's collection account.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { admin, verifyDeviceToken } from "../_shared/deviceAccess.ts";
import { intakeSeeClearRecord } from "../_shared/seeclearDeviceIntake.ts";
import { validatedMicroplan } from "../_shared/microplanDeviceValidation.ts";
import { eyeGps } from "../_shared/eyeGps.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface IncomingRecord {
  id: string;
  /** "form" (default) writes a project form submission; "seeclear" writes a
   *  See Clear facility visit; "case" opens a project case. */
  kind?: string;
  caseTypeId?: string;
  caseName?: string;
  formId: string;
  data: Record<string, unknown>;
  photos?: Record<string, string>;
  location?: { lat: number; lng: number } | null;
  withinGeofence?: boolean | null;
  submissionType?: string;
  submittedAt?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const ctx = await verifyDeviceToken(req);
    if (!ctx) return json({ error: "device_not_authorized" }, 401);
    const dbEarly = admin();
    const { data: eyeProject } = await dbEarly.from("eye_report_projects").select("project_id").eq("project_id", ctx.projectId).maybeSingle();
    if (!ctx.allowForms && !ctx.allowSeeclear && !ctx.allowCases && !ctx.allowMicroplanning && !eyeProject) {
      return json({ error: "collection_not_allowed" }, 403);
    }
    if (!ctx.collectorUserId) return json({ error: "collection_account_missing" }, 409);

    const body = await req.json().catch(() => ({}));
    // Asked before a Geo Microplanning entry is saved on the device: the entries already on the dashboard it would repeat.
    if (Array.isArray(body.check)) {
      if (!ctx.allowMicroplanning) return json({ error: "microplanning_not_allowed" }, 403);
      const { data, error } = await admin().rpc("microplan_existing_entries", { _project: ctx.projectId, _rows: body.check.slice(0, 120) });
      if (error) return json({ error: "check_failed" }, 500);
      return json({ matches: data ?? [] });
    }
    const records: IncomingRecord[] = Array.isArray(body.records) ? body.records.slice(0, 100) : [];
    if (records.length === 0) return json({ error: "no_records" }, 400);

    const db = admin();

    const accepted: string[] = [];
    const rejected: { id: string; reason: string }[] = [];
    const now = new Date().toISOString();

    const {data: projectScope} = ctx.allowMicroplanning ? await db.from('projects').select('scope_states,scope_lgas,scope_wards').eq('id',ctx.projectId).single() : {data:null};
    // A place already on the dashboard for the same facility, year, campaign and type of MDA is declined unless the
    // device says it is a correction (saved over the earlier entry) or a different place with a similar name.
    // The entries of one community stand or fall together.
    const microplan = records.filter(r => r.kind === 'microplan');
    if (microplan.length && (!ctx.allowMicroplanning || !projectScope)) {
      for (const record of microplan) rejected.push({id:record.id,reason:'microplanning_not_allowed'});
    } else if (microplan.length) {
      const ready: {record: IncomingRecord; values: Record<string,unknown>; answer: string|null; family: string; kind: string}[] = [];
      for (const record of microplan) {
        try {
          const values = validatedMicroplan(record.id, record.data, projectScope!);
          const mark = (values["extra_metadata"] as {ame_microplan?: {community_key?: string; measure_scope?: string}} | undefined)?.ame_microplan;
          const said = (record.data as Record<string,unknown> | null)?.["ame_repeat"];
          ready.push({record, values, answer: said === 'correction' || said === 'different' ? said : null, family: mark?.community_key ?? record.id,
            kind: mark?.measure_scope === 'settlement_rollup' ? 'rollup' : mark || values["settlement_name"] ? 'settlement' : 'whole'});
        } catch (error) { rejected.push({id:record.id,reason:String((error as Error).message || 'write_failed')}); }
      }
      // An entry this device already delivered (a retry after a lost reply) is accepted as it is, never weighed again.
      if (ready.length) {
        const {data: mine} = await db.from('microplan_entries').select('id').in('id', ready.map(item => item.record.id)).eq('project_id', ctx.projectId).eq('device_id', ctx.deviceId);
        const delivered = new Set((mine ?? []).map((row: {id: string}) => row.id));
        for (let at = ready.length - 1; at >= 0; at--) if (delivered.has(ready[at]!.record.id)) { accepted.push(ready[at]!.record.id); ready.splice(at, 1); }
      }
      const units = ready.map(({record, values, kind}) => ({id: record.id, year: values["year_of_microplanning"], campaign_type: values["campaign_type"] || 'ntd', mda_type: values["mda_type"] ?? null,
        state: values["state"], lga: values["lga"], flhf_name: values["flhf_name"], community_name: values["community_name"], settlement_name: kind === 'settlement' ? values["settlement_name"] : '', kind}));
      const {data: found, error: findError} = ready.length ? await db.rpc('microplan_existing_entries', {_project: ctx.projectId, _rows: units}) : {data: [], error: null};
      const targets = new Map<number,string>();
      const declined = new Map<string,{blocked: boolean; similar: boolean; places: string[]}>();
      if (!findError) for (const match of (found ?? []) as {at: number; id: string; blocked: boolean; exact: boolean; community_name: string|null; settlement_name: string|null}[]) {
        const item = ready[match.at]; if (!item) continue;
        if (item.answer === 'different' && !match.exact) continue;
        if (item.answer === 'correction' && !match.blocked) { targets.set(match.at, match.id); continue; }
        const entry = declined.get(item.family) ?? {blocked: false, similar: true, places: []};
        entry.blocked = entry.blocked || match.blocked; entry.similar = entry.similar && !match.exact;
        entry.places.push([match.community_name, match.settlement_name].filter(Boolean).join(' / ').replace(/\|/g, '/'));
        declined.set(item.family, entry);
      }
      for (const [at, {record, values, family}] of ready.entries()) {
        if (findError) { rejected.push({id:record.id,reason:'write_failed'}); continue; }
        const refusal = declined.get(family);
        if (refusal) {
          const places = [...new Set(refusal.places)].slice(0, 6).join('; ');
          rejected.push({id:record.id,reason: refusal.blocked ? `recorded_by_settlements|${places}` : `already_on_dashboard|${refusal.similar ? 'similar' : 'same'}|${places}`});
          continue;
        }
        try {
          const target = targets.get(at);
          const meta = {...((values["extra_metadata"] as Record<string,unknown> | undefined) ?? {}), ...(target ? {ame_correction: {of: target}} : {})};
          const {error} = await db.from('microplan_entries').insert({...values,extra_metadata:meta,id:record.id,project_id:ctx.projectId,created_by:ctx.collectorUserId,updated_by:ctx.collectorUserId,device_id:ctx.deviceId,collector_label:ctx.label});
          if (error?.code === '23505') {
            const {data: existing} = await db.from('microplan_entries').select('id').eq('id',record.id).eq('project_id',ctx.projectId).eq('device_id',ctx.deviceId).maybeSingle();
            if (!existing) throw new Error('record_id_conflict');
          } else if (error) throw new Error(error.message);
          accepted.push(record.id);
        } catch (error) { rejected.push({id:record.id,reason:String((error as Error).message || 'write_failed')}); }
      }
    }
    // Eye Health daily facility reports (one per facility per day).
    for (const record of records.filter(r => r.kind === 'eye_daily')) {
      if (!eyeProject) { rejected.push({id:record.id,reason:'eye_reporting_not_enabled'}); continue; }
      try {
        const d = (record.data ?? {}) as Record<string, any>;
        const facility = String(d.facility_name ?? '').trim().slice(0, 200);
        const date = String(d.report_date ?? '');
        if (!facility || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('invalid_eye_report');
        const row = {
          id: record.id, project_id: ctx.projectId, facility_id: d.facility_id || null, facility_name: facility,
          state: d.state ? String(d.state).slice(0,80) : null, lga: d.lga ? String(d.lga).slice(0,80) : null,
          report_date: date, summary: d.summary ?? {}, csom: d.csom ?? null,
          gps: eyeGps(d.gps),
          notes: d.notes ? String(d.notes).slice(0, 2000) : null,
          prepared_by: d.prepared_by ? String(d.prepared_by).slice(0,120) : ctx.label,
          confirmed_by: d.confirmed_by ? String(d.confirmed_by).slice(0,120) : null,
          attachments: Array.isArray(d.attachments) ? d.attachments.slice(0, 30) : [],
          created_by: ctx.collectorUserId, device_id: ctx.deviceId, collector_label: ctx.label,
        };
        const { data: prior } = await db.from('eye_daily_reports').select('project_id, device_id').eq('id', record.id).maybeSingle();
        if (prior && (prior.project_id !== ctx.projectId || prior.device_id !== ctx.deviceId)) throw new Error('record_id_conflict');
        const { error } = await db.from('eye_daily_reports').upsert(row, { onConflict: 'id' });
        if (error?.code === '23505') throw new Error('duplicate_facility_day');
        if (error) throw new Error(error.message);
        accepted.push(record.id);
      } catch (error) { rejected.push({id:record.id,reason:String((error as Error).message || 'write_failed')}); }
    }
    // Eye Health per-patient WG-SS disability screenings (may arrive before the summary).
    for (const record of records.filter(r => r.kind === 'eye_wgss')) {
      if (!eyeProject) { rejected.push({id:record.id,reason:'eye_reporting_not_enabled'}); continue; }
      try {
        const patients = Array.isArray((record.data as any)?.patients) ? (record.data as any).patients.slice(0, 200) : [];
        if (patients.length === 0) throw new Error('no_patients');
        const rows = patients.map((p: any) => {
          const facility = String(p.facility_name ?? '').trim().slice(0, 200);
          const date = String(p.report_date ?? '');
          const label = String(p.patient_label ?? '').trim().slice(0, 80);
          if (!facility || !label || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('invalid_patient_screening');
          return {
            id: p.id || crypto.randomUUID(), project_id: ctx.projectId,
            report_id: p.report_id || null, facility_id: p.facility_id || null, facility_name: facility,
            state: p.state ? String(p.state).slice(0,80) : null, lga: p.lga ? String(p.lga).slice(0,80) : null,
            report_date: date, patient_label: label,
            sex: ['m','f'].includes(p.sex) ? p.sex : null, age_band: p.age_band ? String(p.age_band).slice(0,20) : null,
            wg_ss: p.wg_ss ?? {}, has_disability: !!p.has_disability,
            disability_domains: Array.isArray(p.disability_domains) ? p.disability_domains.map((x: any) => String(x).slice(0, 40)).slice(0, 6) : [],
            created_by: ctx.collectorUserId, device_id: ctx.deviceId, collector_label: ctx.label,
          };
        });
        const ids = rows.map((r: { id: string }) => r.id);
        const { data: priors, error: priorErr } = await db.from('eye_daily_patients').select('id, project_id, device_id').in('id', ids);
        if (priorErr) throw new Error('write_failed');
        if ((priors ?? []).some((x: any) => x.project_id !== ctx.projectId || x.device_id !== ctx.deviceId)) throw new Error('record_id_conflict');
        const { error } = await db.from('eye_daily_patients').upsert(rows, { onConflict: 'id' });
        if (error) throw new Error(error.message);
        accepted.push(record.id);
      } catch (error) { rejected.push({id:record.id,reason:String((error as Error).message || 'write_failed')}); }
    }
    for (const record of records.filter(r => r.kind && !['form','case','seeclear','microplan','eye_daily','eye_wgss'].includes(r.kind))) rejected.push({id:record.id,reason:'invalid_record_kind'});

    // See Clear facility visits go to the checklist table (and on to Kobo).
    const seeclear = records.filter((r) => r.kind === "seeclear");
    for (const record of seeclear) {
      if (!ctx.allowSeeclear) {
        rejected.push({ id: record.id, reason: "seeclear_not_allowed" });
        continue;
      }
      const res = await intakeSeeClearRecord(
        { id: record.id, data: record.data ?? {}, photos: record.photos, submittedAt: record.submittedAt },
        { collectorUserId: ctx.collectorUserId, deviceId: ctx.deviceId, label: ctx.label },
      );
      if (res.ok) accepted.push(record.id);
      else rejected.push({ id: record.id, reason: res.reason ?? "write_failed" });
    }

    // Cases opened offline on a device.
    const caseRecords = records.filter((r) => r.kind === "case");
    if (caseRecords.length > 0) {
      const caseTypeIds = Array.from(
        new Set(caseRecords.map((r) => String(r.caseTypeId || r.formId))),
      );
      const { data: caseTypes } = await db
        .from("case_types")
        .select("id, project_id")
        .in("id", caseTypeIds);
      const allowedTypes = new Set(
        (caseTypes ?? []).filter((c: any) => c.project_id === ctx.projectId).map((c: any) => c.id),
      );

      let caseRows: Record<string, unknown>[] = [];
      for (const r of caseRecords) {
        const typeId = String(r.caseTypeId || r.formId);
        if (!ctx.allowCases) {
          rejected.push({ id: r.id, reason: "cases_not_allowed" });
          continue;
        }
        if (!allowedTypes.has(typeId)) {
          rejected.push({ id: r.id, reason: "case_type_not_in_project" });
          continue;
        }
        caseRows.push({
          id: r.id,
          case_type_id: typeId,
          project_id: ctx.projectId,
          owner_id: ctx.collectorUserId,
          name: String(r.caseName || "Case").slice(0, 200),
          properties: r.data ?? {},
          status: "open",
          opened_at: r.submittedAt || now,
          client_submitted_at: r.clientSubmittedAt || r.submittedAt || now,
        });
      }
      if (caseRows.length > 0) {
        // Never let a device overwrite a case that belongs to another project
        // or was created by someone else.
        const { data: priorCases } = await db.from("cases").select("id, project_id, owner_id").in("id", caseRows.map((r) => String(r.id)));
        const foreign = new Set((priorCases ?? []).filter((c: any) => c.project_id !== ctx.projectId || c.owner_id !== ctx.collectorUserId).map((c: any) => String(c.id)));
        for (const id of foreign) rejected.push({ id, reason: "record_id_conflict" });
        caseRows = caseRows.filter((r) => !foreign.has(String(r.id)));
      }
      if (caseRows.length > 0) {
        // Atomic, idempotent, last-write-wins ingestion in a single
        // transaction — no partial writes and no duplicate cases on retry.
        const { data: ok, error } = await db.rpc("ingest_cases", { _rows: caseRows });
        if (error) {
          console.error("project-collect case ingest error", error);
          for (const row of caseRows) rejected.push({ id: String(row.id), reason: "write_failed" });
        } else {
          accepted.push(...(ok ?? []).map((row: any) => String(row.accepted_id ?? row)));
        }
      }
    }

    const formRecords = records.filter((r) => !r.kind || r.kind === "form");

    // Only forms that belong to this device's project may be written.
    const formIds = Array.from(new Set(formRecords.map((r) => String(r.formId))));
    const { data: forms } = await db
      .from("forms")
      .select("id, project_id")
      .in("id", formIds);
    const allowedForms = new Set(
      (forms ?? []).filter((f: any) => f.project_id === ctx.projectId).map((f: any) => f.id),
    );

    const rows = formRecords
      .filter((r) => {
        if (!r?.id || !r?.formId) {
          rejected.push({ id: r?.id ?? "unknown", reason: "invalid_record" });
          return false;
        }
        if (!ctx.allowForms) {
          rejected.push({ id: r.id, reason: "forms_not_allowed" });
          return false;
        }
        if (!allowedForms.has(r.formId)) {
          rejected.push({ id: r.id, reason: "form_not_in_project" });
          return false;
        }
        return true;
      })
      .map((r) => ({
        id: r.id,
        submission_uuid: r.submissionUuid || r.id,
        form_id: r.formId,
        user_id: ctx.collectorUserId,
        data: r.data ?? {},
        location: r.location ?? null,
        within_geofence: r.withinGeofence ?? null,
        submission_type: r.submissionType || "regular",
        submitted_at: r.submittedAt || now,
        client_submitted_at: r.clientSubmittedAt || r.submittedAt || now,
        device_id: ctx.deviceId,
        collector_label: ctx.label,
      }));

    if (rows.length > 0) {
      // Single atomic transaction keyed on the device-generated
      // submission_uuid: partial batches can't leave orphan rows and a retry
      // after a lost acknowledgement is de-duplicated, not duplicated.
      const { data: ingested, error } = await db.rpc("ingest_form_submissions", { _rows: rows });
      if (error) {
        console.error("project-collect ingest error", error);
        return json({ error: "write_failed", detail: error.message }, 500);
      }
      const landed = new Set(
        (ingested ?? []).map((row: any) => String(row.accepted_uuid ?? row)),
      );
      for (const r of rows) {
        if (landed.has(String(r.submission_uuid))) accepted.push(r.id);
        else rejected.push({ id: r.id, reason: "write_failed" });
      }
      // Lock-free: no counter update on a hot shared row. Device throughput is
      // read from the project_device_activity view instead.
      await db
        .from("project_devices")
        .update({ last_seen_at: now })
        .eq("id", ctx.deviceRowId);
    }

    return json({ accepted, rejected });
  } catch (e) {
    console.error("project-collect error", e);
    return json({ error: "unexpected_error" }, 500);
  }
});
