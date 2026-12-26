import { useMemo, useState } from "react";

/** Longest a single server step may hold the Save button. */
const SAVE_STEP_TIMEOUT_MS = SAVE_DEADLINE_MS;
/**
 * Ends a server step at the deadline even when the request is still waiting
 * for the sign-in to renew (an abort signal alone only cancels the network call).
 */
function within<T extends { error: unknown }>(req: PromiseLike<T>, ctl: AbortController, ms: number): Promise<T> {
  return Promise.race([
    Promise.resolve(req),
    new Promise<T>((r) => setTimeout(() => { ctl.abort(); r({ data: null, error: { message: "timeout" } } as unknown as T); }, ms)),
  ]);
}
/** Signed-in user from the stored session, without waiting on the network. */
const cachedSessionUser = (): { id: string } | undefined => {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (!/^sb-.*-auth-token$/.test(k)) continue;
      const id = JSON.parse(localStorage.getItem(k) || "null")?.user?.id;
      if (id) return { id };
    }
  } catch { /* storage unavailable */ }
  return undefined;
};
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { enqueue, newUuid, flushQueue, SAVE_DEADLINE_MS } from "@/lib/programmeModule/offlineQueue";
import type { BeneficiaryRow, ProgrammeModuleConfig } from "@/lib/programmeModule/types";
import ConfigFieldRenderer, {
  AnswerMap, applyCalculations, isRelevant, validateQuestion,
} from "./ConfigFieldRenderer";
import { recordAudit } from "./useProgrammeModule";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useFacilities, FACILITY_TYPE_LABEL } from "@/lib/programmeModule/facilities";
import { useCdds } from "@/lib/programmeModule/cddCaseSearch";
import PhotoCaptureField from "./PhotoCaptureField";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProjectMhgapDrugs } from "./MhgapDrugsManager";
import { BLOOD_GROUPS, HEALTH_FIELDS, healthValue } from "@/lib/programmeModule/healthFields";
import WashingtonGroupDialog from "./WashingtonGroupDialog";
import { buildWgRecord, classifyWg, readWgResult, WgAnswers } from "@/lib/programmeModule/washingtonGroup";
import { offlineMutate, currentUserId } from "@/lib/programmeModule/offlineWrite";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  moduleId: string;
  projectId: string;
  config: ProgrammeModuleConfig;
  existing?: BeneficiaryRow | null | undefined;
  /** Receives the saved row so the register updates without a refetch. */
  onSaved: (row?: BeneficiaryRow) => void;
  /** Overrides the dialog heading, e.g. when completing a case-search record. */
  title?: string | undefined;
  /** Explanatory banner shown above the questions. */
  notice?: string | undefined;
}

