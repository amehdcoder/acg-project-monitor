// The settlements of a community on the Geospatial Microplanning form: one card each, with its own details, terrain,
// people, disability and CDDs. The phone asks the same of each settlement (src/lib/api-schemas/mobile-microplan.ts).
import { memo, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle2, ChevronDown, MapPin, Navigation, Plus, Trash2, Users } from "lucide-react";
import type { FacilityWithCoords } from "@/lib/grid3NigeriaData";
import type { CddDetail } from "@/lib/microplanning/banking";
import {
  SETTLEMENT_AGE_FIELDS,
  SETTLEMENT_DISABILITY_FIELDS,
  SETTLEMENT_MAX,
  SETTLEMENT_TRACHOMA_AGE_FIELDS,
  blankSettlementUnit,
  settlementDisability,
  settlementDistance,
  settlementHasData,
  settlementPopulation,
  settlementUnitProblem,
  type SettlementCountField,
  type SettlementUnit,
  type MdaType,
} from "@/lib/microplanning/settlementEntry";
import MicroplanBankingFields from "./MicroplanBankingFields";
import { Field, SearchableFieldCombobox, nativeSelectClass } from "./microplanFormParts";

interface Props {
  /** The kind of MDA chosen for the entry: each card asks that kind's age groups only. */
  mdaType: MdaType | null;
  units: SettlementUnit[];
  onChange: (update: (units: SettlementUnit[]) => SettlementUnit[]) => void;
  /** The card that is open, by its key. */
  open: string | null;
  onOpen: (key: string | null) => void;
  /** The ward's known settlements, with where they are when known. */
  options: FacilityWithCoords[];
  flhfLat: number | null;
  flhfLng: number | null;
  banks: string[];
  onAddBank: (name: string) => string;
}

const AGE_LABELS: Record<(typeof SETTLEMENT_AGE_FIELDS)[number], string> = { estimated_children_0_4: "Children 0-4 yrs", estimated_children_5_14: "Children 5-14 yrs", estimated_adults_15_plus: "Adults 15+ yrs" };
const TRACHOMA_LABELS: Record<(typeof SETTLEMENT_TRACHOMA_AGE_FIELDS)[number], string> = { trachoma_0_5_months: "0 - 5 Months", trachoma_6m_6y: "6 Months - 6 Years", trachoma_7_14y: "7 - 14 Years", trachoma_15_plus: "15+ Years" };
const DISABILITY_LABELS: Record<(typeof SETTLEMENT_DISABILITY_FIELDS)[number], string> = {
  pwd_visual: "Visual / Seeing",
  pwd_hearing: "Hearing",
  pwd_physical: "Physical / Mobility",
  pwd_intellectual: "Intellectual / Cognitive",
  pwd_communication: "Communication / Speech",
  pwd_selfcare: "Self-care",
  pwd_albinism: "Albinism",
};
const TERRAIN: [string, string][] = [["flat", "🌾 Flat"], ["hilly", "⛰️ Hilly"], ["mountainous", "🏔️ Mountainous"], ["riverine", "🌊 Riverine"], ["swampy", "🏝️ Swampy"], ["desert", "🏜️ Desert"], ["forest", "🌲 Forest"]];
const ACCESS: [string, string][] = [["accessible", "✅ Accessible"], ["hard_to_reach", "⚠️ Hard to Reach"], ["inaccessible", "🚫 Inaccessible"], ["seasonal", "🌧️ Seasonal Access"]];
const SECURITY: [string, string][] = [["cleared", "🟢 Cleared"], ["partial", "🟡 Partial"], ["not_cleared", "🔴 Not Cleared"], ["unknown", "⚪ Unknown"]];

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <fieldset className="microplan-settlement-part">
    <legend>{title}</legend>
    <div className="microplan-settlement-grid">{children}</div>
  </fieldset>
);

