// GAD-7 and PHQ-9 as they are recorded against a person: the questions, the look and the scoring. Plain data and
// rules, mirroring the web app's `standardAssessments/definitions.ts` and `MentalHealthServiceForm`; keep in step.
// The server scores the answers again when the entry arrives, so what is stored never depends on this copy.

export type ScreenerCode = "gad_7" | "phq_9";

/** The screening form a service name stands for, as the web app decides it. */
export function screenerForService(serviceName: string | null | undefined): ScreenerCode | null {
  const name = (serviceName ?? "").toLowerCase();
  if (name.includes("gad")) return "gad_7";
  if (name.includes("phq")) return "phq_9";
  return null;
}

export const FREQUENCIES = [
  { value: "0", label: "Not at all" },
  { value: "1", label: "Several days" },
  { value: "2", label: "More than half the days" },
  { value: "3", label: "Nearly every day" },
] as const;

export const DIFFICULTIES = [
  { value: "not", label: "Not difficult at all" },
  { value: "somewhat", label: "Somewhat difficult" },
  { value: "very", label: "Very difficult" },
  { value: "extremely", label: "Extremely difficult" },
] as const;

const FUNCTIONAL = "How difficult have these problems made it for you to do your work, take care of things at home, or get along with other people?";

export interface Screener {
  code: ScreenerCode;
  name: string;
  subtitle: string;
  intro: string;
  /** Answer keys are `<prefix>_1`, `<prefix>_2`… in question order. */
  prefix: "gad" | "phq";
  items: string[];
  functionalKey: string;
  functionalLabel: string;
  /** GAD-7 also asks when the symptoms began. */
  onsetKey: string | null;
}

export const SCREENERS: Record<ScreenerCode, Screener> = {
  gad_7: {
    code: "gad_7",
    name: "GAD-7",
    subtitle: "General Anxiety Disorder",
    intro: "The questions below ask how often the patient has experienced anxiety symptoms over the past two weeks.",
    prefix: "gad",
    items: [
      "Feeling nervous, anxious or on edge",
      "Not being able to stop or control worrying",
      "Worrying too much about different things",
      "Trouble relaxing",
      "Being so restless that it is hard to sit still",
      "Becoming easily annoyed or irritated",
      "Feeling afraid as if something awful might happen",
    ],
    functionalKey: "gad_functional",
    functionalLabel: FUNCTIONAL,
    onsetKey: "gad_onset",
  },
  phq_9: {
    code: "phq_9",
    name: "PHQ-9",
    subtitle: "Patient Health Questionnaire",
    intro: "Over the last 2 weeks, how often has the patient been bothered by any of the following problems?",
    prefix: "phq",
    items: [
      "Little interest or pleasure in doing things",
      "Feeling down, depressed, or hopeless",
      "Trouble falling or staying asleep, or sleeping too much",
      "Feeling tired or having little energy",
      "Poor appetite or overeating",
      "Feeling bad about yourself — or that you are a failure or have let yourself or your family down",
      "Trouble concentrating on things, such as reading the newspaper or watching television",
      "Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual",
      "Thoughts that you would be better off dead or of hurting yourself in some way",
    ],
    functionalKey: "phq_functional",
    functionalLabel: FUNCTIONAL,
    onsetKey: null,
  },
};

export const itemKey = (screener: Screener, index: number): string => `${screener.prefix}_${index + 1}`;

export function answeredCount(screener: Screener, responses: Record<string, string>): number {
  return screener.items.filter((_, index) => /^[0-3]$/.test(responses[itemKey(screener, index)] ?? "")).length;
}

export interface ScreenerScore {
  score: number;
  severity: string;
  interpretation: string;
  /** The service status the score gives: 15 and above at risk, 10 and above needs follow-up, otherwise on track. */
  status: "at_risk" | "needs_follow_up" | "on_track";
  /** PHQ-9 question 9 (thoughts of self-harm) answered above "Not at all". */
  urgent: boolean;
}

export function scoreScreener(code: ScreenerCode, responses: Record<string, string>): ScreenerScore {
  const screener = SCREENERS[code];
  const score = screener.items.reduce((total, _, index) => total + (Number.parseInt(responses[itemKey(screener, index)] ?? "0", 10) || 0), 0);
  const status = score >= 15 ? "at_risk" : score >= 10 ? "needs_follow_up" : "on_track";
  if (code === "gad_7") {
    const severity = score >= 15 ? "Moderate to severe anxiety" : score >= 10 ? "Moderate anxiety" : score >= 5 ? "Mild anxiety" : "Minimal anxiety";
    const interpretation =
      score >= 15
        ? "Often warrants active treatment with medication, therapy, or both."
        : score >= 10
          ? "Treatment goals should target the specific symptoms indicated."
          : score >= 5
            ? "Clinical judgement about treatment needs based on client knowledge, duration and severity."
            : "Treatment for anxiety may not be clinically indicated.";
    return { score, severity, interpretation, status, urgent: false };
  }
  const severity =
    score >= 20 ? "Severe depression" : score >= 15 ? "Moderately severe depression" : score >= 10 ? "Moderate depression" : score >= 5 ? "Mild depression" : "Minimal depression";
  const urgent = (Number.parseInt(responses["phq_9"] ?? "0", 10) || 0) >= 1;
  const interpretation =
    (score >= 15
      ? "Active treatment with pharmacotherapy and/or psychotherapy is recommended."
      : score >= 10
        ? "Treatment plan should be considered (counselling, follow-up, possibly pharmacotherapy)."
        : score >= 5
          ? "Watchful waiting; repeat PHQ-9 at follow-up."
          : "Monitor; may not require treatment.") + (urgent ? " ⚠ Item 9 endorsed — assess suicide risk immediately." : "");
  return { score, severity, interpretation, status, urgent };
}
