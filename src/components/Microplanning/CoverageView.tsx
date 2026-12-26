import { MdaExportGate } from "@/components/IntegratedSupervisory/MdaLensBoundary";
import { escapeHtmlText } from "@/lib/security/escapeHtml";
import { disposeMap } from "@/lib/microplanning/disposeMap";
import { drawFlhfCatchments } from "@/lib/microplanning/flhfCatchments";
import { attachGeoFeatures } from "@/lib/microplanning/geoFeatures";
import { drawNigeriaAdminBoundaries } from "@/lib/microplanning/leafletAdminBoundaries";
import { loadNigeriaAdminBoundaries, selectAdminBoundaries } from "@/lib/microplanning/nigeriaAdminBoundaries";
import { renderBatches } from "@/lib/microplanning/renderBatches";
import { useTablePagination } from "@/hooks/useTablePagination";
import DatasetPagination from "./DatasetPagination";
import { useState, useMemo, useEffect, useRef, useCallback, memo } from "react";
import { deriveOnce } from "@/lib/microplanning/derivedCache";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Save, MapPin, AlertTriangle, CheckCircle2, Target, TrendingUp, Eye, Download } from "lucide-react";
import { downloadCoverageXlsForm } from "@/lib/microplanning/generateCoverageXLSForm";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTargetPopFields } from "@/hooks/useTargetPopFields";
import { useLeafletStreetView } from "@/components/maps/LeafletStreetView";
import useRealtimeCoverageEntries from "@/hooks/useRealtimeCoverageEntries";
import { TabSyncStatus } from "./TabSyncStatus";
import CoverageExcelExchange from "./CoverageExcelExchange";
import type { WorkbookAllocation } from "@/lib/microplanning/coverageWorkbook";
import { coverageTargetPopulation, type MedicineReturn } from "@/lib/microplanning/coverageExchange";
import { useContinuousHeatmap } from "@/hooks/useContinuousHeatmap";
import { drawContinuousHeatmap } from "@/lib/microplanning/continuousHeatmap";
import { HEAT_GRADIENT } from "@/lib/microplanning/heatmaps";
import { NO_DATA } from "@/lib/microplanning/espenMaps";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isPersistedId = (id: string) => UUID_RE.test(id);

function coverageHeatStyle(target: number, treated: number) {
  if (target <= 0) return { color: NO_DATA, label: "Target population not recorded" };
  if (treated <= 0) return { color: "#8E0F14", label: "Missed — no treatment recorded" };
  const coverage = (treated / target) * 100;
  if (coverage >= 80) return { color: "#0A22C9", label: `${coverage.toFixed(1)}% coverage` };
  if (coverage >= 65) return { color: "#1AA3E6", label: `${coverage.toFixed(1)}% coverage` };
  if (coverage >= 50) return { color: "#F5B800", label: `${coverage.toFixed(1)}% coverage` };
  return { color: "#E32B2B", label: `${coverage.toFixed(1)}% coverage` };
}

interface CoverageEntry {
  id: string;
  state: string;
  lga: string;
  ward: string;
  flhf_name: string;
  community_name: string;
  settlement_name: string | null;
  community_latitude: number | null;
  community_longitude: number | null;
  settlement_latitude: number | null;
  settlement_longitude: number | null;
  flhf_latitude: number | null;
  flhf_longitude: number | null;
  estimated_total_population: number | null;
  estimated_children_5_14: number | null;
  estimated_adults_15_plus: number | null;
  total_treated: number | null;
  medicine_used?: number | null | undefined;
  number_of_households?: number | null | undefined;
  households_treated?: number | null | undefined;
  year_of_microplanning: number | null;
  campaign_type: string | null;
  total_households_reported?: number | null | undefined;
  total_households_treated?: number | null | undefined;
  medicine_returns?: MedicineReturn[] | null | undefined;
  coverage_target_population?: number | null | undefined;
}


