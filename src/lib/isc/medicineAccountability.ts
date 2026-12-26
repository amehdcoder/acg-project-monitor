/**
 * Medicine Accountability & Logistics Cascade analytics.
 *
 * Parses raw KoboToolbox submissions of the "MDA Medicine Logistics /
 * Accountability" XLSForm (3-tier: State→LGA, LGA→FLHF, FLHF→CDD) into
 * normalised transaction rows and computes the full indicator suite:
 * received vs distributed, wastage, tiered balances, stockout vulnerability,
 * cascade lead times, downstream push rate, batch/expiry traceability and
 * proof-of-delivery compliance.
 *
 * The parser is prefix-agnostic: Kobo nests fields under group paths
 * (e.g. `group_zp0ev88/group_ff5wt15/l1_qty_received`), so every lookup keys
 * off the leaf name and every repeat is discovered by leaf name too.
 */

/* ── medicine dictionary (from the XLSForm choice lists) ─────────────────── */

export const MEDICINE_LABELS: Record<string, string> = {
  ivermectin__ivm: "Ivermectin (IVM)",
  albendazole__alb: "Albendazole (ALB)",
  praziquantel: "Praziquantel",
  mebendazole: "Mebendazole",
  azithromycin_tablets: "Azithromycin Tablets",
  azithromycin_per_oral_suspension__pos: "Azithromycin POS",
  tetracycline_eye_ointment__teo: "Tetracycline Eye Ointment (TEO)",
};

export const MEDICINES = Object.keys(MEDICINE_LABELS);

export const medicineLabel = (code: string) =>
  MEDICINE_LABELS[code] ?? (code ? code.replace(/_+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : "Unspecified");

export const LEVEL_LABELS: Record<string, string> = {
  level_0: "Level 0 — Federal store → State → LGA dispatch",
  level_1: "Level 1 — State → LGA receipt",
  level_2: "Level 2 — LGA → Health Facility",
  level_3: "Level 3 — Facility → CDD",
  level_4: "Level 4 — Reverse logistics (return of medicines)",
};

/** Reverse-logistics legs captured by the Level 4 group of the XLSForm. */
export const RETURN_LEG_LABELS: Record<string, string> = {
  cdd_to_flhf: "CDD → Health Facility",
  flhf_to_lga: "Health Facility → LGA store",
  lga_to_state: "LGA → State medical store",
  state_to_federal: "State → Federal Medical Store",
};

export const returnLegLabel = (code: string) =>
  RETURN_LEG_LABELS[code] ??
  (code ? code.replace(/_+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : "Unspecified leg");

/** Condition of returned stock (usable stock re-enters the pipeline). */
export const RETURN_CONDITION_LABELS: Record<string, string> = {
  good: "Good / usable",
  usable: "Good / usable",
  damaged: "Damaged",
  expired: "Expired",
  short_dated: "Short-dated",
  opened: "Opened / broken seal",
};

export const returnConditionLabel = (code: string) =>
  RETURN_CONDITION_LABELS[String(code).toLowerCase()] ??
  (code ? code.replace(/_+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : "Unspecified");


/** The national supply origin for all Federal allocations. */
export const FEDERAL_SOURCE = "Federal Medical Store, Oshodi";


/* ── low-level helpers ───────────────────────────────────────────────────── */

const leaf = (k: string) => k.slice(k.lastIndexOf("/") + 1);

/** Deep-search a submission (or repeat item) for a leaf field name. */
function get(obj: any, name: string): any {
  if (!obj || typeof obj !== "object") return undefined;
  for (const [k, v] of Object.entries(obj)) {
    if (leaf(k) === name && v !== null && v !== "") return v;
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const hit = get(v, name);
      if (hit !== undefined) return hit;
    }
  }
  return undefined;
}

const str = (v: any) => (v === undefined || v === null ? "" : String(v).trim());
const num = (v: any) => {
  const n = Number(str(v).replace(/[, ]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** Collect every repeat array whose key leaf matches `name` (any depth). */
function repeats(obj: any, name: string): any[] {
  const out: any[] = [];
  const walk = (o: any) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (Array.isArray(v)) {
        if (leaf(k) === name) out.push(...v.filter((i) => i && typeof i === "object"));
        v.forEach((i) => walk(i));
      } else if (v && typeof v === "object") walk(v);
    }
  };
  walk(obj);
  return out;
}

const hasMedia = (v: any) => {
  const s = str(v);
  return !!s && s !== "0" && s.toLowerCase() !== "null";
};

/** First non-empty value across a list of candidate leaf names. */
function getAny(obj: any, names: string[]): any {
  for (const n of names) {
    const v = get(obj, n);
    if (v !== undefined && str(v) !== "") return v;
  }
  return undefined;
}

/**
 * Opportunistic phone-number harvest: XLSForm revisions name contact fields
 * inconsistently (CDD_Phone, Phone_Number_of_CDD, cdd_phone_no …), so any leaf
 * matching the role AND a phone-ish token is accepted.
 */
function scanPhone(objs: any[], role: RegExp): string {
  const seen = new Set<any>();
  const walk = (o: any): string => {
    if (!o || typeof o !== "object" || seen.has(o)) return "";
    seen.add(o);
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === "object") continue;
      const l = leaf(k);
      if (/(phone|msisdn|mobile|gsm|contact_?no|telephone)/i.test(l) && role.test(l)) {
        const s = str(v).replace(/[^\d+]/g, "");
        if (s.length >= 7) return s;
      }
    }
    for (const v of Object.values(o)) {
      if (Array.isArray(v)) { for (const i of v) { const h = walk(i); if (h) return h; } }
      else if (v && typeof v === "object") { const h = walk(v); if (h) return h; }
    }
    return "";
  };
  for (const o of objs) { const hit = walk(o); if (hit) return hit; }
  return "";
}

export const CDD_PHONE_RE = /(cdd|cdi|distributor)/i;
export const INCHARGE_PHONE_RE = /(charge|flhf|facility|hw|health_?worker)/i;


/** Any leaf whose name looks like a barcode / QR scan capture. */
const BARCODE_RE = /(barcode|bar_code|qr_?code|qr_?scan|scanned_?code|gtin|gs1|serial_?code)/i;

function scanCode(obj: any): string {
  if (!obj || typeof obj !== "object") return "";
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || typeof v === "object") continue;
    if (BARCODE_RE.test(leaf(k))) {
      const s = str(v);
      if (s && s.toLowerCase() !== "null") return s;
    }
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const hit = scanCode(v);
      if (hit) return hit;
    }
  }
  return "";
}

/** Barcode captured on the repeat item, falling back to the parent submission. */
const findCode = (...objs: any[]) => {
  for (const o of objs) { const c = scanCode(o); if (c) return c; }
  return "";
};

const hasLeafPrefix = (item: any, prefix: string) =>
  Object.keys(item ?? {}).some((k) => leaf(k).toLowerCase().startsWith(prefix));

/** Discover repeat arrays by shape (used for newly added groups with opaque ids). */
function repeatsWhere(obj: any, pred: (item: any) => boolean): any[] {
  const out: any[] = [];
  const walk = (o: any) => {
    if (!o || typeof o !== "object") return;
    for (const v of Object.values(o)) {
      if (Array.isArray(v)) {
        const items = v.filter((i) => i && typeof i === "object");
        if (items.length && items.some(pred)) out.push(...items.filter(pred));
        items.forEach(walk);
      } else if (v && typeof v === "object") walk(v);
    }
  };
  walk(obj);
  return out;
}


const dayDiff = (a?: string, b?: string) => {
  if (!a || !b) return null;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  return Math.round((tb - ta) / 86_400_000);
};

