import { Crosshair, Loader2, MapPin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EyeGps } from "@/lib/eyeReport/gps";

interface Props {
  value: EyeGps | null; required?: boolean | undefined; busy: boolean; error: string;
  onCapture: () => void; onRemove: () => void;
}

export default function EyeGpsCapture({ value, required = false, busy, error, onCapture, onRemove }: Props) {
  return <section className="space-y-3 rounded-lg border border-eye-blue/20 bg-eye-mint p-4 md:col-span-2" aria-label="Report GPS location">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-sm font-bold text-eye-deep"><MapPin className="h-5 w-5 text-eye-teal" /> Reporting GPS location{required && <span className="text-destructive" aria-label="required">*</span>}</h3>
      <div className="flex gap-2">
        <Button type="button" onClick={onCapture} disabled={busy} className="min-h-12 bg-eye-blue text-primary-foreground hover:bg-eye-deep">{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Crosshair className="mr-2 h-4 w-4" />}{busy ? (value ? "Improving fix…" : "Capturing…") : value ? "Recapture GPS" : "Capture GPS"}</Button>
        {value && <Button type="button" variant="outline" size="icon" className="h-12 w-12" aria-label="Remove GPS location" onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>}
      </div>
    </div>
    {value ? <div className="grid gap-2 text-sm sm:grid-cols-3" aria-live="polite">
      <div><p className="text-xs text-muted-foreground">Latitude / Longitude</p><p className="font-mono font-semibold">{value.lat.toFixed(6)}, {value.lng.toFixed(6)}</p></div>
      <div><p className="text-xs text-muted-foreground">GPS accuracy</p><p className="font-semibold">± {Math.round(value.accuracy)} m</p></div>
      <div><p className="text-xs text-muted-foreground">Captured</p><p className="font-semibold">{new Date(value.captured_at).toLocaleString()}</p></div>
      <p className="text-xs font-semibold text-status-success sm:col-span-3">{busy ? "Location kept — still listening for a more precise fix. You can carry on with the report." : "Location captured and kept with this report."}</p>
      {!busy && value.accuracy > 100 && <p className="text-xs text-eye-orange sm:col-span-3">Low GPS precision — recapture outdoors if possible.</p>}
    </div> : <p className={`text-xs ${required && !busy ? "font-semibold text-destructive" : "text-muted-foreground"}`} aria-live="polite">{busy ? "Looking for your location — this can take up to 45 seconds indoors. You can carry on with the report meanwhile." : required ? "Required — capture the GPS location at the facility before saving. GPS works without internet." : "No GPS captured"}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}{!required && " You can still save without GPS."}</p>}
  </section>;
}
