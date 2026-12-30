// KoboCollect's own colours: the blue bar across the top and the blue of its buttons and picked answers, with a
// lighter blue on a dark screen so they stay readable.
export interface KoboColors {
  bar: string;
  onBar: string;
  accent: string;
  onAccent: string;
  required: string;
}

export function koboColors(scheme: "light" | "dark"): KoboColors {
  return scheme === "dark"
    ? { bar: "#14568f", onBar: "#ffffff", accent: "#6cbcf7", onAccent: "#06223a", required: "#ff8a80" }
    : { bar: "#2095f3", onBar: "#ffffff", accent: "#1976d2", onAccent: "#ffffff", required: "#d32f2f" };
}