/* ── normalised transaction shapes ───────────────────────────────────────── */

export interface BaseTx {
  submissionId: string;
  uuid: string;
  date: string;
  state: string;
  lga: string;
  ward: string;
  level: "level_0" | "level_1" | "level_2" | "level_3" | "level_4";
  submittedBy: string;
  /** Barcode / QR code captured by the scanner question (empty when not scanned). */
  barcode: string;
}

/** Level 0 — State medical store dispatching a consignment down to an LGA. */
export interface DispatchTx extends BaseTx {
  level: "level_0";
  medicine: string;
  batch: string;
  expiry: string;
  qtyDispatched: number;
  qtyDamaged: number;
  destinationLga: string;
  sloName: string;
  receivingOfficer: string;
  waybill: string;
  hasWaybill: boolean;
  hasSignature: boolean;
}

export interface ReceiptTx extends BaseTx {
  level: "level_1";
  medicine: string;
  batch: string;
  expiry: string;
  qtyReceived: number;
  qtyDamaged: number;
  netUsable: number;
  edoName: string;
  sloName: string;
  hasWaybill: boolean;
  hasSignature: boolean;
}

export interface IssueTx extends BaseTx {
  level: "level_2";
  medicine: string;
  batch: string;
  /** Batch expiry date (ISO) when the facility issue record carries one. */
  expiry: string;
  facility: string;
  inCharge: string;
  /** Facility in-charge phone number when the form captured one. */
  inChargePhone: string;

  priorBalance: number;
  qtyIssued: number;
  remainingLga: number;
  hasSignature: boolean;
}

export interface CddTx extends BaseTx {
  level: "level_3";
  medicine: string;
  batch: string;
  expiry: string;
  facility: string;
  community: string;
  cddName: string;
  /** CDD phone number when the form captured one. */
  cddPhone: string;
  /** Facility in-charge name + phone (contact chain for follow-up). */
  inCharge: string;
  inChargePhone: string;
  qtyIssued: number;
  hasPhoto: boolean;

}

/**
 * Level 4 — reverse logistics: unused, damaged, expired or recalled stock
 * flowing back up the cascade (CDD → FLHF → LGA → State → Federal store).
 */
export interface ReturnTx extends BaseTx {
  level: "level_4";
  medicine: string;
  batch: string;
  expiry: string;
  /** Reverse leg (see RETURN_LEG_LABELS); inferred when the form omits it. */
  leg: string;
  returnedFrom: string;
  returnedTo: string;
  qtyReturned: number;
  qtyUsable: number;
  qtyDamaged: number;
  qtyExpired: number;
  condition: string;
  reason: string;
  returnedBy: string;
  receivedBy: string;
  facility: string;
  community: string;
  waybill: string;
  hasWaybill: boolean;
  hasSignature: boolean;
  hasPhoto: boolean;
}

export interface LogisticsDataset {
  dispatches: DispatchTx[];
  receipts: ReceiptTx[];
  issues: IssueTx[];
  cddIssues: CddTx[];
  returns: ReturnTx[];
  submissions: number;
}



/* ── parsing ─────────────────────────────────────────────────────────────── */