interface CoverageViewProps {
  entries: CoverageEntry[];
  onRefresh: () => void;
  entriesReady?: boolean | undefined;
  projectId?: string | null | undefined;
  projectName?: string | null | undefined;
  allocationRows?: WorkbookAllocation[] | undefined;
  readOnly?: boolean | undefined;
}

const CoverageView = ({ entries, onRefresh, projectId, projectName, allocationRows = [], readOnly, entriesReady = true }: CoverageViewProps) => {
  useRealtimeCoverageEntries(projectId ?? null, onRefresh);
  const [editedTreated, setEditedTreated] = useState<Record<string, string>>({});
  const [editedUsed, setEditedUsed] = useState<Record<string, string>>({});
  const [editedHHReported, setEditedHHReported] = useState<Record<string, string>>({});
  const [editedHHTreated, setEditedHHTreated] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const [filterLga, setFilterLga] = useState<string>("all");
  const [filterWard, setFilterWard] = useState<string>("all");
  const [showMap, setShowMap] = useState(false);
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const { attach: attachSv, panel: streetViewPanel } = useLeafletStreetView();

  const { calcTargetPop, label: targetPopLabel } = useTargetPopFields(projectName);

  const getTargetPop = useCallback((e: CoverageEntry) => {
    const sum = calcTargetPop(e as any);
    if (sum > 0) return coverageTargetPopulation(e,sum);
    // Fallback when none of the selected disaggregation fields have values
    return coverageTargetPopulation(e,((e.estimated_children_5_14 || 0) + (e.estimated_adults_15_plus || 0)) || (e.estimated_total_population || 0));
  }, [calcTargetPop]);

  // Cascading filters
  const allLgas = useMemo(() => [...new Set(entries.map(e => e.lga))].sort(), [entries]);
  const filteredWards = useMemo(() => {
    const base = filterLga !== "all" ? entries.filter(e => e.lga === filterLga) : entries;
    return [...new Set(base.map(e => e.ward))].sort();
  }, [entries, filterLga]);

  const filtered = useMemo(() => {
    let e = entries;
    if (filterLga !== "all") e = e.filter(x => x.lga === filterLga);
    if (filterWard !== "all") e = e.filter(x => x.ward === filterWard);
    return e;
  }, [entries, filterLga, filterWard]);

  const pagination = useTablePagination(filtered, 20);
  const continuousHeat = useContinuousHeatmap(filtered, showMap);

  // Reset ward when LGA changes
  useEffect(() => { setFilterWard("all"); }, [filterLga]);

  // One-pass, remount-safe KPI derivation. Realtime replacements invalidate it
  // automatically because the parent supplies a new filtered array identity.
  const kpis = useMemo(() => deriveOnce(filtered, `coverage-kpis-v1:${targetPopLabel}`, () => {
    let totalTarget = 0;
    let totalTreated = 0;
    let totalMedicineUsed = 0;
    let communitiesCovered = 0;
    let communitiesMissed = 0;
    let geotagged = 0;
    let coveredGeo = 0;
    for (const e of filtered) {
      totalTarget += getTargetPop(e);
      totalTreated += e.total_treated || 0;
      totalMedicineUsed += e.medicine_used || 0;
      const covered = e.total_treated != null && e.total_treated > 0;
      if (covered) communitiesCovered++;
      else communitiesMissed++;
      if (e.community_latitude && e.community_longitude) {
        geotagged++;
        if (covered) coveredGeo++;
      }
    }
    return {
      totalTarget,
      totalTreated,
      totalMedicineUsed,
      therapeuticCoverage: totalTarget > 0 ? (totalTreated / totalTarget) * 100 : 0,
      geoCoverage: geotagged > 0 ? (coveredGeo / geotagged) * 100 : 0,
      communitiesCovered,
      communitiesMissed,
      totalCommunities: filtered.length,
    };
  }), [filtered, getTargetPop, targetPopLabel]);

  const handleSave = async (id: string) => {
    const treatedVal = editedTreated[id];
    const usedVal = editedUsed[id];
    const hhReportedVal = editedHHReported[id];
    const hhTreatedVal = editedHHTreated[id];
    if (treatedVal === undefined && usedVal === undefined && hhReportedVal === undefined && hhTreatedVal === undefined) return;
    if (!isPersistedId(id)) {
      toast({
        title: "Demo row — not saved",
        description: "This is a sample/demo community. Create or import a real microplan entry to save coverage data.",
        variant: "destructive",
      });
      return;
    }
    setSaving(id);
    const patch: Record<string, number | null> = {};
    if (treatedVal !== undefined) patch["total_treated"] = treatedVal === "" ? null : Number(treatedVal);
    if (usedVal !== undefined) patch["medicine_used"] = usedVal === "" ? null : Number(usedVal);
    if (hhReportedVal !== undefined) patch["total_households_reported"] = hhReportedVal === "" ? null : Number(hhReportedVal);
    if (hhTreatedVal !== undefined) patch["total_households_treated"] = hhTreatedVal === "" ? null : Number(hhTreatedVal);
    
    const { error } = await supabase
      .from("microplan_entries")
      .update(patch as any)
      .eq("id", id);
    if (error) {
      toast({ title: "Error saving", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "✅ Saved" });
      setEditedTreated(prev => { const n = { ...prev }; delete n[id]; return n; });
      setEditedUsed(prev => { const n = { ...prev }; delete n[id]; return n; });
      setEditedHHReported(prev => { const n = { ...prev }; delete n[id]; return n; });
      setEditedHHTreated(prev => { const n = { ...prev }; delete n[id]; return n; });
      onRefresh();
    }
    setSaving(null);
  };


  // Map rendering
  useEffect(() => {
    if (!showMap || !mapContainerRef.current) return;
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }

    const map = L.map(mapContainerRef.current, { zoomControl: true, attributionControl: true });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    attachSv(map);
    let live = true;
    let removeBoundaries: (() => void) | undefined;
    void loadNigeriaAdminBoundaries().then(data => {
      if (live) removeBoundaries = drawNigeriaAdminBoundaries(map, selectAdminBoundaries(data, filtered.map(entry => entry.state))).remove;
    }).catch(() => {
      if (live) toast({ title: "State/LGA outlines unavailable", description: "Reconnect and reopen the map; coverage records are unchanged." });
    });

    const geoEntries = filtered.filter(e => e.community_latitude && e.community_longitude);
    if (geoEntries.length === 0) {
      map.setView([9.06, 7.49], 6);
      return () => { live = false; removeBoundaries?.(); disposeMap(map); mapRef.current = null; };
    }

    const bounds: L.LatLngTuple[] = geoEntries.flatMap(e => e.community_latitude != null && e.community_longitude != null ? [[e.community_latitude, e.community_longitude] as L.LatLngTuple] : []);

    const cancel = renderBatches(geoEntries, e => {
      const lat = e.community_latitude;
      const lng = e.community_longitude;
      if (lat == null || lng == null) return;
      bounds.push([lat, lng]);

      const target = getTargetPop(e);
      const treated = e.total_treated || 0;
      const coverage = target > 0 ? (treated / target) * 100 : 0;
      const isMissed = treated === 0;

      const color = coverageHeatStyle(target, treated).color;
      const fillOpacity = 0.9;
      const radius = Math.max(3, Math.min(8, Math.sqrt(target / 50) / 2));

      const marker = L.circleMarker([lat, lng], {
        radius,
        fillColor: color,
        fillOpacity,
        color: isMissed ? "#991b1b" : "#fff",
        weight: isMissed ? 2.5 : 1.5,
        className: isMissed ? "coverage-missed-marker" : "",
      });

      const popupHtml = `
        <div style="min-width:200px;font-family:inherit;">
          <div style="font-weight:700;font-size:14px;margin-bottom:6px;">${escapeHtmlText(e.community_name)}</div>
          ${e.settlement_name ? `<div style="font-size:11px;color:hsl(var(--muted-foreground));margin-bottom:4px;">Settlement: ${escapeHtmlText(e.settlement_name)}</div>` : ""}
          <div style="font-size:11px;color:hsl(var(--muted-foreground));margin-bottom:8px;">${escapeHtmlText(e.ward)} · ${escapeHtmlText(e.lga)} · ${escapeHtmlText(e.state)}</div>
          <div style="display:flex;gap:8px;margin-bottom:6px;">
            <div style="flex:1;background:hsl(var(--muted));padding:6px 8px;border-radius:8px;text-align:center;">
              <div style="font-size:10px;color:hsl(var(--muted-foreground));">Coverage</div>
              <div style="font-size:16px;font-weight:800;color:hsl(var(--foreground));">${target > 0 ? coverage.toFixed(1) + '%' : 'N/A'}</div>
            </div>
            <div style="flex:1;background:hsl(var(--muted));padding:6px 8px;border-radius:8px;text-align:center;">
              <div style="font-size:10px;color:hsl(var(--muted-foreground));">Treated</div>
              <div style="font-size:14px;font-weight:700;">${treated.toLocaleString()}</div>
            </div>
            <div style="flex:1;background:hsl(var(--muted));padding:6px 8px;border-radius:8px;text-align:center;">
              <div style="font-size:10px;color:hsl(var(--muted-foreground));">Target</div>
              <div style="font-size:14px;font-weight:700;">${target.toLocaleString()}</div>
            </div>
          </div>
          ${isMissed ? '<div style="background:hsl(var(--muted));border:1px solid hsl(var(--border));padding:4px 8px;border-radius:6px;font-size:11px;color:hsl(var(--chart-danger));text-align:center;font-weight:600;">⚠️ MISSED — No treatment recorded</div>' : ''}
        </div>
      `;
      marker.bindPopup(popupHtml, { maxWidth: 300 });
      marker.addTo(map);

      // Add pulsing ring for missed communities
      if (isMissed) {
        L.circleMarker([lat, lng], {
          radius: radius + 6,
          fillColor: "transparent",
          fillOpacity: 0,
          color: "#ef4444",
          weight: 1.5,
          opacity: 0.5,
          dashArray: "4,4",
          className: "coverage-pulse-ring",
        }).addTo(map);
      }
    });

    // FLHF catchment areas + "H" facility markers
    geoEntries.forEach(e => { if (e.flhf_latitude && e.flhf_longitude) bounds.push([e.flhf_latitude, e.flhf_longitude]); });
    const removeFeatures = attachGeoFeatures(map);
    const removeCatchments = drawFlhfCatchments(map, geoEntries, { points: true });

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: false });
    }

    return () => { live = false; removeCatchments(); removeFeatures(); removeBoundaries?.(); cancel(); disposeMap(map); mapRef.current = null; };
  }, [showMap, filtered, getTargetPop]);

  // Treatment-coverage gaps become hotter; strong coverage stays cool.
  useEffect(() => {
    const map = mapRef.current;
    if (!showMap || !map) return;
    return drawContinuousHeatmap(map, continuousHeat.points, {
      getStyle: (point) => {
        const target = getTargetPop(point.entry);
        const treated = point.entry.total_treated || 0;
        const style = coverageHeatStyle(target, treated);
        const coverage = target > 0 ? Math.min(100, (treated / target) * 100) : null;
        return { intensity: coverage == null ? null : 1 - coverage / 100, label: style.label };
      },
    });
  }, [showMap, continuousHeat.points, getTargetPop]);

  const getCoverageColor = (coverage: number) => {
    if (coverage >= 80) return "text-emerald-600 dark:text-emerald-400";
    if (coverage >= 50) return "text-amber-600 dark:text-amber-400";
    return "text-red-600 dark:text-red-400";
  };

  const getCoverageBg = (coverage: number) => {
    if (coverage >= 80) return "bg-emerald-100 dark:bg-emerald-900/30";
    if (coverage >= 50) return "bg-amber-100 dark:bg-amber-900/30";
    return "bg-red-100 dark:bg-red-900/30";
  };

  return (
    <div className="space-y-4">
      {/* Tab header — Download Coverage XLSForm */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-semibold">Coverage Reporting</h3>
          <p className="text-xs text-muted-foreground">Kobo submissions land in <code>microplan_coverage</code> in real time.</p>
          <div className="mt-1"><TabSyncStatus projectId={projectId ?? null} table="microplan_coverage" syncEventStatus="coverage_sync" onResync={onRefresh} /></div>
        </div>
        <MdaExportGate><Button
          variant="outline" size="sm" className="gap-1.5"
          onClick={() => {
            const file = downloadCoverageXlsForm({});
            toast({ title: "Coverage XLSForm ready", description: file });
          }}
        >
          <Download className="h-3.5 w-3.5" />
          Download Coverage XLSForm
        </Button></MdaExportGate>
      </div>
      <CoverageExcelExchange key={projectId} entries={entries} allocations={allocationRows} projectId={projectId} projectName={projectName} target={(e) => getTargetPop(e as CoverageEntry)} onRefresh={onRefresh} readOnly={readOnly} entriesReady={entriesReady}/>
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-border/50 bg-gradient-to-br from-blue-50 to-background dark:from-blue-950/20">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 mb-1">
              <Target className="h-4 w-4 text-blue-600" />
              <p className="text-[10px] text-muted-foreground font-medium">Therapeutic Coverage</p>
            </div>
            <p className={`text-2xl font-black tabular-nums ${getCoverageColor(kpis.therapeuticCoverage)}`}>
              {kpis.therapeuticCoverage.toFixed(1)}%
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {kpis.totalTreated.toLocaleString()} treated / {kpis.totalTarget.toLocaleString()} target
            </p>
          </CardContent>
        </Card>
        <Card className="border-border/50 bg-gradient-to-br from-emerald-50 to-background dark:from-emerald-950/20">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 mb-1">
              <MapPin className="h-4 w-4 text-emerald-600" />
              <p className="text-[10px] text-muted-foreground font-medium">Geographic Coverage</p>
            </div>
            <p className={`text-2xl font-black tabular-nums ${getCoverageColor(kpis.geoCoverage)}`}>
              {kpis.geoCoverage.toFixed(1)}%
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {kpis.communitiesCovered} of {kpis.totalCommunities} geotagged communities reached
            </p>
          </CardContent>
        </Card>
        <Card className="border-border/50 bg-gradient-to-br from-green-50 to-background dark:from-green-950/20">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <p className="text-[10px] text-muted-foreground font-medium">Communities Covered</p>
            </div>
            <p className="text-2xl font-black tabular-nums text-green-600">
              {kpis.communitiesCovered}
            </p>
            <div className="w-full h-1.5 bg-muted rounded-full mt-1 overflow-hidden">
              <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${kpis.totalCommunities > 0 ? (kpis.communitiesCovered / kpis.totalCommunities) * 100 : 0}%` }} />
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50 bg-gradient-to-br from-red-50 to-background dark:from-red-950/20">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <p className="text-[10px] text-muted-foreground font-medium">Communities Missed</p>
            </div>
            <p className="text-2xl font-black tabular-nums text-red-600">
              {kpis.communitiesMissed}
            </p>
            <div className="w-full h-1.5 bg-muted rounded-full mt-1 overflow-hidden">
              <div className="h-full bg-red-500 rounded-full transition-all" style={{ width: `${kpis.totalCommunities > 0 ? (kpis.communitiesMissed / kpis.totalCommunities) * 100 : 0}%` }} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters + Map Toggle */}
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={filterLga} onValueChange={setFilterLga}>
          <SelectTrigger className="w-[160px] h-8 text-xs"><SelectValue placeholder="All LGAs" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All LGAs</SelectItem>
            {allLgas.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterWard} onValueChange={setFilterWard}>
          <SelectTrigger className="w-[160px] h-8 text-xs"><SelectValue placeholder="All Wards" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Wards</SelectItem>
            {filteredWards.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant={showMap ? "default" : "outline"}
          onClick={() => setShowMap(!showMap)}
          className="gap-1.5"
        >
          <Eye className="h-3.5 w-3.5" />
          {showMap ? "Hide Coverage Map" : "Show Coverage Map"}
        </Button>
      </div>

      {/* Coverage Map */}
      {showMap && (
        <Card className="border-border/50 overflow-hidden">
          <div ref={mapContainerRef} style={{ height: "500px", width: "100%" }} className="rounded-lg" />
          {streetViewPanel}
          {/* Legend */}
          <div className="p-3 border-t border-border bg-muted/20">
            <p className="text-[10px] font-semibold text-muted-foreground mb-2">CONTINUOUS COVERAGE-GAP HEAT · {continuousHeat.points.length.toLocaleString()} GEOTAGGED RECORDS</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 text-[11px]">
                <span>≥ 80% coverage</span>
                <span className="h-3 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${Object.entries(HEAT_GRADIENT).map(([stop, color]) => `${color} ${Number(stop) * 100}%`).join(", ")})` }} />
                <span>Missed (0%)</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]"><span className="h-3 w-4 rounded-sm" style={{ background: NO_DATA }} /><span>Target not recorded</span></div>
              <div className="flex items-center gap-1.5 text-[11px]"><span className="flhf-legend-h">H</span><span>FLHF location</span></div>
            </div>
            <p className="text-[9px] text-muted-foreground mt-1.5">Smooth heat shows where untreated need is concentrated. Each surface is clipped to its own LGA; tap near a record for measured coverage.</p>
          </div>
        </Card>
      )}

      {/* Data Entry Table */}
      <Card className="border-border/50">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="px-3 py-2.5 text-left font-semibold border-r border-primary/70">State</th>
                  <th className="px-3 py-2.5 text-left font-semibold border-r border-primary/70">LGA</th>
                  <th className="px-3 py-2.5 text-left font-semibold border-r border-primary/70">Ward</th>
                  <th className="px-3 py-2.5 text-left font-semibold border-r border-primary/70">FLHF</th>
                  <th className="px-3 py-2.5 text-left font-semibold border-r border-primary/70">Community</th>
                  <th className="px-3 py-2.5 text-left font-semibold border-r border-primary/70">Settlement</th>
                  <th className="px-3 py-2.5 text-right font-semibold border-r border-primary/70">Target Pop</th>
                  <th className="px-3 py-2.5 text-right font-semibold border-r border-primary/70 w-[110px]">Total Treated</th>
                  <th className="px-3 py-2.5 text-right font-semibold border-r border-primary/70 w-[110px]">Total HHs</th>
                  <th className="px-3 py-2.5 text-right font-semibold border-r border-primary/70 w-[110px]">Treated HHs</th>
                  <th className="px-3 py-2.5 text-right font-semibold border-r border-primary/70">Coverage %</th>
                  <th className="px-3 py-2.5 text-center font-semibold w-[60px]">Save</th>

                </tr>
              </thead>
              <tbody>
                {pagination.paginatedData.map((e, i) => {
                  const target = getTargetPop(e);
                  const currentTreated = editedTreated[e.id] !== undefined ? Number(editedTreated[e.id]) || 0 : (e.total_treated || 0);
                  const coverage = target > 0 ? (currentTreated / target) * 100 : 0;
                  const isMissed = currentTreated === 0;

                  return (
                    <tr
                      key={e.id}
                      className={`border-b border-border/30 transition-colors ${
                        isMissed ? "bg-red-50/50 dark:bg-red-950/10" : i % 2 === 0 ? "bg-background" : "bg-muted/20"
                      } hover:bg-muted/40`}
                    >
                      <td className="px-3 py-2 border-r border-border/20">{e.state}</td>
                      <td className="px-3 py-2 border-r border-border/20">{e.lga}</td>
                      <td className="px-3 py-2 border-r border-border/20">{e.ward}</td>
                      <td className="px-3 py-2 border-r border-border/20">{e.flhf_name}</td>
                      <td className="px-3 py-2 border-r border-border/20 font-medium">{e.community_name}</td>
                      <td className="px-3 py-2 border-r border-border/20 text-muted-foreground">{e.settlement_name || "—"}</td>
                      <td className="px-3 py-2 border-r border-border/20 text-right tabular-nums">{target.toLocaleString()}</td>
                      <td className="px-2 py-1 border-r border-border/20">
                        <Input
                          type="number"
                          min={0}
                          value={editedTreated[e.id] !== undefined ? editedTreated[e.id] : (e.total_treated ?? "")}
                          onChange={(ev) => setEditedTreated(prev => ({ ...prev, [e.id]: ev.target.value }))}
                          className="h-7 text-xs text-right tabular-nums w-full"
                          placeholder="0"
                        />
                      </td>
                      <td className="px-2 py-1 border-r border-border/20">
                        <Input
                          type="number"
                          min={0}
                          value={editedHHReported[e.id] !== undefined ? editedHHReported[e.id] : (e.total_households_reported ?? "")}
                          onChange={(ev) => setEditedHHReported(prev => ({ ...prev, [e.id]: ev.target.value }))}
                          className="h-7 text-xs text-right tabular-nums w-full"
                          placeholder="0"
                        />
                      </td>
                      <td className="px-2 py-1 border-r border-border/20">
                        <Input
                          type="number"
                          min={0}
                          value={editedHHTreated[e.id] !== undefined ? editedHHTreated[e.id] : (e.total_households_treated ?? "")}
                          onChange={(ev) => setEditedHHTreated(prev => ({ ...prev, [e.id]: ev.target.value }))}
                          className="h-7 text-xs text-right tabular-nums w-full"
                          placeholder="0"
                        />
                      </td>

                      <td className="px-3 py-2 border-r border-border/20 text-right">
                        <span className={`font-bold tabular-nums ${getCoverageColor(coverage)}`}>
                          {target > 0 ? coverage.toFixed(1) + "%" : "—"}
                        </span>
                        {isMissed && target > 0 && (
                          <Badge variant="outline" className="ml-1 text-[8px] border-red-300 text-red-600 px-1">MISSED</Badge>
                        )}
                      </td>
                      <td className="px-2 py-1 text-center">
                        {(editedTreated[e.id] !== undefined || editedHHReported[e.id] !== undefined || editedHHTreated[e.id] !== undefined) && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => handleSave(e.id)}
                            disabled={saving === e.id}
                          >
                            <Save className="h-3 w-3 text-primary" />
                          </Button>
                        )}
                      </td>

                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={11} className="text-center py-8 text-muted-foreground">
                      No entries found for selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="bg-primary text-primary-foreground font-bold">
                    <td colSpan={6} className="px-3 py-2.5 border-r border-primary/70">TOTAL</td>
                    <td className="px-3 py-2.5 text-right tabular-nums border-r border-primary/70">
                      {filtered.reduce((s, e) => s + getTargetPop(e), 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums border-r border-primary/70">
                      {filtered.reduce((s, e) => s + (e.total_treated || 0), 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums border-r border-primary/70">
                      {filtered.reduce((s, e) => s + (e.total_households_reported || 0), 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums border-r border-primary/70">
                      {filtered.reduce((s, e) => s + (e.total_households_treated || 0), 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums border-r border-primary/70">
                      {kpis.therapeuticCoverage.toFixed(1)}%
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <DatasetPagination pagination={pagination} />
        </CardContent>
      </Card>

      <style>{`
        .coverage-pulse-ring {
          animation: coverage-pulse 2s ease-in-out infinite;
        }
        @keyframes coverage-pulse {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.8; }
        }
      `}</style>
    </div>
  );
};

export default memo(CoverageView);
