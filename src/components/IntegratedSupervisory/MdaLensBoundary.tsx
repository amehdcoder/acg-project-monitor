import { createContext, useContext, cloneElement, type ReactElement, type ReactNode } from "react";
import { rowInLensScope, campaignInLensScope, readKoboGeo, readKoboCampaign, type MdaLensGrant } from "@/lib/mdaLens/config";
import type { KoboCache } from "./koboClient";

export const MdaLensBoundaryContext = createContext<{ canExport: boolean; lens: MdaLensGrant | null }>({ canExport: true, lens: null });
export function MdaLensBoundary({ canExport, lens, children }: { canExport: boolean; lens: MdaLensGrant | null; children: ReactNode }) {
  return <MdaLensBoundaryContext.Provider value={{ canExport, lens }}>{children}</MdaLensBoundaryContext.Provider>;
}
/** Keep the original control, but make every nested download honor the Lens. */
export function MdaExportGate({ children }: { children: ReactElement<any> }) {
  const { canExport } = useContext(MdaLensBoundaryContext);
  return cloneElement(children, { disabled: !canExport || children.props.disabled, onClick: (event: unknown) => {
    if (canExport && !children.props.disabled) children.props.onClick?.(event);
  } });
}
export function scopeLensCache(cache: KoboCache | null, lens: MdaLensGrant | null): KoboCache | null {
  if (!cache || !lens) return cache;
  const keep = (row: Record<string, unknown>) => {
    const geo = readKoboGeo(row);
    return rowInLensScope(lens, geo.state, geo.lga, geo.ward) && campaignInLensScope(lens, readKoboCampaign(row));
  };
  const results = (cache.results || []).filter(keep);
  return { ...cache, results, flatResults: (cache.flatResults || []).filter(keep), count: results.length };
}
