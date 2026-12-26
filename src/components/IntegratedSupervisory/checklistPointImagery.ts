import type { ChecklistLocationAuditInput } from "@/lib/isc/checklistLocationAudit";

export interface ChecklistImageryPoint {
  lat: number;
  lng: number;
  accuracy?: number | null | undefined;
  actualState?: string | null | undefined;
  actualLga?: string | null | undefined;
  actualWard?: string | null | undefined;
}

export interface CapturedImageryPoint extends ChecklistImageryPoint {
  community?: string | undefined;
  auditInput?: ChecklistLocationAuditInput | undefined;
}

/** Build only the opened popup; never create controls for all source records. */
export function pointImageryPopup(html: string, sources: CapturedImageryPoint[], onOpen: (point: ChecklistImageryPoint) => void): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  if (!sources.length) return root;
  const action = document.createElement("div");
  action.className = "checklist-imagery-action";
  const heading = document.createElement("strong");
  heading.textContent = "Explore this location";
  const note = document.createElement("p");
  note.textContent = sources.length > 1 ? "Choose an original capture — not the overview centre." : "Satellite detail · Pegman street imagery where available";
  action.append(heading, note);
  let selected = 0, page = 0;
  const coordinates = document.createElement("p");
  coordinates.className = "checklist-imagery-coordinates";
  const update = () => {
    const source = sources[selected];
    coordinates.textContent = `${source!.lat.toFixed(6)}, ${source!.lng.toFixed(6)}${source!.auditInput?.monitor ? ` · ${source!.auditInput.monitor}` : ""}${source!.auditInput?.supervisor ? ` · ${source!.auditInput.supervisor}` : ""}`;
  };
  if (sources.length > 1) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Captured GPS point");
    const nav = document.createElement("div");
    nav.className = "checklist-imagery-pages";
    const previous = document.createElement("button"), next = document.createElement("button"), range = document.createElement("span");
    previous.type = next.type = "button";
    previous.textContent = "Previous captures"; next.textContent = "Next captures";
    const render = () => {
      const start = page * 12, end = Math.min(start + 12, sources.length);
      select.replaceChildren();
      for (let i = start; i < end; i++) {
        const option = document.createElement("option");
        option.value = String(i);
        option.textContent = `${i + 1}. ${sources[i]!.community || sources[i]!.auditInput?.reportedCommunity || "Field capture"} · ${sources[i]!.lat.toFixed(6)}, ${sources[i]!.lng.toFixed(6)}`;
        select.append(option);
      }
      selected = start; update();
      range.textContent = `${start + 1}–${end} of ${sources.length}`;
      previous.disabled = page === 0; next.disabled = end === sources.length;
    };
    select.addEventListener("change", () => { selected = Number(select.value); update(); });
    previous.addEventListener("click", () => { page--; render(); });
    next.addEventListener("click", () => { page++; render(); });
    nav.append(previous, range, next); action.append(select, nav); render();
  }
  update();
  const button = document.createElement("button");
  button.type = "button"; button.className = "checklist-imagery-launch";
  button.innerHTML = '<span aria-hidden="true">✦</span> View satellite &amp; Pegman <span aria-hidden="true">↗</span>';
  button.addEventListener("click", () => {
    const source = sources[selected];
    onOpen({ ...source!, accuracy: source!.accuracy ?? source!.auditInput?.accuracy ?? null });
  });
  action.append(coordinates, button); root.append(action);
  return root;
}