const BeneficiaryFormDialog = ({
  open, onOpenChange, moduleId, projectId, config, existing, onSaved, title, notice,
}: Props) => {
  const { toast } = useToast();
  const [answers, setAnswers] = useState<AnswerMap>(() => ({ ...(existing?.profile || {}) }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const { facilities } = useFacilities(projectId);
  const [facilityId, setFacilityId] = useState<string>(
    ((existing as unknown as { facility_id?: string | null | undefined })?.facility_id) || "",
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(existing?.photo_url || null);
  const { cdds } = useCdds(projectId);
  const { drugs: mhgapDrugs } = useProjectMhgapDrugs(projectId);
  const [cddId, setCddId] = useState<string>(existing?.cdd_id || "");
  const [referringFacilityId, setReferringFacilityId] = useState<string>(
    existing?.referring_facility_id || "",
  );
  // Washington Group screening pops up right after a successful save.
  const [wgRow, setWgRow] = useState<BeneficiaryRow | null>(null);


  const sections = useMemo(
    () => (config.sections || []).filter((s) => !s.hidden && s.placement !== "hidden")
      .sort((a, b) => a.order - b.order),
    [config.sections],
  );

  const allQuestions = useMemo(() => sections.flatMap((s) => s.questions || []), [sections]);

  /** How much of the record is still unanswered — shown when completing a case. */
  const outstanding = useMemo(
    () => allQuestions.filter((q) => {
      const v = q.name ? answers[q.name] : undefined;
      return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    }).length,
    [allQuestions, answers],
  );

  const setValue = (name: string, value: unknown) => {
    setAnswers((prev) => applyCalculations(allQuestions, { ...prev, [name]: value }));
  };

  const save = async () => {
    const nextErrors: Record<string, string> = {};
    for (const q of allQuestions) {
      if (!q.name || !isRelevant(q.relevant, answers)) continue;
      const err = validateQuestion(q, answers[q.name]);
      if (err) nextErrors[q.name] = err;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      toast({ title: "Please complete the highlighted fields", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const gps = String(answers["gps"] || "");
      const [lat, lng] = gps.split(",").map((n) => parseFloat(n.trim()));
      const base = {
        module_id: moduleId,
        project_id: projectId,
        full_name: String(answers["full_name"] || "Unnamed beneficiary"),
        profile: answers as Record<string, unknown>,
        status: existing?.status || (config.workflow.statuses[0]?.value ?? "active"),
        latitude: Number.isFinite(lat) ? lat : null,
        longitude: Number.isFinite(lng) ? lng : null,
        state: (answers["state"] as string) || null,
        lga: (answers["lga"] as string) || null,
        ward: (answers["ward"] as string) || null,
        village: (answers["village"] as string) || null,
        facility_id: facilityId || null,
        cdd_id: cddId || null,
        referring_facility_id: referringFacilityId || null,
        photo_url: photoUrl,
      };

      let savedRow: BeneficiaryRow | undefined;

      if (existing) {
        const res = await offlineMutate({ table: "beneficiaries", action: "update", values: base as Record<string, unknown>, id: existing.id });
        savedRow = { ...existing, ...base, ...(res.queued ? { __pending: true } : {}) } as BeneficiaryRow;
        toast(res.queued ? { title: "Edit saved offline", description: "It will sync automatically when you are back online." } : { title: "Record updated" });
        void recordAudit({
          beneficiary_id: existing.id, project_id: projectId, action: "profile_updated",
        });
      } else {
        const submission_uuid = newUuid();
        // Never let a slow or patchy connection hold the Save button: each
        // server step gets a short deadline, then the record is kept on the
        // device and sent by the queue (same id + submission_uuid, so a late
        // server insert and the replay can never create a duplicate).
        // One shared 8 s budget for every server step. Reading the session can wait
        // on a sign-in renewal over a patchy connection, so it is bounded too.
        const deadline = Date.now() + SAVE_STEP_TIMEOUT_MS;
        const left = () => Math.max(500, deadline - Date.now());
        const sessionRes = await Promise.race([
          supabase.auth.getSession(),
          new Promise<null>((r) => setTimeout(() => r(null), 2000)),
        ]);
        const auth = { user: sessionRes?.data.session?.user ?? cachedSessionUser() };
        let caseId: string | null = null;
        let online = navigator.onLine;
        if (online) {
          const ctl = new AbortController();
          const timer = setTimeout(() => ctl.abort(), left());
          try {
            const res = await within(supabase.rpc("next_beneficiary_case_id", {
              _module_id: moduleId,
              _facility_id: facilityId || null,
            } as never).abortSignal(ctl.signal), ctl, left());
            caseId = (res.data as unknown as string) || null;
            if (res.error && ctl.signal.aborted) online = false;
          } catch { online = false; } finally { clearTimeout(timer); }
        }
        const payload = {
          ...base,
          id: submission_uuid,
          case_id: caseId || `PENDING-${submission_uuid.slice(0, 8).toUpperCase()}`,
          submission_uuid,
          created_by: auth.user?.id,
        };
        let sent = false;
        if (online && caseId) {
          const ctl = new AbortController();
          const timer = setTimeout(() => ctl.abort(), left());
          try {
            // No read-back: building the row locally skips a second
            // permission-checked select on the server.
            const { error } = await within(supabase.from("beneficiaries")
              .insert(payload as never).abortSignal(ctl.signal), ctl, left());
            if (error && !ctl.signal.aborted && error.code !== "23505") throw error;
            sent = !error || error.code === "23505";
          } finally { clearTimeout(timer); }
        }
        if (sent) {
          savedRow = { ...(payload as unknown as BeneficiaryRow), created_at: new Date().toISOString() } as BeneficiaryRow;
          toast({ title: "Beneficiary registered", description: payload.case_id });
        } else {
          enqueue("beneficiary", payload as unknown as Record<string, unknown>);
          // Show it in the register straight away, flagged as still to send.
          savedRow = {
            ...(payload as unknown as BeneficiaryRow),
            id: submission_uuid,
            __pending: true,
          } as BeneficiaryRow;
          toast({ title: "Saved on this device", description: navigator.onLine ? "The connection is slow — it will sync automatically." : "You're offline — it will sync automatically when you're back online." });
        }
      }
      // Open the WG-SS disability screening before closing — it applies to
      // every beneficiary, including ones registered earlier.
      if (savedRow && !savedRow.__pending) {
        setWgRow(savedRow);
      } else {
        onSaved(savedRow);
        onOpenChange(false);
      }
      void flushQueue();
    } catch (e) {
      toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const saveWg = async (wgAnswers: WgAnswers) => {
    if (!wgRow) return;
    const classification = classifyWg(wgAnswers);
    const profile = {
      ...(wgRow.profile || {}),
      wg_ss: buildWgRecord(wgAnswers),
    };
    let data: unknown = null;
    try {
      await offlineMutate({ table: "beneficiaries", action: "update", values: { profile }, id: wgRow.id });
      data = { ...wgRow, profile };
    } catch (error) {
      toast({ title: "Screening save failed", description: (error as Error).message, variant: "destructive" });
      return;
    }
    toast({
      title: "Disability screening saved",
      description: classification.hasDisability
        ? `Disability identified: ${classification.disabilityDomains.join(", ")}`
        : "No disability identified",
    });
    const finalRow = (data as unknown as BeneficiaryRow) || ({ ...wgRow, profile } as BeneficiaryRow);
    setWgRow(null);
    onSaved(finalRow);
    onOpenChange(false);
  };

  const skipWg = () => {
    const row = wgRow;
    setWgRow(null);
    onSaved(row || undefined);
    onOpenChange(false);
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle>
            {title || (existing ? "Edit beneficiary" : "Register beneficiary")}
          </DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[70dvh] px-5 py-4">
          <div className="space-y-6">
            {notice && (
              <div className="rounded-md border border-border bg-muted/50 p-3">
                <p className="text-sm text-foreground">{notice}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {outstanding} of {allQuestions.length} question
                  {allQuestions.length === 1 ? "" : "s"} still blank — completing them keeps this
                  record comparable with every other beneficiary on the programme.
                </p>
              </div>
            )}
            <PhotoCaptureField
              label="Patient photograph"
              hint="Helps field teams recognise the beneficiary at follow-up visits."
              value={photoUrl}
              projectId={projectId}
              beneficiaryId={existing?.id || "new"}
              onChange={(v) => setPhotoUrl(v)}
            />
            <div className="space-y-1.5">
              <Label>Health facility (care home base)</Label>
              <Select value={facilityId} onValueChange={setFacilityId}>
                <SelectTrigger><SelectValue placeholder="Select registered facility…" /></SelectTrigger>
                <SelectContent className="z-[1200] max-h-72 bg-popover">
                  {facilities.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name} — {FACILITY_TYPE_LABEL[f.facility_type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Focal persons of this facility manage the case and see its full history.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Found by CDD (community case search)</Label>
                <Select value={cddId || "none"} onValueChange={(v) => setCddId(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Not found through case search" /></SelectTrigger>
                  <SelectContent className="z-[1200] max-h-72 bg-popover">
                    <SelectItem value="none">Not found through case search</SelectItem>
                    {cdds.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.full_name}{c.cdd_code ? ` — ${c.cdd_code}` : ""}
                        {c.community ? ` (${c.community})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Referred from facility</Label>
                <Select
                  value={referringFacilityId || "none"}
                  onValueChange={(v) => setReferringFacilityId(v === "none" ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="No referring facility" /></SelectTrigger>
                  <SelectContent className="z-[1200] max-h-72 bg-popover">
                    <SelectItem value="none">No referring facility</SelectItem>
                    {facilities.map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Health & next of kin
                </h4>
                <Separator className="mt-2" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {HEALTH_FIELDS.map((f) => {
                  const v = healthValue(answers, f.key);
                  return (
                    <div key={f.key} className="space-y-1.5">
                      <Label htmlFor={`hf-${f.key}`}>{f.label}</Label>
                      {f.key === "medications" && mhgapDrugs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pb-1">
                          {mhgapDrugs.map((d) => {
                            const list = v.split(",").map((x) => x.trim()).filter(Boolean);
                            const on = list.includes(d.drug_name);
                            return (
                              <button type="button" key={d.id} title={d.drug_class}
                                onClick={() => setValue(f.key, (on ? list.filter((x) => x !== d.drug_name) : [...list, d.drug_name]).join(", "))}
                                className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                                {d.drug_name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {f.type === "blood" ? (
                        <Select value={v} onValueChange={(x) => setValue(f.key, x)}>
                          <SelectTrigger id={`hf-${f.key}`}><SelectValue placeholder="Select blood group…" /></SelectTrigger>
                          <SelectContent className="z-[1200] max-h-72 bg-popover">
                            {BLOOD_GROUPS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      ) : f.type === "textarea" ? (
                        <Textarea id={`hf-${f.key}`} rows={2} maxLength={500} value={v}
                          placeholder="None known" onChange={(e) => setValue(f.key, e.target.value)} />
                      ) : (
                        <Input id={`hf-${f.key}`} type={f.type} maxLength={f.type === "tel" ? 20 : 120}
                          value={v} onChange={(e) => setValue(f.key, e.target.value)} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            {sections.map((section) => (
              <div key={section.id} className="space-y-4">
                <div>
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    {section.label}
                  </h4>
                  <Separator className="mt-2" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(section.questions || [])
                    .filter((q) => isRelevant(q.relevant, answers))
                    .map((q) => (
                      <div key={q.id} className={q.type === "select_multiple" ? "sm:col-span-2" : ""}>
                        <ConfigFieldRenderer
                          question={q}
                          value={q.name ? answers[q.name] : ""}
                          error={q.name ? errors[q.name] : null}
                          answers={answers}
                          onPatch={(vals) =>
                            setAnswers((prev) => applyCalculations(allQuestions, { ...prev, ...vals }))
                          }
                          onChange={(v) => q.name && setValue(q.name, v)}
                        />
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
        <DialogFooter className="border-t border-border px-5 py-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save record"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {wgRow && (
      <WashingtonGroupDialog
        open
        beneficiaryName={wgRow.full_name}
        initial={readWgResult(wgRow.profile)?.answers}
        onSave={saveWg}
        onSkip={skipWg}
      />
    )}
    </>
  );
};

export default BeneficiaryFormDialog;
