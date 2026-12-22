import { useState } from "react";
import { analyseTrachoma } from "@/lib/isc/trachomaAnalysis";
import TrachomaTransmissionModel from "@/components/IntegratedSupervisory/TrachomaTransmissionModel";
const hh = (lga: string, k: number, obs: boolean) => ({
  MDA_Campaign_Type: "trachoma", State: "Yobe", LGA: lga, swallow: k % 9 ? "Swallowed" : "Did not swallow", Were_you_OFFERED_the_medicine_s: "Offered",
  fc_n: obs ? 2 : 0, fc_clean_face: obs ? (k % 3 ? 2 : 1) : 0, fc_face_known: obs ? 2 : 0, fc_flies_yes: obs ? (k % 5 ? 0 : 1) : 0, fc_flies_no: obs ? (k % 5 ? 2 : 1) : 0,
});
const rows = ["Machina", "Yusufari", "Bursari", "Bade", "Gujba", "Yunusari"].flatMap((l) => Array.from({ length: 40 }, (_, k) => hh(l, k, l === "Machina")));
const s = (lga: string, y: number, tf: number, type = "impact", r: number | null = null) => ({ state: "Yobe", lga, survey_year: y, survey_type: type, tf_prevalence: tf, tt_prevalence: null, mda_rounds_since: r });
const lgas = analyseTrachoma(rows, [
  s("Machina", 2017, 28.96), s("Machina", 2022, 7.21), s("Machina", 2025, 13.89), s("Yusufari", 2017, 26.12), s("Yusufari", 2022, 10.55),
  s("Bursari", 2017, 17.87), s("Bursari", 2021, 5.19), s("Bursari", 2023, 9.48), s("Bursari", 2025, 3.12),
  s("Bade", 2017, 10.84), s("Bade", 2021, 4.1), s("Bade", 2023, 3.41, "surveillance"), s("Gujba", 2017, 10.06), s("Gujba", 2020, 4, "impact", 2),
  s("Yunusari", 2017, 25.79), s("Yunusari", 2024, 8.56), s("Yunusari", 2026, 16.55),
] as any, (_f, v) => String(v ?? ""), 2026).lgas;
export default function TmsHarness() {
  const [k, setK] = useState(lgas.find((l) => l.lga === "Machina")!.key);
  return <div className="h-screen overflow-auto p-4"><TrachomaTransmissionModel lgas={lgas} selectedKey={k} onSelect={setK} submissions={12} latestSubmission={null} /></div>;
}