export function parseLogistics(raws: any[]): LogisticsDataset {
  const dispatches: DispatchTx[] = [];
  const receipts: ReceiptTx[] = [];
  const issues: IssueTx[] = [];
  const cddIssues: CddTx[] = [];
  const returns: ReturnTx[] = [];


  for (const raw of raws ?? []) {
    const submissionCode = scanCode(raw);
    const base = {
      submissionId: str(raw?._id) || "—",
      uuid: str(raw?._uuid),
      date: str(get(raw, "trans_date")) || str(raw?._submission_time).slice(0, 10),
      state: str(get(raw, "State")),
      lga: str(get(raw, "LGA")),
      ward: str(get(raw, "Ward")),
      submittedBy: str(get(raw, "username")) || str(raw?._submitted_by) || "—",
      barcode: submissionCode,
    };
    const roleRaw = str(get(raw, "Transaction_Level_User_Role")).toLowerCase();
    const hasWaybill = hasMedia(get(raw, "Proof_of_Delivery_Waybill_Photo"));
    const hasSignature =
      hasMedia(get(raw, "EDO_Acknowledgment_Signature")) ||
      hasMedia(get(raw, "Logistics_Officer_Acknowledgment_Signature")) ||
      hasMedia(get(raw, "LGA_Logistics_Officer_Signature"));

    // Level 0 — State medical store → LGA dispatch.
    // In the current XLSForm this is a FLAT group (`group_jf7mg53`, one medicine
    // per submission); older revisions used a repeat, so both shapes are parsed.
    const l0Items = [
      ...repeats(raw, "group_jf7mg53"),
      ...repeats(raw, "group_l0"),
      ...repeatsWhere(raw, (i) => hasLeafPrefix(i, "l0_")),
    ];
    const l0Sources: any[] = l0Items.length ? l0Items : [raw];
    const seenL0 = new Set<any>();
    for (const item of l0Sources) {
      if (seenL0.has(item)) continue;
      seenL0.add(item);
      const medicine = str(getAny(item, [
        "State_Medicineallocated", "Medicine_Dispatched", "Medicine_Dispatched_to_LGA",
        "Medicine_IssuedtoLGA", "Medicine_Allocated_to_LGA", "l0_medicine",
      ]));
      const qtyDispatched = num(getAny(item, [
        "Quantity_of_medicine_s_LGA_Tablets_Units",
        "l0_qty_dispatched", "l0_qty_issued", "l0_quantity_dispatched",
        "Quantity_Dispatched_to_LGA", "Quantity_Issued_to_LGA", "l0_qty",
      ]));
      if (!medicine && !qtyDispatched) continue;
      dispatches.push({
        ...base,
        level: "level_0",
        medicine: medicine || "unspecified",
        batch: str(getAny(item, ["Batch_Lot_Number_002", "Batch_Lot_Number_000", "l0_batch_lot_number"])) || "—",
        expiry: str(getAny(item, ["Expiry_Date", "l0_expiry_date", "Expiry_Date_000", "expiry_date"])),
        qtyDispatched,
        qtyDamaged: num(getAny(item, ["l0_qty_damaged", "l0_damaged"])),
        destinationLga: str(getAny(item, [
          "l0_destination_lga", "Destination_LGA", "Receiving_LGA", "LGA_Destination",
        ])) || base.lga,
        sloName: str(getAny(raw, [
          "Name_of_State_Logistic_Officer_SLO", "State_Logistics_Officer_SLO_Name",
          "SLO_Name", "State_Store_Officer_Name",
        ])) || "—",
        receivingOfficer: str(getAny(raw, [
          "LGA_Essential_Drug_Officer_EDO_Name", "LGA_Logistics_Officer_Name",
          "Logistics_Officer_Name", "Receiving_Officer_Name",
        ])) || "—",
        waybill: str(getAny(item, ["l0_waybill_number", "Waybill_Number", "waybill_no"])) || "—",
        hasWaybill: hasWaybill || hasMedia(getAny(item, ["l0_waybill_photo", "Waybill_Photo"])),
        hasSignature,
        barcode: str(getAny(item, ["Scan_Bar_QR_Code_on_Medicine_package"])) || findCode(item, raw),
      });
    }


    // Level 1 — receipt at LGA
    for (const item of repeats(raw, "group_ff5wt15")) {
      const medicine = str(get(item, "Medicine_Allocated"));
      if (!medicine && !get(item, "l1_qty_received")) continue;
      const qtyReceived = num(get(item, "l1_qty_received"));
      const qtyDamaged = num(get(item, "l1_qty_damaged"));
      receipts.push({
        ...base,
        level: "level_1",
        medicine: medicine || "unspecified",
        batch: str(get(item, "Batch_Lot_Number")) || "—",
        expiry: str(get(item, "l1_expiry_date")),
        qtyReceived,
        qtyDamaged,
        netUsable: Math.max(0, num(get(item, "l1_net_usable_qty")) || qtyReceived - qtyDamaged),
        edoName:
          str(get(raw, "LGA_Essential_Drug_Officer_EDO_Name")) ||
          str(get(raw, "LGA_Logistics_Officer_Name")) ||
          str(get(raw, "Logistics_Officer_Name")) || "—",
        sloName: str(get(raw, "State_Logistics_Officer_SLO_Name")) || "—",
        hasWaybill,
        hasSignature,
        barcode: findCode(item, raw),
      });
    }

    // Level 2 — LGA → health facility
    for (const item of repeats(raw, "group_nu6dr93")) {
      const medicine = str(get(item, "Medicine_IssuedtoFLHF"));
      if (!medicine && !get(item, "qiflhf")) continue;
      issues.push({
        ...base,
        level: "level_2",
        medicine: medicine || "unspecified",
        batch: str(get(item, "Batch_Lot_Number_001")) || "—",
        expiry: str(getAny(item, ["l2_expiry_date", "Expiry_Date_001", "Expiry_Date_Issued", "Expiry_Date"])),
        facility: str(get(raw, "Health_Facility_Name")) || "—",
        inCharge: str(get(raw, "Health_Facility_In_Charge_Name")) || "—",
        inChargePhone: scanPhone([item, raw], INCHARGE_PHONE_RE),

        priorBalance: num(get(item, "current_balanace")),
        qtyIssued: num(get(item, "qiflhf")),
        remainingLga: num(get(item, "l2_lga_rem_stock")),
        hasSignature: hasMedia(get(item, "FLHF_In_Charge_Confirmation_Signature")),
        barcode: findCode(item, raw),
      });
    }

    // Level 3 — facility → CDD (repeat of communities, each with medicine repeat)
    for (const community of repeats(raw, "group_xm3rz84")) {
      const facility = str(get(community, "Health_Facility_Name_001")) || str(get(raw, "Health_Facility_Name")) || "—";
      const communityName = str(get(community, "Target_Community_Settlement")) || "—";
      const cddName = str(get(community, "CDD_Name")) || "—";
      for (const item of repeats(community, "group_je4ry53")) {
        const medicine = str(get(item, "Medicine_IssuedtoCDD"));
        if (!medicine && !get(item, "Quantity_Issued_to_CDD")) continue;
        cddIssues.push({
          ...base,
          level: "level_3",
          medicine: medicine || "unspecified",
          batch: str(getAny(item, ["Batch_Lot_Number_003", "l3_batch_lot_number", "Batch_Lot_Number_CDD", "Batch_Lot_Number"])) || "—",
          expiry: str(getAny(item, ["l3_expiry_date", "Expiry_Date_002", "Expiry_Date_CDD", "Expiry_Date"])),
          facility,
          community: communityName,
          cddName,
          cddPhone: scanPhone([item, community], CDD_PHONE_RE) || scanPhone([community], /./),
          inCharge: str(getAny(community, ["Health_Facility_In_Charge_Name_001"]))
            || str(get(raw, "Health_Facility_In_Charge_Name")) || "—",
          inChargePhone: scanPhone([raw], INCHARGE_PHONE_RE),

          qtyIssued: num(get(item, "Quantity_Issued_to_CDD")),
          hasPhoto: hasMedia(get(item, "CDD_Receipt_Photo_Confirmation")),
          barcode: findCode(item, community, raw),
        });
      }
    }

    /* Level 4 — reverse logistics / return of medicines.
     * The Kobo group id is opaque and may change between form revisions, so
     * items are discovered by: explicit group names, `l4_` leaf prefix, or any
     * repeat item that carries a "return"-flavoured quantity. Flat (non-repeat)
     * Level 4 groups are handled by falling back to the submission itself. */
    const isReturnItem = (i: any) =>
      hasLeafPrefix(i, "l4_") ||
      Object.keys(i ?? {}).some((k) => /(return|reverse|retriev|recall)/i.test(leaf(k)));
    const l4Items = [
      ...repeats(raw, "group_l4"),
      ...repeats(raw, "group_return"),
      ...repeats(raw, "Return_of_Medicines"),
      ...repeats(raw, "medicine_return_repeat"),
      ...repeatsWhere(raw, isReturnItem),
    ];
    const l4Sources: any[] = l4Items.length ? l4Items : (isReturnItem(raw) ? [raw] : []);
    const seenL4 = new Set<any>();
    for (const item of l4Sources) {
      if (seenL4.has(item)) continue;
      seenL4.add(item);

      const medicine = str(getAny(item, [
        "l4_medicine", "Medicine_Returned", "Medicine_Return", "Medicine_Returned_by_CDD",
        "Medicine_Retrieved", "Returned_Medicine", "Medicine_Reversed",
      ]));
      const qtyUsable = num(getAny(item, [
        "l4_qty_usable", "Quantity_Returned_Usable", "Usable_Quantity_Returned",
        "Quantity_Good_Condition", "l4_qty_good",
      ]));
      const qtyDamaged = num(getAny(item, [
        "l4_qty_damaged", "Quantity_Returned_Damaged", "Damaged_Quantity_Returned", "l4_damaged",
      ]));
      const qtyExpired = num(getAny(item, [
        "l4_qty_expired", "Quantity_Returned_Expired", "Expired_Quantity_Returned", "l4_expired",
      ]));
      const qtyReturned = num(getAny(item, [
        "l4_qty_returned", "Quantity_Returned", "Quantity_of_medicine_s_Returned",
        "Total_Quantity_Returned", "Qty_Returned", "Quantity_Retrieved", "l4_qty",
      ])) || (qtyUsable + qtyDamaged + qtyExpired);
      if (!medicine && !qtyReturned) continue;

      const returnedFrom = str(getAny(item, [
        "l4_returned_from", "Returned_From", "Return_Source", "Returning_Level", "Source_Level",
      ]));
      const returnedTo = str(getAny(item, [
        "l4_returned_to", "Returned_To", "Return_Destination", "Receiving_Level", "Destination_Level",
      ]));
      const legRaw = str(getAny(item, [
        "l4_leg", "Return_Level", "Reverse_Logistics_Level", "Level_of_Return", "Return_Type",
      ]));
      const leg = legRaw ||
        (returnedFrom && returnedTo
          ? `${returnedFrom.toLowerCase().replace(/\s+/g, "_")}_to_${returnedTo.toLowerCase().replace(/\s+/g, "_")}`
          : "unspecified");

      returns.push({
        ...base,
        level: "level_4",
        medicine: medicine || "unspecified",
        batch: str(getAny(item, ["l4_batch_lot_number", "Batch_Lot_Number_003", "Batch_Lot_Number_Returned", "Batch_Lot_Number"])) || "—",
        expiry: str(getAny(item, ["l4_expiry_date", "Expiry_Date_Returned", "Expiry_Date_003", "Expiry_Date"])),
        leg,
        returnedFrom: returnedFrom || "—",
        returnedTo: returnedTo || "—",
        qtyReturned,
        qtyUsable,
        qtyDamaged,
        qtyExpired,
        condition: str(getAny(item, ["l4_condition", "Condition_of_Returned_Medicine", "Stock_Condition", "Condition"])),
        reason: str(getAny(item, [
          "l4_reason", "Reason_for_Return", "Reason_for_Returning_Medicine", "Return_Reason", "Reason",
        ])),
        returnedBy: str(getAny(item, [
          "l4_returned_by", "Name_of_Person_Returning", "Returning_Officer_Name", "Returned_By",
        ])) || str(getAny(raw, ["CDD_Name", "Health_Facility_In_Charge_Name"])) || "—",
        receivedBy: str(getAny(item, [
          "l4_received_by", "Name_of_Officer_Receiving_Return", "Receiving_Officer_Name", "Received_By",
        ])) || "—",
        facility: str(getAny(item, ["Health_Facility_Name_002", "Health_Facility_Name_001"])) ||
          str(get(raw, "Health_Facility_Name")) || "—",
        community: str(getAny(item, ["Target_Community_Settlement", "Community_Settlement", "l4_community"])) || "—",
        waybill: str(getAny(item, ["l4_waybill_number", "Return_Waybill_Number", "Waybill_Number"])) || "—",
        hasWaybill: hasMedia(getAny(item, ["l4_waybill_photo", "Return_Waybill_Photo", "Proof_of_Return_Waybill_Photo"])),
        hasSignature: hasMedia(getAny(item, [
          "l4_signature", "Return_Acknowledgment_Signature", "Receiving_Officer_Signature",
        ])) || hasSignature,
        hasPhoto: hasMedia(getAny(item, ["l4_photo", "Return_Photo_Confirmation", "Photo_of_Returned_Medicines"])),
        barcode: findCode(item, raw),
      });
    }

    if (!roleRaw) continue; // role is only used for context; parsing is data-driven
  }

  return { dispatches, receipts, issues, cddIssues, returns, submissions: (raws ?? []).length };

}


