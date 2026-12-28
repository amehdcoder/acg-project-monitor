// The project the phone is working in, remembered per account, and what belongs to it.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import type { BlankForm } from "./blank-core";
import { useBlankForms } from "./blank-forms";
import { useEntries } from "./entries";
import type { Entry } from "./entries-core";
import { useHome } from "./home";
import { inProject, knownProjects, pickProject, type Project } from "./project-core";
import { readJson, writeJson } from "./storage";

const CHOSEN = "project:current";
/** Where the Records tab kept its own choice before one project was shared by both tabs. */
const OLD_CHOSEN = "records:project";

interface ProjectState {
  projects: Project[];
  /** Null only while the person belongs to no project and has no forms on the phone. */
  current: Project | null;
  choose: (id: string) => void;
}

const ProjectContext = createContext<ProjectState | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const home = useHome();
  const blanks = useBlankForms();
  const [chosenId, setChosenId] = useState<string | null>(null);

  // Signing in as someone else starts from that account's own choice.
  const account = home.data?.user.name ?? null;
  useEffect(() => {
    let live = true;
    void (async () => {
      const saved = (await readJson<string>(CHOSEN)) ?? (await readJson<string>(OLD_CHOSEN));
      if (live) setChosenId(saved);
    })();
    return () => {
      live = false;
    };
  }, [account]);

  const member = home.data?.projects;
  const projects = useMemo(() => knownProjects(member ?? [], blanks), [member, blanks]);
  const current = useMemo(() => pickProject(projects, chosenId), [projects, chosenId]);
  const choose = useCallback((id: string) => {
    setChosenId(id);
    void writeJson(CHOSEN, id);
  }, []);
  const value = useMemo(() => ({ projects, current, choose }), [projects, current, choose]);
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject(): ProjectState {
  const state = useContext(ProjectContext);
  if (!state) throw new Error("useProject needs ProjectProvider above it");
  return state;
}

/** The open project's drafts, ready and sent entries. */
export function useProjectEntries(): Entry[] {
  const entries = useEntries();
  const { current } = useProject();
  return useMemo(() => entries.filter((entry) => inProject(entry, current)), [entries, current]);
}

/** The open project's forms on this phone. */
export function useProjectBlanks(): BlankForm[] {
  const blanks = useBlankForms();
  const { current } = useProject();
  return useMemo(() => blanks.filter((blank) => inProject(blank, current)), [blanks, current]);
}
