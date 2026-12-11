import { buildChecklistDataset } from "./checklistSchema";

/** Normalize large Kobo payloads away from the interaction/rendering thread. */
self.onmessage = (event: MessageEvent<any[]>) => {
  try {
    const dataset = buildChecklistDataset(event.data ?? []);
    self.postMessage({ dataset });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Unable to prepare checklist data" });
  }
};