/* ── Federal allocations (Federal Medical Store, Oshodi → State) ─────────── */

export interface Allocation {
  id: string;
  state: string;
  lga: string;          // "" = allocation held at the State medical store
  medicine: string;
  quantity: number;
  dispatchDate: string; // Federal dispatch date → powers Federal → State lead time
  note?: string | undefined;
  /** Origin of the consignment; defaults to the Federal Medical Store, Oshodi. */
  source?: string | undefined;
  /** Federal waybill / consignment number for physical verification. */
  waybill?: string | undefined;
  /** Barcode / QR code printed on the consignment, when captured. */
  barcode?: string | undefined;
  batch?: string | undefined;
  expiry?: string | undefined;
}


/* ── indicator computation ───────────────────────────────────────────────── */

export interface Filters {
  state?: string | undefined;
  lga?: string | undefined;
  medicine?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  /** Advanced (custodian-level) filters — applied only to the levels that
   * actually carry the field, so cross-level reconciliation stays comparable. */
  ward?: string | undefined;
  facility?: string | undefined;
  /** FLHF health worker / facility in-charge. */
  worker?: string | undefined;
  cdd?: string | undefined;
}

const inRange = (d: string, f: Filters) =>
  (!f.from || d >= f.from) && (!f.to || d <= f.to);

const eq = (want: string | undefined, got: string | undefined) =>
  !want || (got ?? "").trim().toLowerCase() === want.trim().toLowerCase();

const matches = (t: { state: string; lga: string; ward?: string | undefined; medicine: string; date: string }, f: Filters) =>
  (!f.state || t.state === f.state) &&
  (!f.lga || t.lga === f.lga) &&
  eq(f.ward, t.ward) &&
  (!f.medicine || t.medicine === f.medicine) &&
  inRange(t.date, f);

export function applyFilters(ds: LogisticsDataset, f: Filters): LogisticsDataset {
  return {
    dispatches: ds.dispatches.filter((t) => matches(t, f)),

    receipts: ds.receipts.filter((t) => matches(t, f)),
    issues: ds.issues.filter((t) => matches(t, f) && eq(f.facility, t.facility) && eq(f.worker, t.inCharge)),
    cddIssues: ds.cddIssues.filter(
      (t) => matches(t, f) && eq(f.facility, t.facility) && eq(f.cdd, t.cddName)),
    returns: (ds.returns ?? []).filter((t) => matches(t, f)),

    submissions: ds.submissions,
  };
}

/** Distinct option lists for the advanced filter controls. */
export function filterOptions(ds: LogisticsDataset) {
  const uniq = (xs: string[]) =>
    Array.from(new Set(xs.map((x) => (x ?? "").trim()).filter((x) => x && x !== "—"))).sort((a, b) => a.localeCompare(b));
  return {
    wards: uniq([...ds.receipts, ...ds.issues, ...ds.cddIssues].map((t) => t.ward)),
    facilities: uniq([...ds.issues.map((t) => t.facility), ...ds.cddIssues.map((t) => t.facility)]),
    workers: uniq(ds.issues.map((t) => t.inCharge)),
    cdds: uniq(ds.cddIssues.map((t) => t.cddName)),
  };
}

export interface MedicineRollup {
  medicine: string;
  allocated: number;
  received: number;
  damaged: number;
  netUsable: number;
  issuedToFlhf: number;
  issuedToCdd: number;
  lgaBalance: number;
  flhfBalance: number;
  wastageRate: number;   // damaged / received
  /** Level 4 — units returned back up the cascade for this key. */
  returned: number;
  returnedUsable: number;
  returnRate: number;    // returned / issued downstream
  pushRate: number;      // issuedToFlhf / netUsable
  cddPushRate: number;   // issuedToCdd / issuedToFlhf
  allocationFulfilment: number; // received / allocated
}

export interface BatchRow {
  batch: string;
  medicine: string;
  state: string;
  lga: string;
  expiry: string;
  daysToExpiry: number | null;
  received: number;
  damaged: number;
  issued: number;
  balance: number;
  facilities: string[];
  status: "expired" | "critical" | "watch" | "ok" | "unknown";
}

export interface FacilityRow {
  facility: string;
  state: string;
  lga: string;
  ward: string;
  received: number;
  issuedToCdd: number;
  balance: number;
  coverageRatio: number; // balance / received
  lastActivity: string;
  status: "stockout" | "critical" | "low" | "healthy";
}

export interface LeadTimeRow {
  stage: "State → LGA" | "LGA → FLHF" | "FLHF → CDD";
  avgDays: number | null;
  medianDays: number | null;
  n: number;
  slowest: number | null;
}

export interface AccountabilitySummary {
  totals: {
    allocated: number; received: number; damaged: number; netUsable: number;
    issuedToFlhf: number; issuedToCdd: number; lgaBalance: number; flhfBalance: number;
    returned: number; returnedUsable: number; returnedUnusable: number;
  };
  wastageRate: number;
  pushRate: number;
  pushRateOnTime: number;      // receipts pushed downstream within target window
  targetWindowDays: number;
  stockoutIndex: { facilities: number; atRisk: number; stockout: number; pct: number };
  podCompliance: { l1: number; l2: number; l3: number; overall: number; l1n: number; l2n: number; l3n: number };
  expiry: { expired: number; within90: number; within180: number; unitsAtRisk: number };
  byMedicine: MedicineRollup[];
  byLga: (MedicineRollup & { state: string; lga: string })[];
  byState: (MedicineRollup & { state: string })[];
  batches: BatchRow[];
  facilities: FacilityRow[];
  leadTimes: LeadTimeRow[];
  timeline: { date: string; received: number; toFlhf: number; toCdd: number; returned: number }[];
  /** Level 4 — reverse logistics of NTD medicines across all cascade legs. */
  reverse: ReverseLogistics;
}

