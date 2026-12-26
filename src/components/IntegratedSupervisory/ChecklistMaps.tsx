/**
 * Geospatial panels for the Integrated Supervisory Checklist.
 *
 *  • Map 1 — communities visited, coloured by Status of MDA
 *      (Not Started = red, Ongoing = blue, Halted = yellow, Completed = green)
 *  • Map 2 — households / classes, green tick where the respondent was OFFERED
 *      the medicine(s), red cross where they were not.
 *
 * Both maps draw Nigeria's administrative boundaries and clip/zoom to the
 * State → LGA → Ward currently selected in the shared dashboard filter bar.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LocateFixed, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addChecklistBasemap } from "./checklistBasemap";
import "./ChecklistMaps.css";
import { loadNigeriaAdminBoundaries, adminStateKey, type NigeriaAdminBoundaries } from "@/lib/microplanning/nigeriaAdminBoundaries";
import { attachChecklistBoundaries } from "./checklistBoundaries";
import { resolveChecklistValue } from "./checklistSchema";
import type { ChecklistFilterState } from "./ChecklistFilters";
import { clusterByGrid } from "@/lib/isc/presentationClusters";
import {
  checklistLocationAuditPopup,
  checklistLocationAuditTooltip,
  checklistMapPopup,
  checklistPeople,
  checklistRowDetails,
  explicitNotOffered,
  statusAttention,
  type ChecklistMapAttention,
} from "@/lib/isc/checklistMapPresentation";
import type { ChecklistLocationAuditFinding, ChecklistLocationAuditInput } from "@/lib/isc/checklistLocationAudit";
import { recordedChecklistAccuracy } from "@/lib/isc/checklistLocationAudit";
import { useChecklistLocationAudit } from "./useChecklistLocationAudit";
import ChecklistLocationAuditPanel from "./ChecklistLocationAuditPanel";
import { pointImageryPopup, type CapturedImageryPoint, type ChecklistImageryPoint } from "./checklistPointImagery";

const PointImagery = lazy(() => import("./ChecklistAuditImagery"));


type Row = Record<string, unknown>;

const s = (v: unknown) => String(v ?? "").trim();
const lbl = (field: string, v: unknown) => s(resolveChecklistValue(field, v) || v);
const clean = (v: unknown) => s(v).toLowerCase().replace(/[^a-z0-9]/g, "");

const esc = (v: unknown) =>
  s(v).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/* --------------------------------------------------------------------- GPS */

function parsePoint(v: unknown): { lat: number; lng: number; accuracy: number | null } | null {
  let lat: number, lng: number, accuracy: number | null = null;
  if (!v) return null;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    lat = Number(o["lat"] ?? o["latitude"]);
    lng = Number(o["long"] ?? o["lon"] ?? o["longitude"]);
    accuracy = recordedChecklistAccuracy(o["accuracy"]);
  } else {
    const p = s(v).split(/[\s,]+/).map(Number);
    if (p.length < 2) return null;
    lat = p[0]!; lng = p[1]!;
    accuracy = (p.length >= 4 && Number.isFinite(p[3]) && p[3]! >= 0 ? p[3] : null)!;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { lat, lng, accuracy };
}

function auditInput(id: string, row: Row, gps: { lat: number; lng: number; accuracy: number | null }): ChecklistLocationAuditInput {
  const people = checklistPeople(row);
  return {
    id, sourceRecordId: s(row["_uuid"]) || s(row["_id"]), lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy,
    reportedState: s(row["State"]), reportedLga: s(row["LGA"]), reportedWard: s(row["Ward"]),
    reportedCommunity: s(row["COMMUNITIES"]), monitor: people.monitor, supervisor: people.supervisor,
    designation: people.designation, submitted: s(row["_submission_time"]),
  };
}

/* ------------------------------------------------------------- status hues */

export const STATUS_COLORS: { match: RegExp; color: string; label: string }[] = [
  { match: /complete/i, color: "#16a34a", label: "Completed" },
  { match: /not\s*start|no[t]?\s*commenc|yet\s*to/i, color: "#dc2626", label: "Not Started" },
  { match: /halt|stopp|suspend|paus/i, color: "#eab308", label: "Halted" },
  { match: /ongoing|on-?going|progress|started|commenc/i, color: "#2563eb", label: "Ongoing" },
];
const statusColor = (name: string) =>
  STATUS_COLORS.find((c) => c.match.test(name))?.color ?? "#64748b";

