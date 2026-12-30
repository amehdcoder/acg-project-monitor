// What the signed-in person can reach: their projects, and which of them have Beneficiary Records set up.
import { createContext, useContext, type ReactNode } from "react";

import { getMobileHome, type GetMobileHomeOutput } from "./api.gen";
import { deviceHome } from "./device";
import { readJson } from "./storage";
import { useSaved, type Saved } from "./saved";

export type HomeProject = GetMobileHomeOutput["projects"][number];

const HomeContext = createContext<Saved<GetMobileHomeOutput> | null>(null);

/** A phone that joined a project by code has one project and no account: its home is that project. */
const joinedHome = async (): Promise<GetMobileHomeOutput> => deviceHome(undefined, await readJson<GetMobileHomeOutput>("saved:home").catch(() => null));

export function HomeProvider({ enabled, device = false, children }: { enabled: boolean; device?: boolean; children: ReactNode }) {
  const home = useSaved(enabled ? "home" : null, device ? joinedHome : getMobileHome);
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