export interface ReverseLegRow {
  leg: string;
  label: string;
  transactions: number;
  returned: number;
  usable: number;
  damaged: number;
  expired: number;
  /** Share of the downstream issue volume for that leg that came back. */
  returnRate: number;
  /** Reverse consignments with a signed acknowledgement / waybill / photo. */
  documented: number;
  documentationRate: number;
}

export interface ReverseLogistics {
  transactions: number;
  returned: number;
  usable: number;
  damaged: number;
  expired: number;
  /** returned / issued downstream (CDD level) — the headline reverse-flow KPI. */
  returnRate: number;
  /** usable / returned — stock that can be redeployed instead of destroyed. */
  recoveryRate: number;
  /** (damaged + expired) / returned — reverse-logistics loss. */
  lossRate: number;
  documentationRate: number;
  legs: ReverseLegRow[];
  byMedicine: { medicine: string; returned: number; usable: number; damaged: number; expired: number }[];
  byLga: { state: string; lga: string; returned: number; usable: number; unusable: number; returnRate: number }[];
  topReasons: { reason: string; count: number; units: number }[];
  /** Facilities / LGAs that issued stock but recorded no return at all. */
  missingReturns: { state: string; lga: string; facility: string; issued: number; toCdd: number }[];
}

const pct = (n: number, d: number) => (d > 0 ? n / d : 0);

function avg(xs: number[]) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; }
function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1]! + s[m]!) / 2;
}

function rollup(
  key: string,
  receipts: ReceiptTx[], issues: IssueTx[], cdd: CddTx[], allocated: number,
  rets: ReturnTx[] = [],
): MedicineRollup {
  const received = receipts.reduce((a, r) => a + r.qtyReceived, 0);
  const damaged = receipts.reduce((a, r) => a + r.qtyDamaged, 0);
  const netUsable = receipts.reduce((a, r) => a + r.netUsable, 0);
  const issuedToFlhf = issues.reduce((a, r) => a + r.qtyIssued, 0);
  const issuedToCdd = cdd.reduce((a, r) => a + r.qtyIssued, 0);
  return {
    medicine: key,
    allocated,
    received,
    damaged,
    netUsable,
    issuedToFlhf,
    issuedToCdd,
    lgaBalance: netUsable - issuedToFlhf,
    flhfBalance: issuedToFlhf - issuedToCdd,
    wastageRate: pct(damaged, received),
    returned: rets.reduce((a, r) => a + r.qtyReturned, 0),
    returnedUsable: rets.reduce((a, r) => a + r.qtyUsable, 0),
    returnRate: pct(rets.reduce((a, r) => a + r.qtyReturned, 0), issuedToCdd || issuedToFlhf),
    pushRate: pct(issuedToFlhf, netUsable),
    cddPushRate: pct(issuedToCdd, issuedToFlhf),
    allocationFulfilment: pct(received, allocated),
  };
}

export interface ComputeOptions {
  targetWindowDays?: number | undefined;   // downstream push target (default 7)
  lowStockThreshold?: number | undefined;  // facility balance ratio flagged as low (default 0.15)
}