/** Best available field-team identity for compact registers. */
export function collector(row: Row): { label: string; value: string } {
  const people = checklistPeople(row);
  if (people.monitor && !/^n\/?a$/i.test(people.monitor)) return { label: "Independent Monitor", value: people.monitor };
  if (people.supervisor && !/^n\/?a$/i.test(people.supervisor)) return { label: "Supervisor", value: people.supervisor };
  return { label: "Designation", value: people.designation || "—" };
}

/* ------------------------------------------------------------------ marker */

export const OFFERED_COLOR = "#16a34a";
export const NOT_OFFERED_COLOR = "#dc2626";

/**
 * True when the respondent was offered the medicine(s).
 * Kobo answers arrive either as choice codes (`Offered_all_required_1`,
 * `Offered_(but_not_all_required)`, `Not_offered_any_required_1`), as resolved
 * labels, or as plain yes/no/1/0 — all three shapes are handled here.
 */
function isOffered(raw: unknown, label: string): boolean {
  const t = `${s(raw)} ${label}`.toLowerCase();
  if (!t.trim()) return false;
  if (/\bnot[\s_-]*offered|\bno\b|\bnone\b|\bnot[\s_-]*given|refus/.test(t)) return false;
  if (/offer/.test(t)) return true;
  return /^(yes|y|true|1)\b/.test(s(raw).toLowerCase()) || /^yes/.test(label.toLowerCase());
}

export interface ChecklistMapPoint {
  lat: number; lng: number;
  color: string;
  kind: "dot" | "tick" | "cross";
  popup: string;
  count?: number | undefined;
  offered?: boolean | undefined;
  community?: string | undefined;
  lga?: string | undefined;
  attention?: ChecklistMapAttention | undefined;
  people?: string[] | undefined;
  auditInput?: ChecklistLocationAuditInput | undefined;
  audit?: ChecklistLocationAuditFinding | undefined;
  /** Original GPS records, never the averaged overview centre. */
  captures?: CapturedImageryPoint[] | undefined;
}

