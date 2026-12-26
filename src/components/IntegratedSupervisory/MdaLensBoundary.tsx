import { createContext, useContext, cloneElement, forwardRef, type ReactElement, type ReactNode } from "react";
import { rowInLensScope, campaignInLensScope, projectInLensScope, readKoboProject, readKoboGeo, readKoboCampaign, type MdaLensGrant } from "@/lib/mdaLens/config";
import type { KoboCache } from "./koboClient";

export const MdaLensBoundaryContext = createContext<{ canExport: boolean; lens: MdaLensGrant | null }>({ canExport: true, lens: null });
export function MdaLensBoundary({ canExport, lens, children }: { canExport: boolean; lens: MdaLensGrant | null; children: ReactNode }) {
  return <MdaLensBoundaryContext.Provider value={{ canExport, lens }}>{children}</MdaLensBoundaryContext.Provider>;
}
/** Keep the original control, but make every nested download honor the Lens. */
export const MdaExportGate = forwardRef<HTMLElement, { children: ReactElement<any> } & Record<string, any>>(function MdaExportGate({ children, ...controlProps }, ref) {
  const { canExport } = useContext(MdaLensBoundaryContext);
  const blocked = !canExport || !!children.props.disabled || !!controlProps["disabled"];
  const guard = (name: string) => (event: any) => {
    if (blocked) { event.preventDefault?.(); event.stopPropagation?.(); return; }
    children.props[name]?.(event);
    if (!event.defaultPrevented) controlProps[name]?.(event);
  };
  return cloneElement(children, {
    ...controlProps,
    ...(ref ? { ref } : {}),
    disabled: blocked,
    onClick: guard("onClick"),
    onClickCapture: guard("onClickCapture"),
    onSelect: guard("onSelect"),
  });
});
export function scopeLensCache(cache: KoboCache | null, lens: MdaLensGrant | null): KoboCache | null {
  if (!cache || !lens) return cache;
  const keep = (row: Record<string, unknown>) => {
    const geo = readKoboGeo(row);
    return rowInLensScope(lens, geo.state, geo.lga, geo.ward) && campaignInLensScope(lens, readKoboCampaign(row)) && projectInLensScope(lens, readKoboProject(row));
  };
  const results = (cache.results || []).filter(keep);
  return { ...cache, results, flatResults: (cache.flatResults || []).filter(keep), count: results.length };
}