export function computeAccountability(
  ds: LogisticsDataset,
  allocations: Allocation[],
  opts: ComputeOptions = {},
): AccountabilitySummary {
  const targetWindowDays = opts.targetWindowDays ?? 7;
  const lowThreshold = opts.lowStockThreshold ?? 0.15;
  const { receipts, issues, cddIssues } = ds;
  const rets = ds.returns ?? [];

  const allocFor = (pred: (a: Allocation) => boolean) =>
    allocations.filter(pred).reduce((a, x) => a + (Number(x.quantity) || 0), 0);

  /* by medicine */
  const medKeys = Array.from(new Set([
    ...receipts.map((r) => r.medicine),
    ...issues.map((r) => r.medicine),
    ...cddIssues.map((r) => r.medicine),
    ...rets.map((r) => r.medicine),
    ...allocations.map((a) => a.medicine),
  ])).filter(Boolean);

  const byMedicine = medKeys.map((m) => rollup(
    m,
    receipts.filter((r) => r.medicine === m),
    issues.filter((r) => r.medicine === m),
    cddIssues.filter((r) => r.medicine === m),
    allocFor((a) => a.medicine === m),
    rets.filter((r) => r.medicine === m),
  )).sort((a, b) => b.received - a.received);

  /* by LGA / State */
  const lgaKeys = Array.from(new Set([
    ...receipts.map((r) => `${r.state}||${r.lga}`),
    ...issues.map((r) => `${r.state}||${r.lga}`),
    ...cddIssues.map((r) => `${r.state}||${r.lga}`),
    ...rets.map((r) => `${r.state}||${r.lga}`),
  ])).filter((k) => k !== "||");

  const byLga = lgaKeys.map((k) => {
    const [state, lga] = k.split("||") as [string, string];
    const r = rollup(
      lga!,
      receipts.filter((x) => x.state === state && x.lga === lga),
      issues.filter((x) => x.state === state && x.lga === lga),
      cddIssues.filter((x) => x.state === state && x.lga === lga),
      allocFor((a) => a.state === state && a.lga === lga),
      rets.filter((x) => x.state === state && x.lga === lga),
    );
    return { ...r, state, lga };
  }).sort((a, b) => b.received - a.received);

  const stateKeys = Array.from(new Set([...receipts, ...issues, ...cddIssues].map((r) => r.state))).filter(Boolean);
  const byState = stateKeys.map((state) => {
    const r = rollup(
      state,
      receipts.filter((x) => x.state === state),
      issues.filter((x) => x.state === state),
      cddIssues.filter((x) => x.state === state),
      allocFor((a) => a.state === state),
      rets.filter((x) => x.state === state),
    );
    return { ...r, state };
  }).sort((a, b) => b.received - a.received);

  /* batches */
  const today = new Date().toISOString().slice(0, 10);
  const batchMap = new Map<string, BatchRow>();
  for (const r of receipts) {
    const key = `${r.batch}||${r.medicine}||${r.state}||${r.lga}`;
    const row = batchMap.get(key) ?? {
      batch: r.batch, medicine: r.medicine, state: r.state, lga: r.lga,
      expiry: r.expiry, daysToExpiry: null, received: 0, damaged: 0, issued: 0,
      balance: 0, facilities: [], status: "unknown" as const,
    };
    row.received += r.qtyReceived;
    row.damaged += r.qtyDamaged;
    if (!row.expiry && r.expiry) row.expiry = r.expiry;
    batchMap.set(key, row);
  }
  for (const i of issues) {
    const key = `${i.batch}||${i.medicine}||${i.state}||${i.lga}`;
    const row = batchMap.get(key);
    if (!row) continue;
    row.issued += i.qtyIssued;
    if (i.facility && !row.facilities.includes(i.facility)) row.facilities.push(i.facility);
  }
  const batches = Array.from(batchMap.values()).map((b) => {
    const d = b.expiry ? dayDiff(today, b.expiry) : null;
    const status: BatchRow["status"] =
      d === null ? "unknown" : d < 0 ? "expired" : d <= 90 ? "critical" : d <= 180 ? "watch" : "ok";
    return { ...b, daysToExpiry: d, balance: b.received - b.damaged - b.issued, status };
  }).sort((a, b) => (a.daysToExpiry ?? 1e9) - (b.daysToExpiry ?? 1e9));

  /* facilities */
  const facMap = new Map<string, FacilityRow>();
  const touch = (facility: string, state: string, lga: string, ward: string, date: string) => {
    const key = `${facility}||${state}||${lga}`;
    const row = facMap.get(key) ?? {
      facility, state, lga, ward, received: 0, issuedToCdd: 0, balance: 0,
      coverageRatio: 0, lastActivity: date, status: "healthy" as const,
    };
    if (date > row.lastActivity) row.lastActivity = date;
    if (!row.ward && ward) row.ward = ward;
    facMap.set(key, row);
    return row;
  };
  for (const i of issues) touch(i.facility, i.state, i.lga, i.ward, i.date).received += i.qtyIssued;
  for (const c of cddIssues) touch(c.facility, c.state, c.lga, c.ward, c.date).issuedToCdd += c.qtyIssued;
  const facilities = Array.from(facMap.values()).map((f) => {
    const balance = f.received - f.issuedToCdd;
    const ratio = pct(balance, f.received);
    const status: FacilityRow["status"] =
      balance <= 0 ? "stockout" : ratio < lowThreshold ? "critical" : ratio < lowThreshold * 2 ? "low" : "healthy";
    return { ...f, balance, coverageRatio: ratio, status };
  }).sort((a, b) => a.coverageRatio - b.coverageRatio);

  /* lead times */
  // State → LGA: manual dispatch date (per state/LGA/medicine) → receipt date
  const l1Lead: number[] = [];
  for (const r of receipts) {
    const alloc = allocations.find(
      (a) => a.medicine === r.medicine && a.state === r.state && (a.lga === r.lga || !a.lga) && a.dispatchDate,
    );
    const d = alloc ? dayDiff(alloc.dispatchDate, r.date) : null;
    if (d !== null && d >= 0) l1Lead.push(d);
  }
  // LGA → FLHF: first receipt of a batch → first onward issue of that batch
  const firstReceipt = new Map<string, string>();
  for (const r of receipts) {
    const k = `${r.batch}||${r.medicine}||${r.lga}`;
    const cur = firstReceipt.get(k);
    if (!cur || r.date < cur) firstReceipt.set(k, r.date);
  }
  const firstIssue = new Map<string, string>();
  const l2Lead: number[] = [];
  for (const i of issues) {
    const k = `${i.batch}||${i.medicine}||${i.lga}`;
    const start = firstReceipt.get(k);
    const cur = firstIssue.get(`${i.facility}||${i.medicine}||${i.lga}`);
    if (!cur || i.date < cur) firstIssue.set(`${i.facility}||${i.medicine}||${i.lga}`, i.date);
    const d = start ? dayDiff(start, i.date) : null;
    if (d !== null && d >= 0) l2Lead.push(d);
  }
  // FLHF → CDD
  const l3Lead: number[] = [];
  for (const c of cddIssues) {
    const start = firstIssue.get(`${c.facility}||${c.medicine}||${c.lga}`);
    const d = start ? dayDiff(start, c.date) : null;
    if (d !== null && d >= 0) l3Lead.push(d);
  }
  const mkLead = (stage: LeadTimeRow["stage"], xs: number[]): LeadTimeRow => ({
    stage, avgDays: avg(xs), medianDays: median(xs)!, n: xs.length, slowest: xs.length ? Math.max(...xs) : null,
  });
  const leadTimes = [
    mkLead("State → LGA", l1Lead),
    mkLead("LGA → FLHF", l2Lead),
    mkLead("FLHF → CDD", l3Lead),
  ];

  /* on-time downstream push */
  let onTime = 0;
  let pushable = 0;
  for (const [k, start] of firstReceipt) {
    const [batch, medicine, lga] = k.split("||");
    pushable++;
    const hit = issues.find(
      (i) => i.batch === batch && i.medicine === medicine && i.lga === lga &&
        (dayDiff(start, i.date) ?? 1e9) <= targetWindowDays,
    );
    if (hit) onTime++;
  }

  /* proof of delivery */
  const l1Forms = Array.from(new Map(receipts.map((r) => [r.uuid || r.submissionId, r])).values());
  const l1ok = l1Forms.filter((r) => r.hasWaybill || r.hasSignature).length;
  const l2ok = issues.filter((i) => i.hasSignature).length;
  const l3ok = cddIssues.filter((c) => c.hasPhoto).length;
  const podN = l1Forms.length + issues.length + cddIssues.length;

  /* timeline */
  const tl = new Map<string, { date: string; received: number; toFlhf: number; toCdd: number; returned: number }>();
  const bump = (date: string, field: "received" | "toFlhf" | "toCdd" | "returned", qty: number) => {
    if (!date) return;
    const row = tl.get(date) ?? { date, received: 0, toFlhf: 0, toCdd: 0, returned: 0 };
    row[field] += qty;
    tl.set(date, row);
  };
  receipts.forEach((r) => bump(r.date, "received", r.qtyReceived));
  issues.forEach((i) => bump(i.date, "toFlhf", i.qtyIssued));
  cddIssues.forEach((c) => bump(c.date, "toCdd", c.qtyIssued));
  rets.forEach((r) => bump(r.date, "returned", r.qtyReturned));
  const timeline = Array.from(tl.values()).sort((a, b) => a.date.localeCompare(b.date));

  const totals = {
    allocated: allocations.reduce((a, x) => a + (Number(x.quantity) || 0), 0),
    received: byMedicine.reduce((a, m) => a + m.received, 0),
    damaged: byMedicine.reduce((a, m) => a + m.damaged, 0),
    netUsable: byMedicine.reduce((a, m) => a + m.netUsable, 0),
    issuedToFlhf: byMedicine.reduce((a, m) => a + m.issuedToFlhf, 0),
    issuedToCdd: byMedicine.reduce((a, m) => a + m.issuedToCdd, 0),
    lgaBalance: 0,
    flhfBalance: 0,
    returned: rets.reduce((a, r) => a + r.qtyReturned, 0),
    returnedUsable: rets.reduce((a, r) => a + r.qtyUsable, 0),
    returnedUnusable: rets.reduce((a, r) => a + r.qtyDamaged + r.qtyExpired, 0),
  };
  totals.lgaBalance = totals.netUsable - totals.issuedToFlhf;
  totals.flhfBalance = totals.issuedToFlhf - totals.issuedToCdd;

  const reverse = computeReverseLogistics(rets, issues, cddIssues);

  const atRisk = facilities.filter((f) => f.status !== "healthy").length;
  const stockout = facilities.filter((f) => f.status === "stockout").length;

  return {
    totals,
    wastageRate: pct(totals.damaged, totals.received),
    pushRate: pct(totals.issuedToFlhf, totals.netUsable),
    pushRateOnTime: pct(onTime, pushable),
    targetWindowDays,
    stockoutIndex: { facilities: facilities.length, atRisk, stockout, pct: pct(atRisk, facilities.length) },
    podCompliance: {
      l1: pct(l1ok, l1Forms.length), l2: pct(l2ok, issues.length), l3: pct(l3ok, cddIssues.length),
      overall: pct(l1ok + l2ok + l3ok, podN),
      l1n: l1Forms.length, l2n: issues.length, l3n: cddIssues.length,
    },
    expiry: {
      expired: batches.filter((b) => b.status === "expired").length,
      within90: batches.filter((b) => b.status === "critical").length,
      within180: batches.filter((b) => b.status === "watch").length,
      unitsAtRisk: batches.filter((b) => b.status === "expired" || b.status === "critical")
        .reduce((a, b) => a + Math.max(0, b.balance), 0),
    },
    byMedicine,
    byLga,
    byState,
    batches,
    facilities,
    leadTimes,
    timeline,
    reverse,
  };
}

/* ── Level 4 reverse logistics ───────────────────────────────────────────── */