/** Cluster badge coloured by the dominant marker colour it aggregates. */
function clusterIcon(cluster: any): L.DivIcon {
  const kids = cluster.getAllChildMarkers() as any[];
  const counts = new Map<string, number>();
  let dominantKind = "dot";
  for (const m of kids) {
    const c = (m.options?.ptColor as string) || "#64748b";
    counts.set(c, (counts.get(c) ?? 0) + (Number(m.options?.ptCount) || 1));
  }
  let color = "#64748b", best = -1;
  counts.forEach((n, c) => { if (n > best) { best = n; color = c; } });
  const dom = kids.find((m) => m.options?.ptColor === color);
  dominantKind = dom?.options?.ptKind ?? "dot";
  const total = kids.reduce((sum, marker) => sum + (Number(marker.options?.ptCount) || 1), 0);
  const share = total ? Math.round((best / total) * 100) : 0;
  const size = total >= 500 ? 52 : total >= 100 ? 46 : total >= 25 ? 40 : 34;
  const mark = dominantKind === "tick" ? "✓" : dominantKind === "cross" ? "✕" : "";
  return L.divIcon({
    className: "",
    html: `<div title="${total} point(s) · ${share}% ${mark === "✓" ? "offered" : mark === "✕" ? "not offered" : "dominant"}"
      style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${color};color:#fff;border:3px solid rgba(255,255,255,.9);box-shadow:0 2px 8px rgba(15,23,42,.35);font-weight:700;font-size:${size >= 46 ? 13 : 12}px;line-height:1">
      <span>${total}</span>${mark ? `<span style="font-size:10px;opacity:.9">${mark}</span>` : ""}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}


function markerIcon(p: ChecklistMapPoint): L.DivIcon {
  const count = Math.max(1, p.count ?? 1);
  if (p.kind === "dot") {
    return L.divIcon({
      className: "",
      html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:${p.color};border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.45)"></span>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
  }
  if (count > 1) {
    const label = count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k` : String(count);
    const width = Math.max(28, 16 + label.length * 8);
    return L.divIcon({
      className: "",
      html: `<span style="display:flex;align-items:center;justify-content:center;min-width:${width}px;height:24px;padding:0 6px;border-radius:9999px;background:${p.color};color:#fff;border:2px solid #fff;box-shadow:0 1px 5px rgba(15,23,42,.4);font-size:11px;font-weight:800">${label}</span>`,
      iconSize: [width, 24],
      iconAnchor: [width / 2, 12],
    });
  }
  const glyph = p.kind === "tick"
    ? '<path d="M4 10.5l3.4 3.5L16 5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
    : '<path d="M5 5l10 10M15 5L5 15" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
  return L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;background:${p.color};border:1.5px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.45)"><svg viewBox="0 0 20 20" width="16" height="16">${glyph}</svg></span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

/* --------------------------------------------------------------------- map */

export function GeoMap({
  points, filters, dataStates, height = 460, recordCount,
}: { points: ChecklistMapPoint[]; filters: ChecklistFilterState; dataStates: string[]; height?: number | undefined; recordCount?: number | undefined }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.LayerGroup | null>(null);
  const viewBoundsRef = useRef<L.LatLngBounds | null>(null);
  const basemapCleanupRef = useRef<(() => void) | null>(null);
  const [geo, setGeo] = useState<NigeriaAdminBoundaries | null>(null);
  const [boundaryStatus, setBoundaryStatus] = useState("Loading boundaries…");
  const [ready, setReady] = useState(0);
  const [imageryPoint, setImageryPoint] = useState<ChecklistImageryPoint | null>(null);
  useEffect(() => { setImageryPoint(null); }, [points]);

  useEffect(() => {
    let cancelled = false;
    loadNigeriaAdminBoundaries().then((d) => { if (!cancelled) setGeo(d); }).catch(() => { /* boundaries optional */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const init = () => {
      if (mapRef.current) return;
      const map = L.map(el, { zoomControl: true, attributionControl: true, minZoom: 3, maxZoom: 18, scrollWheelZoom: true, wheelPxPerZoomLevel: 120 });
      map.setView([9.082, 8.6753], 6);
      map.createPane("checklist-attention");
      if (map.getPane("checklist-attention")) map.getPane("checklist-attention")!.style.zIndex = "650";
      basemapCleanupRef.current = addChecklistBasemap(map);
      L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
      // Simple north arrow — standard cartographic furniture for field maps.
      const north = new (L.Control.extend({
        onAdd: () => {
          const d = L.DomUtil.create("div", "");
          d.innerHTML = '<div class="checklist-map-north" aria-label="North">▲<br/>N</div>';
          return d;
        },
      }))({ position: "topright" });
      north.addTo(map);
      mapRef.current = map;
      markerRef.current = L.layerGroup().addTo(map);
      setTimeout(() => { try { map.invalidateSize(); } catch { /* noop */ } }, 0);
      setReady((t) => t + 1);
    };
    if (el.clientWidth === 0 || el.clientHeight === 0) {
      const ro = new ResizeObserver(() => {
        if (el.clientWidth > 0 && el.clientHeight > 0) { init(); ro.disconnect(); }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }
    init();
  return undefined;
}, []);

  useEffect(() => () => { basemapCleanupRef.current?.(); mapRef.current?.remove(); mapRef.current = null; }, []);

  const statesKey = dataStates.join("|");

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    return attachChecklistBoundaries(map, {
      states: filters.state ? [filters.state] : dataStates,
      lga: filters.lga, ward: filters.ward,
    }, setBoundaryStatus);
  }, [ready, filters.state, filters.lga, filters.ward, statesKey]);

  // Frame the selected public geography without changing any captured coordinates.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;
    const states = new Set((filters.state ? [filters.state] : dataStates).map(adminStateKey));
    const features = (filters.lga ? geo.lgas : geo.states).features.filter((f) =>
      (!states.size || states.has(adminStateKey(f.properties.state))) &&
      (!filters.lga || clean(f.properties.lga) === clean(filters.lga)));
    const bounds = L.geoJSON({ type: "FeatureCollection", features } as GeoJSON.GeoJsonObject).getBounds();
    const frame = requestAnimationFrame(() => {
      map.invalidateSize();
      const pointBounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
      const auditBounds = L.latLngBounds(points.filter((p) => p.audit).map((p) => [p.lat, p.lng] as [number, number]));
      const geographicTarget = filters.ward && pointBounds.isValid() ? pointBounds : bounds.isValid() ? bounds : pointBounds;
      // An out-of-State finding must not be framed off-screen merely because
      // the dashboard is scoped to its reported State.
      const target = auditBounds.isValid()
        ? geographicTarget.isValid() ? geographicTarget.extend(auditBounds) : auditBounds
        : geographicTarget;
      viewBoundsRef.current = target.isValid() ? target : null;
      if (target.isValid()) map.fitBounds(target, { padding: [32, 32], maxZoom: 15 });
      else map.setView([9.082, 8.6753], 6);
    });
    return () => cancelAnimationFrame(frame);
  }, [geo, ready, filters.state, filters.lga, filters.ward, points, statesKey]);

  // Ordinary markers cluster for speed. Priority evidence uses one canvas layer,
  // above every cluster, so a red/amber point is never averaged out of sight.
  useEffect(() => {
    const map = mapRef.current;
    const group = markerRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!points.length) return;

    const popupHtml = (p: ChecklistMapPoint) => p.audit
      ? `<div class="checklist-popup-stack">${p.popup}${checklistLocationAuditPopup(p.audit)}</div>`
      : p.popup;
    const popup = (p: ChecklistMapPoint) => () => pointImageryPopup(
      popupHtml(p), p.captures ?? (p.count! > 1 ? [] : [{ ...p, ...p.audit, accuracy: p.auditInput?.accuracy ?? p.audit?.accuracy ?? null }]),
      (point) => { map.closePopup(); setImageryPoint(point); },
    );
    const ordinaryPoints = points.filter((p) => !p.attention && !p.audit);
    if (ordinaryPoints.length) {
      const cluster = (L as any).markerClusterGroup
        ? (L as any).markerClusterGroup({
            chunkedLoading: true,
            showCoverageOnHover: false,
            maxClusterRadius: 48,
            iconCreateFunction: clusterIcon,
          })
        : L.layerGroup();

      const markers = ordinaryPoints.map((p) =>
        L.marker([p.lat, p.lng], { icon: markerIcon(p), title: p.count! > 1 ? `${p.count} captured locations` : `Captured GPS: ${p.community || "Field record"}`, ptKind: p.kind, ptColor: p.color, ptCount: p.count ?? 1 } as any)
          .bindPopup(popup(p), { maxWidth: 360, className: "checklist-detail-popup" }),
      );
      if ((cluster as any).addLayers) (cluster as any).addLayers(markers);
      else markers.forEach((m) => m.addTo(cluster as L.LayerGroup));
      group.addLayer(cluster as L.Layer);
    }

    // Priority and audited points share the bounded canvas layer. Audited
    // records receive an outer alert ring and a full reported/GPS comparison.
    const priorityPoints = points.filter((p) => p.attention || p.audit);
    if (priorityPoints.length) {
      const renderer = L.canvas({ pane: "checklist-attention", padding: 0.5 });
      group.addLayer(renderer);
      const priorityLayer = L.layerGroup();
      for (const p of priorityPoints) {
        const attentionLabel = p.audit
          ? "Outside reported State"
          : p.attention === "not-started" ? "Not Started" : p.attention === "halted" ? "Halted" : "Not offered";
        if (p.audit) {
          L.circleMarker([p.lat, p.lng], {
            renderer, radius: 10, color: NOT_OFFERED_COLOR, weight: 3,
            opacity: 0.9, fill: false, interactive: false, bubblingMouseEvents: false,
          }).addTo(priorityLayer);
        }
        L.circleMarker([p.lat, p.lng], {
          renderer,
          radius: p.audit ? 6 : p.attention === "not-offered" ? 6 : 7,
          color: "#ffffff",
          weight: 2.5,
          opacity: 1,
          fillColor: p.color,
          fillOpacity: 0.96,
          bubblingMouseEvents: false,
        })
          .bindPopup(popup(p), { maxWidth: 360, className: "checklist-detail-popup", autoPanPadding: [24, 24] })
          .bindTooltip(p.audit ? checklistLocationAuditTooltip(p.audit) : `${esc(p.community) || "Field record"} · ${attentionLabel}`, {
            direction: "top", opacity: 0.96, className: p.audit ? "checklist-location-tooltip" : "",
          })
          .addTo(priorityLayer);
      }
      group.addLayer(priorityLayer);
    }
  }, [points, ready]);


  useEffect(() => {
    const fix = () => { try { mapRef.current?.invalidateSize(); } catch { /* noop */ } };
    const timers = [setTimeout(fix, 200), setTimeout(fix, 800)];
    window.addEventListener("resize", fix);
    return () => { timers.forEach(clearTimeout); window.removeEventListener("resize", fix); };
  }, [geo]);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-muted/20 text-foreground">
      {imageryPoint && <Suspense fallback={<p role="status" className="px-3 py-2 text-sm">Opening satellite inspection…</p>}><PointImagery finding={imageryPoint} onClose={() => setImageryPoint(null)} /></Suspense>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><MapPin className="h-3.5 w-3.5 text-primary" />{(recordCount ?? points.length).toLocaleString()} mapped locations{recordCount != null && recordCount !== points.length ? ` · ${points.length.toLocaleString()} overview clusters` : ""}</span>
        <Button variant="ghost" size="sm" className="h-9 gap-1.5 text-xs" onClick={() => {
          const map = mapRef.current;
          if (!map) return;
          if (viewBoundsRef.current) map.fitBounds(viewBoundsRef.current, { padding: [32, 32], maxZoom: 15 });
          else map.setView([9.082, 8.6753], 6);
        }}><LocateFixed className="h-3.5 w-3.5" />Reset view</Button>
      </div>
      <div className="relative">
      <div ref={containerRef} aria-label="Checklist geographic coverage map" className="checklist-map w-full overflow-hidden" style={{ height }} />
      {points.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-md bg-background/90 px-3 py-1.5 text-xs text-muted-foreground shadow">
            No GPS coordinates in the current filter
          </span>
        </div>
      )}
      </div>
      <div className="space-y-1 border-t bg-card px-3 py-2 text-[10px] text-muted-foreground">
        <div className="flex flex-wrap gap-x-4 gap-y-1"><span className="checklist-boundary-key checklist-boundary-key-state">State outline</span><span className="checklist-boundary-key checklist-boundary-key-lga">LGA outline</span><span className="checklist-boundary-key checklist-boundary-key-ward">Ward outline (zoom in)</span></div>
        <p role="status">{boundaryStatus}</p>
        <p>Select a location, then View satellite &amp; Pegman. Overview groups let you choose an original captured GPS.</p>
        {points.some((point) => point.attention || point.audit) && (
          <p className="font-medium text-foreground">Priority and out-of-State points stay visible above clusters at every zoom. Hover or select an audited point for reported versus GPS-derived geography.</p>
        )}
      </div>
    </div>
  );
}

