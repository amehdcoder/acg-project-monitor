// What the signed-in person can reach: their projects, and which of them have Beneficiary Records set up.
import { createContext, useContext, type ReactNode } from "react";

import { getMobileHome, type GetMobileHomeOutput } from "./api.gen";
import { useSaved, type Saved } from "./saved";

export type HomeProject = GetMobileHomeOutput["projects"][number];

const HomeContext = createContext<Saved<GetMobileHomeOutput> | null>(null);

export function HomeProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const home = useSaved(enabled ? "home" : null, getMobileHome);
  return <HomeContext.Provider value={home}>{children}</HomeContext.Provider>;
}

export function useHome(): Saved<GetMobileHomeOutput> {
  const home = useContext(HomeContext);
  if (!home) throw new Error("useHome needs HomeProvider above it");
  return home;
}

/** Projects where Longitudinal Beneficiary Records is switched on and set up. */
export function recordsProjects(home: GetMobileHomeOutput | null): HomeProject[] {
  return (home?.projects ?? []).filter((project) => project.recordsEnabled);
}
