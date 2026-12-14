import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AUDIT_IMAGERY_REFERENCE, AUDIT_IMAGERY_SERVICE, fetchImageryCitations } from "@/lib/isc/checklistImageryEvidence";
import type { ChecklistImageryPoint } from "./checklistPointImagery";
import { attachStreetViewControl } from "@/lib/maps/leafletStreetViewControl";
const StreetView = lazy(() => import("@/components/maps/GoogleStreetViewPanel"));

/** Only mounted by an explicit audit action; zero imagery work on dashboard load. */
export default function ChecklistAuditImagery({ finding, onClose }: { finding: ChecklistImageryPoint; onClose: () => void }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(18);
  const [street, setStreet] = useState<{ lat: number; lng: number } | null>(null);
  const [tileError, setTileError] = useState(false);
  const tile = useRef<L.TileLayer | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const citations = useQuery({ queryKey: ["audit-imagery-citations", finding.lat, finding.lng, zoom], queryFn: ({ signal }) => fetchImageryCitations(finding.lat, finding.lng, zoom, signal), staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false });
  useEffect(() => {
    if (!element) return;
    const map = L.map(element, { scrollWheelZoom: true, wheelPxPerZoomLevel: 120, maxZoom: 23 }).setView([finding.lat, finding.lng], 18);
    mapRef.current = map;
    const imagery = L.tileLayer(`${AUDIT_IMAGERY_SERVICE}/tile/{z}/{y}/{x}`, { maxNativeZoom: 23, maxZoom: 23, attribution: '© Esri, Vantor, Earthstar Geographics, GIS User Community' }).addTo(map);
    tile.current = imagery;
    imagery.on("tileerror", () => {
      setTileError(true);
      if (map.getZoom() > 19 && imagery.options.maxNativeZoom !== 19) { imagery.options.maxNativeZoom = 19; imagery.redraw(); }
    });
    L.marker([finding.lat, finding.lng], { icon: L.divIcon({ className: "", html: '<span style="display:block;width:20px;height:20px;border:3px solid white;border-radius:50%;background:#e11d48;box-shadow:0 0 0 3px #e11d4870"></span>', iconSize: [20, 20], iconAnchor: [10, 10] }), title: "Captured GPS" }).addTo(map);
    if (finding.accuracy != null && finding.accuracy > 0) L.circle([finding.lat, finding.lng], { radius: finding.accuracy, weight: 1 }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);
    const detach = attachStreetViewControl(map, { onPick: (lat, lng) => setStreet({ lat, lng }) });
    map.on("zoomend", () => setZoom(map.getZoom()));
    const resize = new ResizeObserver(() => map.invalidateSize()); resize.observe(element);
    return () => { resize.disconnect(); detach(); map.remove(); mapRef.current = null; tile.current = null; };
  }, [element, finding.lat, finding.lng, finding.accuracy]);
  return <>
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[94dvh] w-[96vw] max-w-5xl overflow-y-auto p-4">
        <DialogHeader className="text-left">
          <DialogTitle>Satellite evidence at captured GPS</DialogTitle>
          <DialogDescription>{[`${finding.lat.toFixed(6)}, ${finding.lng.toFixed(6)}`, [finding.actualState, finding.actualLga, finding.actualWard].filter(Boolean).join(" → ")].filter(Boolean).join(" · ")}</DialogDescription>
        </DialogHeader>
        <div ref={setElement} role="region" aria-label="Captured GPS satellite map" className="h-[50dvh] min-h-[260px] w-full rounded-lg border" />
        {tileError && <p role="alert" className="text-xs text-destructive">Some imagery tiles could not load. Refresh or use the external satellite link; audit findings remain available.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => { setTileError(false); if (tile.current) { tile.current.options.maxNativeZoom = 23; tile.current.setUrl(`${AUDIT_IMAGERY_SERVICE}/tile/{z}/{y}/{x}?refresh=${Date.now()}`); } void citations.refetch(); }}>Refresh current imagery</Button>
          <Button type="button" onClick={() => setStreet({ lat: finding.lat, lng: finding.lng })}>Open pegman at captured GPS</Button>
          <Button type="button" variant="outline" onClick={() => mapRef.current?.setView([finding.lat, finding.lng], 18)}>Return to captured GPS</Button>
          <a className="self-center text-xs text-primary underline" href={`https://www.google.com/maps/@${finding.lat},${finding.lng},18z/data=!3m1!1e3`} target="_blank" rel="noopener noreferrer">Compare in Google satellite</a>
        </div>
        <div className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">Current Esri World Imagery · zoom {zoom}</p>
          {citations.isFetching ? <p>Checking source date and resolution…</p> : citations.data?.length ? citations.data.map((c, i) => <p key={i} className="mt-1">{c.source || "Source unspecified"} · acquired {c.date || "date not supplied"} · {c.resolutionM == null ? "resolution not supplied" : `${c.resolutionM} m source resolution`}{c.accuracyM == null ? "" : ` · ${c.accuracyM} m source positional accuracy`}{c.release ? ` · ${c.release}` : ""}</p>) : <p>Acquisition date and resolution are not available for this point/zoom. No date or resolution has been assumed.</p>}
          <p className="mt-2">The viewer uses the provider’s current mosaic, not a frozen dated release. Updates follow provider publication and caching; highest resolution and newest acquisition cannot both be guaranteed everywhere. This is historical satellite/aerial imagery, not a live feed or evidence of who attended. Street-level photos may be distant or unavailable; check their date and distance before corroborating.</p>
          <p className="mt-1">Zoom levels up to 23 are supported where the provider has tiles. Zooming does not improve native source resolution; unavailable high-zoom tiles fall back to enlarged lower-zoom imagery. Source citations refer to the captured GPS, not every surrounding tile.</p>
          <a href={AUDIT_IMAGERY_REFERENCE} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-primary underline">Imagery source and coverage</a>
        </div>
      </DialogContent>
    </Dialog>
    {street && <Suspense fallback={<p role="status" className="fixed bottom-4 right-4 z-[10001] rounded border bg-background p-3 text-foreground">Opening street imagery…</p>}><StreetView open onOpenChange={open => !open && setStreet(null)} lat={street.lat} lng={street.lng} accuracy={street.lat === finding.lat && street.lng === finding.lng ? finding.accuracy : null} title="Corroborating street imagery — check date and distance" /></Suspense>}
  </>;
}