const Card = memo(({ unit, at, of, isOpen, onOpen, onPatch, onRemove, options, flhfLat, flhfLng, banks, onAddBank, mdaType }: {
  mdaType: MdaType | null; unit: SettlementUnit; at: number; of: number; isOpen: boolean; onOpen: (key: string | null) => void;
  onPatch: (key: string, patch: Partial<SettlementUnit>) => void; onRemove: (key: string) => void;
  options: FacilityWithCoords[]; flhfLat: number | null; flhfLng: number | null; banks: string[]; onAddBank: (name: string) => string;
}) => {
  const patch = (change: Partial<SettlementUnit>) => onPatch(unit.key, change);
  const number = (field: SettlementCountField | "settlement_latitude" | "settlement_longitude" | "settlement_distance_to_flhf_km") => (event: React.ChangeEvent<HTMLInputElement>) =>
    patch({ [field]: event.target.value === "" ? null : Number(event.target.value) } as Partial<SettlementUnit>);
  const names = useMemo(() => options.map((option) => option.name), [options]);
  const problem = settlementUnitProblem(unit);
  const people = settlementPopulation(unit);
  const disabled = settlementDisability(unit);
  const ages = SETTLEMENT_AGE_FIELDS.reduce((total, field) => total + (unit[field] ?? 0), 0);
  const trachoma = SETTLEMENT_TRACHOMA_AGE_FIELDS.reduce((total, field) => total + (unit[field] ?? 0), 0);
  const types = SETTLEMENT_DISABILITY_FIELDS.reduce((total, field) => total + (unit[field] ?? 0), 0);
  const worked = mdaType === "trachoma" ? trachoma > 0 : ages > 0;
  const located = unit.settlement_latitude !== null && unit.settlement_longitude !== null;
  const auto = located && flhfLat !== null && flhfLng !== null;
  const distance = settlementDistance(unit, flhfLat, flhfLng);
  const setCdd = (index: number, change: Partial<CddDetail>) => patch({ cdd_details: unit.cdd_details.map((cdd, j) => (j === index ? { ...cdd, ...change } : cdd)) });
  const count = (label: string, field: SettlementCountField, placeholder?: string) => (
    <Field key={field} label={label}>
      <Input aria-label={`Settlement ${at + 1} ${label}`} value={unit[field] ?? ""} onChange={number(field)} type="number" min={0} step={1} inputMode="numeric" placeholder={placeholder} className="h-8 text-xs" />
    </Field>
  );
  const pick = (label: string, field: "terrain_type" | "accessibility" | "security_clearance", choices: [string, string][]) => (
    <Field label={label}>
      <select aria-label={`Settlement ${at + 1} ${label}`} className={nativeSelectClass} value={unit[field]} onChange={(event) => patch({ [field]: event.target.value } as Partial<SettlementUnit>)}>
        <option value="">Select</option>
        {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Field>
  );
  const capture = () => {
    if (!navigator.geolocation) { toast({ title: "GPS not available", variant: "destructive" }); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { patch({ settlement_latitude: pos.coords.latitude, settlement_longitude: pos.coords.longitude }); toast({ title: "📍 GPS captured", description: `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}` }); },
      (err) => toast({ title: "GPS Error", description: err.message, variant: "destructive" }),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <article id={`settlement-card-${unit.key}`} className="microplan-settlement-card" data-open={isOpen} data-complete={!problem}>
      <header className="microplan-settlement-head">
        <button type="button" className="microplan-settlement-toggle" aria-expanded={isOpen} aria-controls={`settlement-body-${unit.key}`} onClick={() => onOpen(isOpen ? null : unit.key)}>
          <span className="microplan-settlement-badge">{at + 1}</span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-sm font-semibold text-foreground">{unit.settlement_name.trim() || `Settlement ${at + 1}`}</span>
            <span className="block text-[11px] text-muted-foreground">
              Settlement {at + 1} of {of}
              {people !== null ? ` · ${people.toLocaleString()} people` : ""}
              {disabled ? ` · ${disabled.toLocaleString()} with disability` : ""}
              {unit.has_cdd && unit.cdd_details.length ? ` · ${unit.cdd_details.length} CDD${unit.cdd_details.length === 1 ? "" : "s"}` : ""}
            </span>
          </span>
          {problem
            ? <span className="microplan-settlement-state text-amber-700 dark:text-amber-400"><AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> To complete</span>
            : <span className="microplan-settlement-state text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Complete</span>}
          <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {of > 1 && (
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove settlement ${at + 1}`} className="h-11 w-11 shrink-0 text-destructive" onClick={() => onRemove(unit.key)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </header>

      {isOpen && (
        <div id={`settlement-body-${unit.key}`} className="microplan-settlement-body">
          {problem && <p className="microplan-settlement-need" role="status"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Still needed: {problem}</p>}

          <Part title="Settlement information">
            <SearchableFieldCombobox
              label="Settlement Name"
              required
              value={unit.settlement_name}
              options={names}
              onSelect={(name) => {
                const match = options.find((option) => option.name === name);
                patch({ settlement_name: name, ...(match?.latitude != null && match.longitude != null ? { settlement_latitude: match.latitude, settlement_longitude: match.longitude } : {}) });
              }}
              onAddCustom={(name) => patch({ settlement_name: name })}
              placeholder="Search or add settlement..."
            />
            <Field label="Mai Unguwa">
              <Input aria-label={`Settlement ${at + 1} Mai Unguwa`} value={unit.settlement_mai_unguwa} maxLength={150} onChange={(event) => patch({ settlement_mai_unguwa: event.target.value })} className="h-8 text-xs" />
            </Field>
            <Field label={`Distance to FLHF (KM)${auto ? " — auto-computed ✓" : ""}`}>
              <Input aria-label={`Settlement ${at + 1} distance to FLHF`} value={distance ?? ""} onChange={number("settlement_distance_to_flhf_km")} type="number" step="0.1" min={0} readOnly={auto} className={`h-8 text-xs ${auto ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300" : ""}`} />
              {auto && <p className="text-[10px] text-emerald-600">Haversine distance from GPS coordinates</p>}
            </Field>
            <div className="col-span-full grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
              <Field label="Latitude" required>
                <Input aria-label={`Settlement ${at + 1} latitude`} value={unit.settlement_latitude ?? ""} onChange={number("settlement_latitude")} type="number" step="any" className="h-8 text-xs" />
              </Field>
              <Field label="Longitude" required>
                <Input aria-label={`Settlement ${at + 1} longitude`} value={unit.settlement_longitude ?? ""} onChange={number("settlement_longitude")} type="number" step="any" className="h-8 text-xs" />
              </Field>
              <Button type="button" variant="outline" size="sm" onClick={capture} className="h-8 px-2 text-[11px]"><Navigation className="mr-1 h-3 w-3" /> Get GPS</Button>
            </div>
          </Part>

          <Part title="Terrain & accessibility">
            {pick("Type of Terrain", "terrain_type", TERRAIN)}
            {pick("Accessibility", "accessibility", ACCESS)}
            {pick("Security Clearance", "security_clearance", SECURITY)}
          </Part>

          <Part title="Estimated population">
            <Field label="Total Population">
              <Input aria-label={`Settlement ${at + 1} total population`} value={(worked ? people : unit.estimated_total_population) ?? ""} onChange={number("estimated_total_population")} type="number" min={0} step={1} placeholder="Auto-calculated or enter manually" readOnly={worked} className="h-8 text-xs bg-muted/30" />
              {worked && <p className="text-[10px] text-muted-foreground">Sum of age groups: {(people ?? 0).toLocaleString()}</p>}
            </Field>
            {mdaType === "standard" && SETTLEMENT_AGE_FIELDS.map((field) => count(AGE_LABELS[field], field))}
            {mdaType === "trachoma" && SETTLEMENT_TRACHOMA_AGE_FIELDS.map((field) => count(TRACHOMA_LABELS[field], field))}
            {count("Number of Households", "number_of_households")}
            {!mdaType && <p className="col-span-full rounded-md border border-dashed p-2 text-[11px] text-muted-foreground">Choose Trachoma MDA or Standard MDA under Campaign &amp; Year to enter the age groups.</p>}
            {mdaType === "trachoma" && <>
              {count("Male · 5–9 years", "trachoma_1_9_male")}
              {count("Female · 5–9 years", "trachoma_1_9_female")}
            </>}
          </Part>

          <Part title="Disability disaggregation (by type)">
            <Field label="Total Persons with Disability">
              <Input aria-label={`Settlement ${at + 1} total persons with disability`} value={(types > 0 ? types : unit.pwd_total) ?? ""} onChange={number("pwd_total")} type="number" min={0} step={1} placeholder="Auto-calculated or enter manually" readOnly={types > 0} className="h-8 text-xs bg-muted/30" />
              {types > 0 && <p className="text-[10px] text-muted-foreground">Sum of disability types: {types.toLocaleString()}</p>}
            </Field>
            {SETTLEMENT_DISABILITY_FIELDS.map((field) => count(DISABILITY_LABELS[field], field))}
          </Part>

          <Part title="CDD information">
            <div className="col-span-full flex min-h-[44px] items-center gap-3">
              <Switch className="shrink-0" id={`cdd-${unit.key}`} checked={unit.has_cdd} onCheckedChange={(on) => patch({ has_cdd: on, ...(on && !unit.cdd_details.length ? { cdd_details: [{ name: "", phone: "", account_name: "", account_number: "", bank: "" }] } : {}) })} />
              <Label htmlFor={`cdd-${unit.key}`} className="text-xs">Does this settlement have a CDD?</Label>
            </div>
            {unit.has_cdd && <div className="col-span-full space-y-3">
              {unit.cdd_details.map((cdd, index) => (
                <div key={index} className="rounded-lg border bg-muted/30 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-primary">CDD {index + 1}{cdd.name ? ` · ${cdd.name}` : ""}</p>
                    {unit.cdd_details.length > 1 && <Button type="button" variant="ghost" size="sm" aria-label={`Remove CDD ${index + 1} of settlement ${at + 1}`} className="h-9 px-2 text-destructive" onClick={() => patch({ cdd_details: unit.cdd_details.filter((_, j) => j !== index) })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div>
                  <div className="microplan-settlement-grid">
                    <Field label="CDD Name" required><Input aria-label={`Settlement ${at + 1} CDD ${index + 1} name`} value={cdd.name} maxLength={150} onChange={(event) => setCdd(index, { name: event.target.value })} className="h-8 text-xs" /></Field>
                    <Field label="Phone Number"><Input aria-label={`Settlement ${at + 1} CDD ${index + 1} phone number`} type="tel" inputMode="tel" maxLength={30} value={cdd.phone} onChange={(event) => setCdd(index, { phone: event.target.value })} className="h-8 text-xs" /></Field>
                    <MicroplanBankingFields kind="CDD" accountName={cdd.account_name} accountNumber={cdd.account_number} bank={cdd.bank} banks={banks} onChange={(field, value) => setCdd(index, { [field]: value } as Partial<CddDetail>)} onAddBank={onAddBank} />
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="h-9 text-xs" onClick={() => patch({ cdd_details: [...unit.cdd_details, { name: "", phone: "", account_name: "", account_number: "", bank: "" }] })}><Plus className="mr-1 h-3.5 w-3.5" /> Add CDD</Button>
              <div className="flex min-h-[44px] items-center gap-3">
                <Switch className="shrink-0" id={`cdd-from-${unit.key}`} checked={unit.cdd_from_community} onCheckedChange={(on) => patch({ cdd_from_community: on })} />
                <Label htmlFor={`cdd-from-${unit.key}`} className="text-xs">CDD(s) from Community/Settlement</Label>
              </div>
            </div>}
          </Part>
        </div>
      )}
    </article>
  );
});
Card.displayName = "MicroplanSettlementCard";

export default function MicroplanSettlementCards({ mdaType, units, onChange, open, onOpen, options, flhfLat, flhfLng, banks, onAddBank }: Props) {
  const patch = (key: string, change: Partial<SettlementUnit>) => onChange((list) => list.map((unit) => (unit.key === key ? { ...unit, ...change } : unit)));
  const remove = (key: string) => {
    const unit = units.find((item) => item.key === key);
    if (unit && settlementHasData(unit) && !window.confirm(`Remove ${unit.settlement_name.trim() || "this settlement"} and everything entered for it?`)) return;
    onChange((list) => (list.length > 1 ? list.filter((item) => item.key !== key) : list));
  };
  const add = () => {
    const fresh = blankSettlementUnit();
    onChange((list) => (list.length >= SETTLEMENT_MAX ? list : [...list, fresh]));
    onOpen(fresh.key);
  };
  return (
    <div className="microplan-settlement-list">
      {units.map((unit, at) => (
        <Card key={unit.key} mdaType={mdaType} unit={unit} at={at} of={units.length} isOpen={open === unit.key} onOpen={onOpen} onPatch={patch} onRemove={remove} options={options} flhfLat={flhfLat} flhfLng={flhfLng} banks={banks} onAddBank={onAddBank} />
      ))}
      {units.length < SETTLEMENT_MAX ? (
        <Button type="button" variant="outline" className="microplan-settlement-add" onClick={add}>
          <Plus className="mr-1 h-4 w-4" /> Add another settlement
        </Button>
      ) : (
        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground"><MapPin className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />{SETTLEMENT_MAX} settlements is the most one entry takes. Save this one and start another for the rest.</p>
      )}
    </div>
  );
}

/** The community's figures, summed from its settlements, shown under the question that asks for them. */
export function SettlementSummary({ count, totals }: { count: number; totals: { population: number; households: number; disability: number; cdds: number } }) {
  const items: [string, number][] = [["Settlements", count], ["People", totals.population], ["Households", totals.households], ["With disability", totals.disability], ["CDDs", totals.cdds]];
  return (
    <div className="grid gap-1.5">
      <dl className="microplan-settlement-summary" aria-label="Community totals from its settlements">
        {items.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value.toLocaleString()}</dd></div>
        ))}
      </dl>
      <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> The community's totals are worked out from its settlements, so nobody is counted twice.</p>
    </div>
  );
}