const Legend = ({ items }: { items: { color: string; label: string; glyph?: string | undefined }[] }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 text-xs font-medium text-muted-foreground">
    {items.map((i) => (
      <span key={i.label} className="flex items-center gap-1">
        <span
          className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold text-primary-foreground"
          style={{ background: i.color }}
        >{i.glyph ?? ""}</span>
        {i.label}
      </span>
    ))}
  </div>
);

/* -------------------------------------------------------------------- main */

export default function ChecklistMaps({
  parents, respondents, filters,
}: { parents: Row[]; respondents: Row[]; filters: ChecklistFilterState }) {
  const communitySourcePoints = useMemo<ChecklistMapPoint[]>(() => {
    const out: ChecklistMapPoint[] = [];
    parents.forEach((p, index) => {
      const g = parsePoint(p["GPS"] ?? p["_geolocation"]);
      if (!g) return;
      const status = lbl("Status_of_MDA", p["Status_of_MDA"]) || "Unspecified";
      const attention = statusAttention(status);
      const id = `community:${s(p["_id"]) || s(p["_uuid"]) || index}`;
      out.push({
        lat: g.lat, lng: g.lng, kind: "dot", color: statusColor(status), attention,
        community: s(p["COMMUNITIES"]) || "Community",
        auditInput: auditInput(id, p, g),
        popup: checklistMapPopup({
          title: s(p["COMMUNITIES"]) || "Community",
          status,
          attention,
          details: checklistRowDetails(p),
        }),
      });
    });
    return out;
  }, [parents]);

  const householdSourcePoints = useMemo<ChecklistMapPoint[]>(() => {
    const out: ChecklistMapPoint[] = [];
    respondents.forEach((r, index) => {
      const g = parsePoint(r["GPS_of_Household"]);
      if (!g) return;
      const raw = r["Were_you_OFFERED_the_medicine_s"];
      const offeredLabel = lbl("Were_you_OFFERED_the_medicine_s", raw);
      const offered = isOffered(raw, offeredLabel);
      const attention = explicitNotOffered(raw, offeredLabel) ? "not-offered" as const : undefined;
      const people = checklistPeople(r);
      const id = `household:${s(r["_id"]) || s(r["_uuid"]) || `${s(r["parent_uuid"])}-${r["respondent_index"] ?? index}`}`;
      out.push({
        lat: g.lat, lng: g.lng,
        kind: offered ? "tick" : "cross",
        color: offered ? OFFERED_COLOR : NOT_OFFERED_COLOR,
        offered,
        attention,
        community: s(r["COMMUNITIES"]) || "Household",
        lga: s(r["LGA"]),
        auditInput: auditInput(id, r, g),
        people: [
          people.monitor ? `Independent Monitor: ${people.monitor}` : "",
          people.supervisor ? `Supervisor: ${people.supervisor}` : "",
        ].filter(Boolean),
        popup: checklistMapPopup({
          title: s(r["COMMUNITIES"]) || "Household / class",
          status: `Medicine offer: ${offeredLabel || "Not recorded"}`,
          attention,
          details: [
            { label: "Swallowed", value: lbl("swallow", r["swallow"]) },
            ...checklistRowDetails(r),
          ],
        }),
      });
    });
    return out;
  }, [respondents]);

  const locationAuditInputs = useMemo(() => [
    ...communitySourcePoints, ...householdSourcePoints,
  ].flatMap((point) => point.auditInput ? [point.auditInput] : []), [communitySourcePoints, householdSourcePoints]);
  const locationAudit = useChecklistLocationAudit(locationAuditInputs);

  // Preserve the original one-point-per-community overview only for ordinary
  // records. Every audited visit remains independently selectable.
  const communityPoints = useMemo<ChecklistMapPoint[]>(() => {
    const out: ChecklistMapPoint[] = [];
    const seen = new Set<string>();
    for (const point of communitySourcePoints) {
      const audit = point.auditInput ? locationAudit.byId[point.auditInput.id] : undefined;
      const key = audit
        ? `audit|${point.auditInput!.id}`
        : `${clean(point.auditInput?.reportedState)}|${clean(point.auditInput?.reportedLga)}|${clean(point.auditInput?.reportedWard)}|${clean(point.community)}|${point.attention ?? "ordinary"}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...point, audit });
    }
    return out;
  }, [communitySourcePoints, locationAudit.byId]);

  const householdPoints = useMemo(() => householdSourcePoints.map((point) => ({
    ...point,
    audit: point.auditInput ? locationAudit.byId[point.auditInput.id] : undefined,
  })), [householdSourcePoints, locationAudit.byId]);

  // Roughly 2 km overview cells keep 80,000+ household records responsive.
  // Counts and offered/not-offered breakdowns still include every source point.
  const householdClusters = useMemo<ChecklistMapPoint[]>(() => clusterByGrid(
    householdPoints.filter((point) => !point.attention && !point.audit),
    (point) => ({ lat: point.lat, long: point.lng }),
    0.02,
  ).map((cluster) => {
    const offered = cluster.rows.filter((point) => point.offered).length;
    const notOffered = cluster.count - offered;
    const mostlyOffered = offered >= notOffered;
    const communities = [...new Set(cluster.rows.map((point) => point.community).filter(Boolean))];
    const lgas = [...new Set(cluster.rows.map((point) => point.lga).filter(Boolean))];
    const team = [...new Set(cluster.rows.flatMap((point) => point.people ?? []))];
    return {
      lat: cluster.lat,
      lng: cluster.long,
      captures: cluster.rows,
      count: cluster.count,
      offered: mostlyOffered,
      kind: mostlyOffered ? "tick" : "cross",
      color: mostlyOffered ? OFFERED_COLOR : NOT_OFFERED_COLOR,
      popup: `<div style="font-size:12px;line-height:1.55">
        <strong>${cluster.count.toLocaleString()} household${cluster.count === 1 ? "" : "s"} / class${cluster.count === 1 ? "" : "es"}</strong><br/>
        Offered: <strong style="color:${OFFERED_COLOR}">${offered.toLocaleString()}</strong> · Not offered: <strong style="color:${NOT_OFFERED_COLOR}">${notOffered.toLocaleString()}</strong><br/>
        LGA: ${esc(lgas.join(", ")) || "—"}<br/>
        ${communities.length ? `Communities: ${esc(communities.slice(0, 5).join(", "))}${communities.length > 5 ? "…" : ""}<br/>` : ""}
        ${team.length ? `Monitoring team: ${esc(team.slice(0, 4).join(" · "))}${team.length > 4 ? " …" : ""}<br/>` : ""}
        <span style="color:#64748b">Overview cluster centre; select a nearby point for this combined total.</span>
      </div>`,
    };
  }), [householdPoints]);
  const householdMapPoints = useMemo(() => [
    ...householdClusters,
    ...householdPoints.filter((point) => point.attention || point.audit),
  ], [householdClusters, householdPoints]);

  // Only the State(s) that actually carry synced records are drawn.
  const dataStates = useMemo(() => {
    const set = new Map<string, string>();
    for (const r of [...parents, ...respondents]) {
      const st = s((r as Row)["State"]);
      if (st && !set.has(clean(st))) set.set(clean(st), st);
    }
    return [...set.values()].sort((a, b) => a.localeCompare(b));
  }, [parents, respondents]);

  const scope = [filters.ward, filters.lga, filters.state].filter(Boolean)[0]
    || (dataStates.length ? `${dataStates.length} State(s) with data` : "No synced State");
  const asOf = new Date().toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });

  const caption = (unit: string, n: number) => (
    <p className="text-[10px] leading-relaxed text-muted-foreground">
      <span className="font-semibold text-foreground">Coverage:</span>{" "}
      {dataStates.length ? dataStates.join(", ") : "—"} · {n.toLocaleString()} {unit}
      {" · "}<span className="font-semibold text-foreground">Source:</span> Integrated MDA Supervisory Checklist (field-synced), as of {asOf}.
      {" "}Administrative boundaries are indicative only.
    </p>
  );

  return (
    <div className="space-y-4">
      <ChecklistLocationAuditPanel audit={locationAudit} />
      <div className="grid gap-4 xl:grid-cols-2">
      <Card className="flex min-w-0 flex-col overflow-hidden rounded-2xl border-border/70 shadow-xs">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b bg-gradient-to-r from-primary/10 to-card px-4 py-4">
          <CardTitle className="flex min-w-0 items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">Communities Visited · Status of MDA</span>
          </CardTitle>
          <Badge variant="outline" className="shrink-0 text-[10px]">{communityPoints.length} point(s) · {scope}</Badge>
        </CardHeader>
        <CardContent className="min-w-0 space-y-2 p-4">
          <GeoMap points={communityPoints} filters={filters} dataStates={dataStates} />
          <Legend items={STATUS_COLORS.map((c) => ({ color: c.color, label: c.label }))} />
          {caption("communities mapped", communityPoints.length)}
        </CardContent>
      </Card>

      <Card className="flex min-w-0 flex-col overflow-hidden rounded-2xl border-border/70 shadow-xs">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b bg-gradient-to-r from-primary/10 to-card px-4 py-4">
          <CardTitle className="flex min-w-0 items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">Households / Classes · Medicine Offered</span>
          </CardTitle>
          <Badge variant="outline" className="shrink-0 text-[10px]">{householdPoints.length} point(s) · {scope}</Badge>
        </CardHeader>
        <CardContent className="min-w-0 space-y-2 p-4">
          <GeoMap points={householdMapPoints} filters={filters} dataStates={dataStates} recordCount={householdPoints.length} />
          <Legend items={[
            { color: OFFERED_COLOR, label: "Offered the medicine(s)", glyph: "✓" },
            { color: NOT_OFFERED_COLOR, label: "Not offered", glyph: "✕" },
          ]} />
          {caption("households / classes surveyed", householdPoints.length)}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