function computeReverseLogistics(
  rets: ReturnTx[], issues: IssueTx[], cddIssues: CddTx[],
): ReverseLogistics {
  const sum = (xs: ReturnTx[], f: (r: ReturnTx) => number) => xs.reduce((a, r) => a + f(r), 0);
  const returned = sum(rets, (r) => r.qtyReturned);
  const usable = sum(rets, (r) => r.qtyUsable);
  const damaged = sum(rets, (r) => r.qtyDamaged);
  const expired = sum(rets, (r) => r.qtyExpired);
  const issuedToCdd = cddIssues.reduce((a, c) => a + c.qtyIssued, 0);
  const issuedToFlhf = issues.reduce((a, i) => a + i.qtyIssued, 0);
  const documentedOf = (xs: ReturnTx[]) =>
    xs.filter((r) => r.hasSignature || r.hasWaybill || r.hasPhoto).length;

  // Denominator per leg: the downstream volume that could physically come back.
  const legDenominator = (leg: string) =>
    /cdd/i.test(leg) ? issuedToCdd : /flhf|facility|health/i.test(leg) ? issuedToFlhf : issuedToCdd || issuedToFlhf;

  const legMap = new Map<string, ReturnTx[]>();
  for (const r of rets) {
    const k = r.leg || "unspecified";
    legMap.set(k, [...(legMap.get(k) ?? []), r]);
  }
  const legs: ReverseLegRow[] = Array.from(legMap.entries()).map(([leg, xs]) => {
    const t = sum(xs, (r) => r.qtyReturned);
    const doc = documentedOf(xs);
    return {
      leg,
      label: returnLegLabel(leg),
      transactions: xs.length,
      returned: t,
      usable: sum(xs, (r) => r.qtyUsable),
      damaged: sum(xs, (r) => r.qtyDamaged),
      expired: sum(xs, (r) => r.qtyExpired),
      returnRate: pct(t, legDenominator(leg)),
      documented: doc,
      documentationRate: pct(doc, xs.length),
    };
  }).sort((a, b) => b.returned - a.returned);

  const medMap = new Map<string, ReturnTx[]>();
  for (const r of rets) medMap.set(r.medicine, [...(medMap.get(r.medicine) ?? []), r]);
  const byMedicine = Array.from(medMap.entries()).map(([medicine, xs]) => ({
    medicine,
    returned: sum(xs, (r) => r.qtyReturned),
    usable: sum(xs, (r) => r.qtyUsable),
    damaged: sum(xs, (r) => r.qtyDamaged),
    expired: sum(xs, (r) => r.qtyExpired),
  })).sort((a, b) => b.returned - a.returned);

  const lgaMap = new Map<string, ReturnTx[]>();
  for (const r of rets) {
    const k = `${r.state}||${r.lga}`;
    lgaMap.set(k, [...(lgaMap.get(k) ?? []), r]);
  }
  const byLga = Array.from(lgaMap.entries()).map(([k, xs]) => {
    const [state, lga] = k.split("||") as [string, string];
    const t = sum(xs, (r) => r.qtyReturned);
    const out = cddIssues.filter((c) => c.state === state && c.lga === lga).reduce((a, c) => a + c.qtyIssued, 0);
    return {
      state, lga,
      returned: t,
      usable: sum(xs, (r) => r.qtyUsable),
      unusable: sum(xs, (r) => r.qtyDamaged + r.qtyExpired),
      returnRate: pct(t, out),
    };
  }).sort((a, b) => b.returned - a.returned);

  const reasonMap = new Map<string, { count: number; units: number }>();
  for (const r of rets) {
    const key = (r.reason || "Not stated").trim();
    const cur = reasonMap.get(key) ?? { count: 0, units: 0 };
    cur.count += 1;
    cur.units += r.qtyReturned;
    reasonMap.set(key, cur);
  }
  const topReasons = Array.from(reasonMap.entries())
    .map(([reason, v]) => ({ reason, ...v }))
    .sort((a, b) => b.units - a.units);

  const returnedFacilities = new Set(rets.map((r) => `${r.state}||${r.lga}||${r.facility}`));
  const facMap = new Map<string, { state: string; lga: string; facility: string; issued: number; toCdd: number }>();
  for (const i of issues) {
    const k = `${i.state}||${i.lga}||${i.facility}`;
    const row = facMap.get(k) ?? { state: i.state, lga: i.lga, facility: i.facility, issued: 0, toCdd: 0 };
    row.issued += i.qtyIssued;
    facMap.set(k, row);
  }
  for (const c of cddIssues) {
    const k = `${c.state}||${c.lga}||${c.facility}`;
    const row = facMap.get(k) ?? { state: c.state, lga: c.lga, facility: c.facility, issued: 0, toCdd: 0 };
    row.toCdd += c.qtyIssued;
    facMap.set(k, row);
  }
  const missingReturns = Array.from(facMap.entries())
    .filter(([k, r]) => r.issued > 0 && !returnedFacilities.has(k))
    .map(([, r]) => r)
    .sort((a, b) => b.issued - a.issued);

  return {
    transactions: rets.length,
    returned, usable, damaged, expired,
    returnRate: pct(returned, issuedToCdd || issuedToFlhf),
    recoveryRate: pct(usable, returned),
    lossRate: pct(damaged + expired, returned),
    documentationRate: pct(documentedOf(rets), rets.length),
    legs,
    byMedicine,
    byLga,
    topReasons,
    missingReturns,
  };
}

/* ── supply-chain integrity, expiry risk, buffer retention & equity ──────── */

export interface ShrinkageLeg {
  stage: string;
  basis: string;
  issued: number;      // quantity leaving the upstream tier (L1)
  received: number;    // quantity confirmed downstream (L2)
  variance: number;    // issued − received (positive = loss in transit)
  rate: number;        // variance / issued
  n: number;           // number of matched consignment lines
}

export interface EquityRow {
  state: string;
  lga: string;
  facilities: number;
  total: number;
  mean: number;
  sd: number;
  cv: number;          // coefficient of variation (sd / mean)
  min: number;
  max: number;
  gini: number;
  overServed: number;  // facilities receiving > 1.5 × LGA mean
  underServed: number; // facilities receiving < 0.5 × LGA mean
  band: "equitable" | "moderate" | "inequitable";
}

export interface SupplyIntegrity {
  shrinkage: {
    legs: ShrinkageLeg[];
    overall: { issued: number; received: number; variance: number; rate: number };
  };
  expiryRisk: {
    windowDays: number;
    stockAtRisk: number;
    totalStock: number;
    index: number;
    batchesAtRisk: BatchRow[];
  };
  buffer: {
    kickoff: string | null;
    retainedLga: number;
    retainedFlhf: number;
    retained: number;
    deployedCdd: number;
    ratio: number | null;   // retained : deployed
    retainedShare: number;  // retained / (retained + deployed)
    band: "under-deployed" | "balanced" | "over-deployed";
  };
  equity: {
    rows: EquityRow[];
    weightedCv: number;
    facilities: number;
    lgas: number;
  };
}

export interface IntegrityOptions {
  expiryWindowDays?: number | undefined; // default 60
  kickoffDate?: string | undefined;      // ISO date; buffer ratio measured on/before this date
}

