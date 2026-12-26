import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Crosshair, MapPin, Satellite, ShieldAlert } from "lucide-react";
import { loadNigeriaGeo } from "@/components/Dashboard/ops/lgaGeo";
import type { EyeReportRow } from "@/lib/eyeReport/definition";
import type { BoundaryFeature } from "@/lib/eyeReport/mapModel";
import {
  ACCURACY_LABEL, GPS_QUALITY, GRADE_LABEL, PLACE_LABEL, TIMING_LABEL, analyseGpsQuality,
  type AccuracyBand, type GpsGrade, type PlaceCheck, type TimingCheck,
} from "@/lib/eyeReport/gpsQuality";

const tone = { good: "hsl(var(--status-success))", teal: "hsl(var(--eye-teal))", blue: "hsl(var(--eye-blue))", gold: "hsl(var(--eye-gold))", orange: "hsl(var(--eye-orange))", rose: "hsl(var(--eye-rose))", violet: "hsl(var(--eye-violet))", muted: "hsl(var(--muted-foreground))" };
const BAND_COLOR: Record<AccuracyBand, string> = { excellent: tone.good, good: tone.teal, fair: tone.gold, poor: tone.rose };
const PLACE_COLOR: Record<PlaceCheck, string> = { match: tone.good, border: tone.teal, "lga-mismatch": tone.gold, "state-mismatch": tone.rose, outside: tone.violet, unreported: tone.muted, unchecked: tone.muted };
const TIMING_COLOR: Record<TimingCheck, string> = { "same-day": tone.good, late: tone.teal, retrospective: tone.orange, before: tone.violet };
const GRADE_COLOR: Record<GpsGrade, string> = { good: tone.good, review: tone.gold, poor: tone.rose, missing: tone.muted };
const metres = (v: number | null) => v === null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v)} m`;
const share = (v: number | null) => v === null ? "—" : `${Math.round(v)}%`;
const PAGE = 10;

function Breakdown<K extends string>({ title, hint, counts, labels, colors }: { title: string; hint: string; counts: Record<K, number>; labels: Record<K, string>; colors: Record<K, string> }) {
  const entries = (Object.keys(counts) as K[]).filter((k) => counts[k] > 0);
  const total = entries.reduce((sum, k) => sum + counts[k], 0);
  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <h4 className="text-sm font-bold text-eye-deep">{title}</h4>
      <p className="mb-3 text-xs text-muted-foreground">{hint}</p>
      {total === 0 ? <p className="text-sm text-muted-foreground">No GPS fixes to assess.</p> : <>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${title}: ${entries.map((k) => `${labels[k]} ${counts[k]}`).join(", ")}`}>
          {entries.map((k) => <span key={k} style={{ width: `${counts[k] / total * 100}%`, background: colors[k] }} />)}
        </div>
        <ul className="mt-3 space-y-1.5 text-xs">
          {entries.map((k) => <li key={k} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colors[k] }} /><span className="truncate">{labels[k]}</span></span>
            <span className="shrink-0 font-semibold tabular-nums">{counts[k]} · {Math.round(counts[k] / total * 100)}%</span>
          </li>)}
        </ul>
      </>}
    </div>
  );
}

