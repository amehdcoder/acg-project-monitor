import { escapeHtmlText } from "@/lib/security/escapeHtml";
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
import { useEffect, useMemo, useRef, useState } from "react";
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
import { loadNigeriaGeo, lgaKey } from "@/components/Dashboard/ops/lgaGeo";
import { resolveChecklistValue } from "./checklistSchema";
import type { ChecklistFilterState } from "./ChecklistFilters";
import { clusterByGrid } from "@/lib/isc/presentationClusters";


type Row = Record<string, unknown>;

const s = (v: unknown) => String(v ?? "").trim();
const lbl = (field: string, v: unknown) => s(resolveChecklistValue(field, v) || v);
const clean = (v: unknown) => s(v).toLowerCase().replace(/[^a-z0-9]/g, "");

const esc = (v: unknown) =>
  s(v).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/* --------------------------------------------------------------------- GPS */

function parsePoint(v: unknown): { lat: number; lng: number } | null {
  if (!v) return null;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const lat = Number(o.lat ?? o.latitude);
    const lng = Number(o.long ?? o.lon ?? o.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  }
  const p = s(v).split(/[\s,]+/).map(Number);
  if (p.length < 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
  if (p[0] === 0 && p[1] === 0) return null;
  return { lat: p[0], lng: p[1] };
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

/** Independent monitor name when available, otherwise the designation. */
export function collector(row: Row): { label: string; value: string } {
  const monitor = lbl("Independent_Monitor_s_Name", row.Independent_Monitor_s_Name);
  if (monitor && !/^n\/?a$/i.test(monitor)) return { label: "Independent Monitor", value: monitor };
  const desig = lbl("Designation", row.Designation);
  return { label: "Designation", value: desig || "—" };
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

interface Pt {
  lat: number; lng: number;
  color: string;
  kind: "dot" | "tick" | "cross";
  popup: string;
  count?: number;
  offered?: boolean;
  community?: string;
  lga?: string;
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


function markerIcon(p: Pt): L.DivIcon {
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

/** Loose state-name equivalence (handles Nasarawa/Nassarawa, FCT variants, …). */
const sameState = (a: string, b: string) => {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.startsWith(b) || b.startsWith(a)) return true;
  const strip = (v: string) => v.replace(/state$/, "").replace(/s{2,}/g, "s");
  return strip(a) === strip(b);
};

function GeoMap({
  points, filters, dataStates, height = 460, recordCount,
}: { points: Pt[]; filters: ChecklistFilterState; dataStates: string[]; height?: number; recordCount?: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const boundaryRef = useRef<L.GeoJSON | null>(null);
  const markerRef = useRef<L.LayerGroup | null>(null);
  const viewBoundsRef = useRef<L.LatLngBounds | null>(null);
  const basemapCleanupRef = useRef<(() => void) | null>(null);
  const [geo, setGeo] = useState<any | null>(null);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadNigeriaGeo().then((d) => { if (!cancelled) setGeo(d); }).catch(() => { /* boundaries optional */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const init = () => {
      if (mapRef.current) return;
      const map = L.map(el, { zoomControl: true, attributionControl: true, minZoom: 3, maxZoom: 18, scrollWheelZoom: true, wheelPxPerZoomLevel: 120 });
      map.setView([9.082, 8.6753], 6);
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
  }, []);

  useEffect(() => () => { basemapCleanupRef.current?.(); mapRef.current?.remove(); mapRef.current = null; }, []);

  const statesKey = dataStates.join("|");

  // Administrative boundaries — only the State(s) that actually have synced data.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;
    if (boundaryRef.current) { try { map.removeLayer(boundaryRef.current); } catch { /* noop */ } }

    const wantState = clean(filters.state);
    const wantLga = clean(filters.lga);
    const syncStates = dataStates.map(clean).filter(Boolean);

    const inScope = (f: any) => {
      const st = clean(f?.properties?.state);
      const lg = clean(f?.properties?.lga);
      if (wantState) {
        if (!sameState(st, wantState)) return false;
        if (wantLga && !(lg === wantLga || lg.startsWith(wantLga) || wantLga.startsWith(lg))) return false;
        return true;
      }
      // No explicit filter → restrict the canvas to States with synced data.
      if (!syncStates.length) return false;
      return syncStates.some((x) => sameState(st, x));
    };

    const bounds = L.latLngBounds([]);
    const scoped = !!wantState;
    const layer = L.geoJSON(geo, {
      filter: inScope,
      style: () => ({
        fillColor: "#eff6ff",
        fillOpacity: scoped ? 0.16 : 0.1,
        color: "#1e3a8a",
        weight: scoped ? 1.4 : 0.9,
        opacity: 0.85,
      }) as L.PathOptions,
      onEachFeature: (f: any, lyr: L.Layer) => {
        const st = s(f?.properties?.state), lg = s(f?.properties?.lga);
        (lyr as L.Path).bindTooltip(`${escapeHtmlText(lg)}${escapeHtmlText(st ? `, ${st}` : "")}`, { sticky: true, direction: "top" });
        (lyr as L.Path).on("mouseover", () => (lyr as L.Path).setStyle({ fillOpacity: 0.28, weight: 2 }));
        (lyr as L.Path).on("mouseout", () => (lyr as L.Path).setStyle({ fillOpacity: scoped ? 0.16 : 0.1, weight: scoped ? 1.4 : 0.9 }));
        try { bounds.extend((lyr as any).getBounds()); } catch { /* noop */ }
      },
    });
    layer.addTo(map);
    layer.bringToBack();
    boundaryRef.current = layer;

    requestAnimationFrame(() => {
      try {
        map.invalidateSize();
        const ptBounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
        // Ward filter has no boundary file — zoom to the ward's points instead.
        const target = filters.ward && ptBounds.isValid()
          ? ptBounds
          : bounds.isValid() ? bounds : ptBounds;
        viewBoundsRef.current = target.isValid() ? target : null;
        if (target.isValid()) map.fitBounds(target, { padding: [32, 32], maxZoom: 15 });
        else map.setView([9.082, 8.6753], 6);
      } catch { /* noop */ }
    });
  }, [geo, ready, filters.state, filters.lga, filters.ward, points, statesKey, dataStates]);


  // Data markers — clustered so thousands of points stay smooth.
  useEffect(() => {
    const map = mapRef.current;
    const group = markerRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!points.length) return;

    const cluster = (L as any).markerClusterGroup
      ? (L as any).markerClusterGroup({
          chunkedLoading: true,
          showCoverageOnHover: false,
          maxClusterRadius: 48,
          iconCreateFunction: clusterIcon,
        })
      : L.layerGroup();

    const markers = points.map((p) =>
      L.marker([p.lat, p.lng], { icon: markerIcon(p), ptKind: p.kind, ptColor: p.color, ptCount: p.count ?? 1 } as any)
        .bindPopup(p.popup, { maxWidth: 300 }),
    );
    if ((cluster as any).addLayers) (cluster as any).addLayers(markers);
    else markers.forEach((m) => m.addTo(cluster as L.LayerGroup));

    group.addLayer(cluster as L.Layer);
  }, [points, ready]);


  useEffect(() => {
    const fix = () => { try { mapRef.current?.invalidateSize(); } catch { /* noop */ } };
    const timers = [setTimeout(fix, 200), setTimeout(fix, 800)];
    window.addEventListener("resize", fix);
    return () => { timers.forEach(clearTimeout); window.removeEventListener("resize", fix); };
  }, [geo]);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-muted/20">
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
    </div>
  );
}

const Legend = ({ items }: { items: { color: string; label: string; glyph?: string }[] }) => (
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
  const communityPoints = useMemo<Pt[]>(() => {
    const out: Pt[] = [];
    const seen = new Set<string>();
    for (const p of parents) {
      const g = parsePoint(p.GPS ?? p._geolocation);
      if (!g) continue;
      const status = lbl("Status_of_MDA", p.Status_of_MDA) || "Unspecified";
      const key = `${clean(p.State)}|${clean(p.LGA)}|${clean(p.Ward)}|${clean(p.COMMUNITIES)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const who = collector(p);
      out.push({
        lat: g.lat, lng: g.lng, kind: "dot", color: statusColor(status),
        popup: `<div style="font-size:12px;line-height:1.5">
          <strong>${esc(p.COMMUNITIES) || "—"}</strong><br/>
          <span style="color:${statusColor(status)};font-weight:600">${esc(status)}</span><br/>
          State: ${esc(p.State) || "—"}<br/>LGA: ${esc(p.LGA) || "—"}<br/>
          Ward: ${esc(p.Ward) || "—"}<br/>FLHF: ${esc(p.FLHF) || "—"}<br/>
          ${esc(who.label)}: <strong>${esc(who.value)}</strong><br/>
          Visited: ${esc(s(p._submission_time).slice(0, 10)) || "—"}
        </div>`,
      });
    }
    return out;
  }, [parents]);

  const householdPoints = useMemo<Pt[]>(() => {
    const out: Pt[] = [];
    for (const r of respondents) {
      const g = parsePoint(r.GPS_of_Household);
      if (!g) continue;
      const raw = r.Were_you_OFFERED_the_medicine_s;
      const offeredLabel = lbl("Were_you_OFFERED_the_medicine_s", raw);
      const offered = isOffered(raw, offeredLabel);
      const who = collector(r);
      out.push({
        lat: g.lat, lng: g.lng,
        kind: offered ? "tick" : "cross",
        color: offered ? OFFERED_COLOR : NOT_OFFERED_COLOR,
        offered,
        community: s(r.COMMUNITIES) || "Household",
        lga: s(r.LGA),

        popup: `<div style="font-size:12px;line-height:1.5">
          <strong>${esc(r.COMMUNITIES) || "Household"}</strong><br/>
          Offered medicine(s): <strong style="color:${offered ? "#16a34a" : "#dc2626"}">${esc(offeredLabel) || "—"}</strong><br/>
          Swallowed: ${esc(lbl("swallow", r.swallow)) || "—"}<br/>
          State: ${esc(r.State) || "—"}<br/>LGA: ${esc(r.LGA) || "—"}<br/>
          Ward: ${esc(r.Ward) || "—"}<br/>FLHF: ${esc(r.FLHF) || "—"}<br/>
          ${esc(who.label)}: <strong>${esc(who.value)}</strong>
        </div>`,
      });
    }
    return out;
  }, [respondents]);

  // Roughly 2 km overview cells keep 80,000+ household records responsive.
  // Counts and offered/not-offered breakdowns still include every source point.
  const householdClusters = useMemo<Pt[]>(() => clusterByGrid(
    householdPoints,
    (point) => ({ lat: point.lat, long: point.lng }),
    0.02,
  ).map((cluster) => {
    const offered = cluster.rows.filter((point) => point.offered).length;
    const notOffered = cluster.count - offered;
    const mostlyOffered = offered >= notOffered;
    const communities = [...new Set(cluster.rows.map((point) => point.community).filter(Boolean))];
    const lgas = [...new Set(cluster.rows.map((point) => point.lga).filter(Boolean))];
    return {
      lat: cluster.lat,
      lng: cluster.long,
      count: cluster.count,
      offered: mostlyOffered,
      kind: mostlyOffered ? "tick" : "cross",
      color: mostlyOffered ? OFFERED_COLOR : NOT_OFFERED_COLOR,
      popup: `<div style="font-size:12px;line-height:1.55">
        <strong>${cluster.count.toLocaleString()} household${cluster.count === 1 ? "" : "s"} / class${cluster.count === 1 ? "" : "es"}</strong><br/>
        Offered: <strong style="color:${OFFERED_COLOR}">${offered.toLocaleString()}</strong> · Not offered: <strong style="color:${NOT_OFFERED_COLOR}">${notOffered.toLocaleString()}</strong><br/>
        LGA: ${esc(lgas.join(", ")) || "—"}<br/>
        ${communities.length ? `Communities: ${esc(communities.slice(0, 5).join(", "))}${communities.length > 5 ? "…" : ""}<br/>` : ""}
        <span style="color:#64748b">Overview cluster centre; select a nearby point for this combined total.</span>
      </div>`,
    };
  }), [householdPoints]);

  // Only the State(s) that actually carry synced records are drawn.
  const dataStates = useMemo(() => {
    const set = new Map<string, string>();
    for (const r of [...parents, ...respondents]) {
      const st = s((r as Row).State);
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
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="flex min-w-0 flex-col overflow-hidden rounded-2xl border-border/70 shadow-sm">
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

      <Card className="flex min-w-0 flex-col overflow-hidden rounded-2xl border-border/70 shadow-sm">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b bg-gradient-to-r from-primary/10 to-card px-4 py-4">
          <CardTitle className="flex min-w-0 items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">Households / Classes · Medicine Offered</span>
          </CardTitle>
          <Badge variant="outline" className="shrink-0 text-[10px]">{householdPoints.length} point(s) · {scope}</Badge>
        </CardHeader>
        <CardContent className="min-w-0 space-y-2 p-4">
          <GeoMap points={householdClusters} filters={filters} dataStates={dataStates} recordCount={householdPoints.length} />
          <Legend items={[
            { color: OFFERED_COLOR, label: "Offered the medicine(s)", glyph: "✓" },
            { color: NOT_OFFERED_COLOR, label: "Not offered", glyph: "✕" },
          ]} />
          {caption("households / classes surveyed", householdPoints.length)}
        </CardContent>
      </Card>
    </div>
  );
}