function sd(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

function gini(xs: number[]) {
  const s = xs.filter((x) => x >= 0).sort((a, b) => a - b);
  const n = s.length;
  const total = s.reduce((a, b) => a + b, 0);
  if (n < 2 || total <= 0) return 0;
  let cum = 0;
  for (let i = 0; i < n; i++) cum += (2 * (i + 1) - n - 1) * s[i]!;
  return cum / (n * total);
}

export function computeSupplyIntegrity(
  ds: LogisticsDataset,
  allocations: Allocation[],
  summary: AccountabilitySummary,
  opts: IntegrityOptions = {},
): SupplyIntegrity {
  const windowDays = opts.expiryWindowDays ?? 60;
  const kickoff = opts.kickoffDate || null;
  const { receipts, issues, cddIssues } = ds;

  /* ── 1. Transit shrinkage ─────────────────────────────────────────────── */
  // Leg A: State dispatch (manual allocation) → confirmed LGA receipt.
  let aIssued = 0, aReceived = 0, aN = 0;
  for (const a of allocations) {
    const qty = Number(a.quantity) || 0;
    if (qty <= 0) continue;

    const rec = receipts.filter(
      (r) => r.medicine === a.medicine && r.state === a.state && (!a.lga || r.lga === a.lga),
    );
    if (!rec.length) continue;
    aIssued += qty;
    aReceived += rec.reduce((s, r) => s + r.qtyReceived, 0);
    aN++;
  }

  // Leg B: LGA book variance — expected closing balance vs the balance the
  // LGA store actually reports on its most recent issue line.
  const expected = new Map<string, number>();
  for (const r of receipts) {
    const k = `${r.state}||${r.lga}||${r.medicine}`;
    expected.set(k, (expected.get(k) ?? 0) + r.netUsable);
  }
  const reported = new Map<string, { date: string; value: number }>();
  for (const i of issues) {
    const k = `${i.state}||${i.lga}||${i.medicine}`;
    expected.set(k, (expected.get(k) ?? 0) - i.qtyIssued);
    const cur = reported.get(k);
    if (!cur || i.date >= cur.date) reported.set(k, { date: i.date, value: i.remainingLga });
  }
  let bIssued = 0, bReceived = 0, bN = 0;
  for (const [k, rep] of reported) {
    const exp = expected.get(k);
    if (exp === undefined || exp <= 0) continue;
    bIssued += exp;
    bReceived += Math.max(0, rep.value);
    bN++;
  }

  // Leg C: Facility onward accountability — quantity pushed to facilities that
  // have started CDD distribution vs quantity they confirm issuing onward.
  const activeFacilities = new Set(cddIssues.map((c) => `${c.facility}||${c.lga}`));
  const cIssued = issues
    .filter((i) => activeFacilities.has(`${i.facility}||${i.lga}`))
    .reduce((a, i) => a + i.qtyIssued, 0);
  const cReceived = cddIssues.reduce((a, c) => a + c.qtyIssued, 0);

  const mkLeg = (stage: string, basis: string, issued: number, received: number, n: number): ShrinkageLeg => ({
    stage, basis, issued, received,
    variance: issued - received,
    rate: issued > 0 ? (issued - received) / issued : 0,
    n,
  });

  const legs = [
    mkLeg("State → LGA", "Allocation dispatched vs quantity confirmed received at the LGA store", aIssued, aReceived, aN),
    mkLeg("LGA store ledger", "Expected closing balance (net usable − issued) vs balance reported by the LGA store", bIssued, bReceived, bN),
    mkLeg("FLHF → CDD", "Issued to actively distributing facilities vs quantity they confirm issuing to CDDs", cIssued, cReceived, activeFacilities.size),
  ].filter((l) => l.issued > 0);

  const ovIssued = legs.reduce((a, l) => a + l.issued, 0);
  const ovReceived = legs.reduce((a, l) => a + l.received, 0);

  /* ── 2. Expiry risk index ─────────────────────────────────────────────── */
  const holdings = summary.batches.filter((b) => b.balance > 0);
  const totalStock = holdings.reduce((a, b) => a + b.balance, 0);
  const batchesAtRisk = holdings.filter((b) => b.daysToExpiry !== null && b.daysToExpiry <= windowDays);
  const stockAtRisk = batchesAtRisk.reduce((a, b) => a + b.balance, 0);

  /* ── 3. Buffer retention ratio ────────────────────────────────────────── */
  const before = (d: string) => (!kickoff ? true : !!d && d <= kickoff);
  const netUsableK = receipts.filter((r) => before(r.date)).reduce((a, r) => a + r.netUsable, 0);
  const toFlhfK = issues.filter((i) => before(i.date)).reduce((a, i) => a + i.qtyIssued, 0);
  const toCddK = cddIssues.filter((c) => before(c.date)).reduce((a, c) => a + c.qtyIssued, 0);
  const retainedLga = Math.max(0, netUsableK - toFlhfK);
  const retainedFlhf = Math.max(0, toFlhfK - toCddK);
  const retained = retainedLga + retainedFlhf;
  const retainedShare = retained + toCddK > 0 ? retained / (retained + toCddK) : 0;
  const ratio = toCddK > 0 ? retained / toCddK : null;

  /* ── 4. Facility equity index (coefficient of variation) ──────────────── */
  const perFacility = new Map<string, number>();
  for (const i of issues) {
    const k = `${i.state}||${i.lga}||${i.facility}`;
    perFacility.set(k, (perFacility.get(k) ?? 0) + i.qtyIssued);
  }
  const byLgaFac = new Map<string, { state: string; lga: string; values: number[] }>();
  for (const [k, v] of perFacility) {
    const [state, lga] = k.split("||");
    const key = `${state}||${lga}`;
    const row = byLgaFac.get(key) ?? { state: state!, lga: lga!, values: [] as number[] };
    row.values.push(v);
    byLgaFac.set(key, row);
  }
  const rows: EquityRow[] = Array.from(byLgaFac.values())
    .filter((r) => r.values.length >= 2)
    .map((r) => {
      const total = r.values.reduce((a, b) => a + b, 0);
      const mean = total / r.values.length;
      const s = sd(r.values);
      const cv = mean > 0 ? s / mean : 0;
      return {
        state: r.state,
        lga: r.lga,
        facilities: r.values.length,
        total,
        mean,
        sd: s,
        cv,
        min: Math.min(...r.values),
        max: Math.max(...r.values),
        gini: gini(r.values),
        overServed: r.values.filter((v) => v > mean * 1.5).length,
        underServed: r.values.filter((v) => v < mean * 0.5).length,
        band: cv <= 0.25 ? "equitable" : cv <= 0.5 ? "moderate" : "inequitable",
      } as EquityRow;
    })
    .sort((a, b) => b.cv - a.cv);

  const wTotal = rows.reduce((a, r) => a + r.total, 0);
  const weightedCv = wTotal > 0 ? rows.reduce((a, r) => a + r.cv * r.total, 0) / wTotal : 0;

  return {
    shrinkage: {
      legs,
      overall: {
        issued: ovIssued, received: ovReceived,
        variance: ovIssued - ovReceived,
        rate: ovIssued > 0 ? (ovIssued - ovReceived) / ovIssued : 0,
      },
    },
    expiryRisk: {
      windowDays, stockAtRisk, totalStock,
      index: totalStock > 0 ? stockAtRisk / totalStock : 0,
      batchesAtRisk,
    },
    buffer: {
      kickoff, retainedLga, retainedFlhf, retained, deployedCdd: toCddK, ratio, retainedShare,
      band: retainedShare > 0.6 ? "under-deployed" : retainedShare < 0.2 ? "over-deployed" : "balanced",
    },
    equity: {
      rows, weightedCv,
      facilities: perFacility.size,
      lgas: rows.length,
    },
  };
}

/* ── manual allocation persistence ───────────────────────────────────────── */


const ALLOC_KEY = "amehnities.isc.medicineAllocations";

export function loadAllocations(scope = "default"): Allocation[] {
  try {
    const raw = localStorage.getItem(`${ALLOC_KEY}:${scope}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function saveAllocations(rows: Allocation[], scope = "default") {
  try { localStorage.setItem(`${ALLOC_KEY}:${scope}`, JSON.stringify(rows)); } catch { /* quota */ }
}