export default function EyeGpsQuality({ rows, unavailable = false }: { rows: EyeReportRow[]; unavailable?: boolean | undefined }) {
  const [features, setFeatures] = useState<BoundaryFeature[] | null>(null);
  const [boundaryError, setBoundaryError] = useState(false);
  const [page, setPage] = useState(0);
  useEffect(() => {
    let live = true;
    loadNigeriaGeo().then((geo) => { if (live) setFeatures(geo.features); }).catch(() => { if (live) setBoundaryError(true); });
    return () => { live = false; };
  }, []);
  const q = useMemo(() => analyseGpsQuality(rows, features), [rows, features]);
  useEffect(() => { setPage(0); }, [q.flagged.length]);
  const pages = Math.max(1, Math.ceil(q.flagged.length / PAGE));
  const shown = q.flagged.slice(page * PAGE, page * PAGE + PAGE);
  const maxMonth = Math.max(1, ...q.months.map((m) => m.reports));

  if (unavailable) return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">Report data is unavailable, so GPS quality cannot be assessed.</p>;
  if (!q.total) return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No daily reports match the current filters.</p>;

  const tiles = [
    { label: "Reports with GPS", value: share(q.completeness), sub: `${q.withGps} of ${q.total} reports`, icon: MapPin, color: tone.blue },
    { label: "Reliable locations", value: share(q.reliableShare), sub: `${q.grades.good} pass every check`, icon: CheckCircle2, color: tone.good },
    { label: "Median precision", value: q.medianAccuracyM === null ? "—" : `± ${metres(q.medianAccuracyM)}`, sub: q.p90AccuracyM === null ? "No fixes yet" : `9 in 10 fixes within ± ${metres(q.p90AccuracyM)}`, icon: Crosshair, color: tone.teal },
    { label: "Needs review", value: String(q.grades.review), sub: "Minor concerns", icon: AlertTriangle, color: tone.gold },
    { label: "Unreliable", value: String(q.grades.poor), sub: "Wrong place or low precision", icon: ShieldAlert, color: tone.rose },
    { label: "No GPS", value: String(q.grades.missing), sub: "Saved before GPS was required", icon: Satellite, color: tone.violet },
  ];

  return (
    <div className="space-y-4" aria-label="GPS quality analysis">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((k) => <div key={k.label} className="rounded-xl p-3 text-primary-foreground shadow-xs" style={{ background: k.color }}>
          <k.icon className="h-4 w-4 opacity-90" />
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{k.value}</p>
          <p className="text-xs font-semibold">{k.label}</p>
          <p className="truncate text-[11px] opacity-85">{k.sub}</p>
        </div>)}
      </section>

      {boundaryError && <p role="alert" className="rounded-lg border border-eye-orange/40 bg-eye-orange/10 p-3 text-xs">State and LGA boundaries could not be loaded, so the location check is not included below. Reconnect and reopen this section.</p>}

      <section className="grid gap-3 lg:grid-cols-3">
        <Breakdown title="Precision of the fix" hint="Error radius reported by the device" counts={q.bands} labels={ACCURACY_LABEL} colors={BAND_COLOR} />
        <Breakdown title="Agreement with the reported place" hint={q.boundariesChecked ? "Coordinates tested against Nigeria's State and LGA boundaries" : boundaryError ? "Boundaries unavailable" : "Loading boundaries…"} counts={q.places} labels={PLACE_LABEL} colors={PLACE_COLOR} />
        <Breakdown title="When the fix was taken" hint="Capture time against the reporting day (Nigerian time)" counts={q.timings} labels={TIMING_LABEL} colors={TIMING_COLOR} />
      </section>

      <section className="rounded-xl border bg-card p-4 shadow-xs">
        <h4 className="text-sm font-bold text-eye-deep">GPS quality by reporting month</h4>
        <p className="mb-3 text-xs text-muted-foreground">Each bar is the month's reports: reliable, with GPS but flagged, and without GPS.</p>
        <div className="space-y-2">
          {q.months.map((m) => {
            const flagged = m.withGps - m.reliable, none = m.reports - m.withGps;
            return <div key={m.month} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-xs">
              <span className="font-semibold tabular-nums">{m.month}</span>
              <div className="h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${m.month}: ${m.reliable} reliable, ${flagged} flagged, ${none} without GPS`}>
                <div className="flex h-full" style={{ width: `${m.reports / maxMonth * 100}%` }}>
                  <span style={{ width: `${m.reliable / m.reports * 100}%`, background: tone.good }} />
                  <span style={{ width: `${flagged / m.reports * 100}%`, background: tone.gold }} />
                  <span style={{ width: `${none / m.reports * 100}%`, background: tone.muted }} />
                </div>
              </div>
              <span className="tabular-nums text-muted-foreground">{m.reliable}/{m.reports} reliable</span>
            </div>;
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {[["Reliable", tone.good], ["With GPS, flagged", tone.gold], ["No GPS", tone.muted]].map(([label, color]) => <li key={label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{label}</li>)}
        </ul>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h4 className="border-b p-4 text-sm font-bold text-eye-deep">GPS quality by facility <span className="font-normal text-muted-foreground">· facilities needing most attention first</span></h4>
        <div className="max-h-96 overflow-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="sticky top-0 bg-muted text-left"><tr>{["Facility", "Reports", "With GPS", "Reliable", "Flagged", "Median precision", "Furthest from usual position", "Latest fix"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
            <tbody>{q.facilities.map((f) => <tr key={f.key} className="border-t">
              <td className="px-3 py-2 font-semibold">{f.facility}</td>
              <td className="px-3 py-2 tabular-nums">{f.reports}</td>
              <td className="px-3 py-2 tabular-nums">{f.withGps} ({Math.round(f.withGps / f.reports * 100)}%)</td>
              <td className="px-3 py-2 tabular-nums">{f.reliable}</td>
              <td className="px-3 py-2 tabular-nums" style={{ color: f.flagged ? tone.rose : undefined }}>{f.flagged}</td>
              <td className="px-3 py-2 tabular-nums">{f.medianAccuracyM === null ? "—" : `± ${metres(f.medianAccuracyM)}`}</td>
              <td className="px-3 py-2 tabular-nums">{f.spreadM === null ? (f.withGps ? `Needs ${GPS_QUALITY.minFixesForReference} fixes` : "—") : metres(f.spreadM)}</td>
              <td className="px-3 py-2">{f.lastFix ? new Date(f.lastFix).toLocaleDateString("en-GB") : "—"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h4 className="border-b p-4 text-sm font-bold text-eye-deep">Reports to check ({q.flagged.length})</h4>
        {q.flagged.length === 0 ? <p className="p-4 text-sm text-status-success">Every captured location passes the checks.</p> : <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="bg-muted text-left"><tr>{["Date", "Facility", "Reported place", "Rating", "Precision", "Coordinates", "Why it is flagged"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{shown.map((r) => <tr key={r.id} className="border-t align-top">
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{r.date}</td>
                <td className="px-3 py-2 font-semibold">{r.facility}</td>
                <td className="px-3 py-2">{[r.lga, r.state].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-3 py-2"><span className="rounded-full px-2 py-0.5 font-semibold text-primary-foreground" style={{ background: GRADE_COLOR[r.grade] }}>{GRADE_LABEL[r.grade]}</span></td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">± {metres(r.gps!.accuracy)}</td>
                <td className="whitespace-nowrap px-3 py-2 font-mono">{r.gps!.lat.toFixed(5)}, {r.gps!.lng.toFixed(5)}</td>
                <td className="px-3 py-2"><ul className="list-disc pl-4">{r.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></td>
              </tr>)}</tbody>
            </table>
          </div>
          {pages > 1 && <div className="flex items-center justify-between border-t p-3 text-xs">
            <button type="button" className="rounded-md border px-3 py-1.5 font-semibold disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <span>Page {page + 1} of {pages}</span>
            <button type="button" className="rounded-md border px-3 py-1.5 font-semibold disabled:opacity-40" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>}
        </>}
      </section>

      <section className="rounded-xl border bg-eye-mint p-4 text-xs leading-relaxed">
        <h4 className="mb-1 text-sm font-bold text-eye-deep">How GPS quality is judged</h4>
        <ul className="list-disc space-y-1 pl-4">
          <li><strong>Precision</strong> is the error radius the device reported: excellent up to {GPS_QUALITY.excellentM} m, good up to {GPS_QUALITY.goodM} m, fair up to {GPS_QUALITY.fairM} m, poor beyond that.</li>
          <li><strong>Place</strong> compares the coordinates with the State and LGA written on the report. A fix that lies within its own error radius of the reported LGA is not counted against the report.</li>
          <li><strong>Usual position</strong> is the middle of a facility's own fixes once it has {GPS_QUALITY.minFixesForReference} or more. A fix more than {GPS_QUALITY.awayM / 1000} km beyond its error radius from that position is flagged. It is not a surveyed facility coordinate.</li>
          <li><strong>Timing</strong> compares the capture time with the reporting day; more than {GPS_QUALITY.lateDays} days later suggests the report was entered away from the day's work.</li>
          <li>Identical coordinates on two facilities, or one capture attached to several reports, are flagged as possible copying.</li>
          <li>Unreliable: wrong State, outside Nigeria, poor precision, far from the usual position or shared with another facility. Needs review: wrong LGA, fair precision, late or reused capture.</li>
          <li>These checks show whether a location is plausible. They cannot prove the reporter was inside the facility, and reports saved before GPS became mandatory are counted as “No GPS”, never given a location.</li>
        </ul>
      </section>
    </div>
  );
}
