export type QuestionType =
  | "text"
  | "number"
  | "select_one"
  | "select_multiple"
  | "date"
  | "time"
  | "datetime"
  | "geopoint"
  | "geotrace"
  | "geoshape"
  | "image"
  | "audio"
  | "video"
  | "file"
  | "barcode"
  | "calculate"
  | "note"
  | "range"
  | "rank"
  | "matrix"
  | "signature"
  | "acknowledge";

export interface QuestionOption {
  id: string;
  label: string;
  value: string;
  /**
   * Cascade / dependent-select tag.
   * Links this option to a specific value of a parent select_one question.
   * When set, this option is only shown when the parent question's response
   * equals this string.
   */
  parentValue?: string | undefined;
  /**
   * MDA follow-up option-level linking. The source option value(s) of the
   * linked Community Checklist question that THIS follow-up answer option maps
   * to. One follow-up option can be linked to one, several, or all source
   * options (e.g. follow-up "Ongoing" → Community Checklist "Ongoing").
   */
  linkedSourceValues?: string[] | undefined;
}

export interface Question {
  id: string;
  type: QuestionType;
  label: string;
  name?: string | undefined; // XLSForm name field for ${name} references
  hint?: string | undefined;
  required: boolean;
  options?: QuestionOption[] | undefined;
  validation?: {
    min?: number | undefined;
    max?: number | undefined;
    regex?: string | undefined;
    /** Optional human-readable message shown when min/max/regex fails. */
    message?: string | undefined;
    /** Min/max date for date/datetime — accepts ISO string or "today"/"now". */
    minDate?: string | undefined;
    maxDate?: string | undefined;
    /** Min/max length for text questions. */
    minLength?: number | undefined;
    maxLength?: number | undefined;
    /** Min/max selections for select_multiple. */
    minSelections?: number | undefined;
    maxSelections?: number | undefined;
    /** Min GPS accuracy (meters) accepted for geopoint capture. */
    minAccuracyMeters?: number | undefined;
  } | undefined;
  appearance?: string | undefined;
  relevant?: string | undefined;
  /**
   * MDA follow-up linking: the `name` of a question in the main Community
   * Checklist whose submitted response should prefill / link to this follow-up
   * question. When a community is chosen for follow-up, the linked checklist
   * response is carried into this field so it is accurately updated.
   */
  linkedSourceField?: string | undefined;
  /**
   * Optional source option value selected from `linkedSourceField`. This lets
   * MDA follow-up modules bind a follow-up question to a specific response
   * option from the main Community Checklist, not just the source question.
   */
  linkedSourceValue?: string | undefined;
  constraint?: string | undefined;
  constraintMessage?: string | undefined;
  defaultValue?: string | undefined;
  calculation?: string | undefined; // Calculate expression using ${name} references
  choiceFilter?: string | undefined; // Choice filter expression for cascading selects (raw ODK/XLSForm expression)
  /**
   * Structured cascade: the ID of the parent select_one question that
   * controls which options of THIS question are shown at runtime.
   * Works in tandem with QuestionOption.parentValue.
   * Takes precedence over the raw choiceFilter string when both are set.
   */
  cascadeParentId?: string | undefined;
  /**
   * Display format for date / datetime questions. Stored values remain ISO
   * (YYYY-MM-DD or YYYY-MM-DDTHH:mm) — this only controls the on-screen
   * representation and parsing inside the form filler.
   */
  dateFormat?:
    | "DD/MM/YYYY"
    | "MM/DD/YYYY"
    | "YYYY-MM-DD"
    | "DD-MM-YYYY"
    | "DD.MM.YYYY"
    | "DD MMM YYYY"
    | "MMM DD, YYYY"
    | "DD MMMM YYYY"
    | "MMMM DD, YYYY" | undefined;

  // ===========================================================
  // Frontier-class settings — all OPTIONAL and backwards-compatible.
  // The FormFiller falls back to current behavior when unset.
  // ===========================================================

  /** Text inputs */
  text?: {
    /** "single" (default) or "multiline" textarea */
    multiline?: boolean | undefined;
    rows?: number | undefined;
    /** Built-in input mask preset */
    mask?: "none" | "phone" | "email" | "url" | "nin" | "bvn" | "credit_card" | "custom" | undefined;
    /** Custom regex pattern (when mask = "custom"); also doubles as validation.regex */
    pattern?: string | undefined;
    placeholder?: string | undefined;
    autoCapitalize?: "off" | "sentences" | "words" | "characters" | undefined;
    spellcheck?: boolean | undefined;
    /** Right-to-left for Arabic/Hebrew respondents. */
    rtl?: boolean | undefined;
  } | undefined;

  /** Number inputs */
  number?: {
    /** "integer" disables decimals; "decimal" allows them. */
    kind?: "integer" | "decimal" | undefined;
    decimalPlaces?: number | undefined;
    /** Suffix shown next to the input (e.g. "kg", "°C", "₦"). */
    unit?: string | undefined;
    /** Display thousands separators in the input echo. */
    thousandsSeparator?: boolean | undefined;
    /** Step for numeric increment buttons. */
    step?: number | undefined;
    /** Show ±  stepper buttons next to the input. */
    showStepper?: boolean | undefined;
  } | undefined;

  /** Select / Rank inputs */
  choice?: {
    /** Show a search filter when option count is large. */
    searchable?: boolean | undefined;
    /** Randomize option order per respondent (research bias control). */
    randomize?: boolean | undefined;
    /** Add an "Other" option with free-text input. */
    allowOther?: boolean | undefined;
    otherLabel?: string | undefined;
    /** Min / max number of selectable options for select_multiple. */
    minSelections?: number | undefined;
    maxSelections?: number | undefined;
    /** Render as compact pills/chips instead of radio rows. */
    layout?: "list" | "grid" | "chips" | "dropdown" | undefined;
    /** Allow respondents to add a brand-new option on the fly. */
    allowAddNew?: boolean | undefined;
  } | undefined;

  /** Date / DateTime / Time inputs */
  dateSettings?: {
    /** Default value: "today", "now", "tomorrow", or ISO string. */
    defaultTo?: "today" | "now" | "yesterday" | "tomorrow" | string | undefined;
    /** Min / max date — accepts ISO string OR "today" / "now" */
    minDate?: string | undefined;
    maxDate?: string | undefined;
    /** Show estimated age beside the date when used for a DOB question. */
    showAgeFromDOB?: boolean | undefined;
    /** Calendar system for display (storage stays ISO Gregorian). */
    calendar?: "gregorian" | "hijri" | "ethiopian" | "buddhist" | undefined;
    /** Force a specific timezone interpretation, e.g. "Africa/Lagos". */
    timezone?: string | undefined;
    /** Restrict to weekdays only. */
    weekdaysOnly?: boolean | undefined;
  } | undefined;

  /** Geo (geopoint / geotrace / geoshape) inputs */
  geo?: {
    /** Required minimum accuracy in meters before save. */
    minAccuracyMeters?: number | undefined;
    /** Auto-retry capture if accuracy not met. */
    autoRetry?: boolean | undefined;
    maxRetries?: number | undefined;
    /** Capture altitude alongside lat/lng. */
    captureAltitude?: boolean | undefined;
    /** Capture device heading/bearing alongside position. */
    captureHeading?: boolean | undefined;
    /** Cache offline base map tiles for this question's area. */
    offlineTiles?: boolean | undefined;
    /** Map style hint for the picker. */
    mapStyle?: "streets" | "satellite" | "terrain" | "hybrid" | undefined;
  } | undefined;

  /** Media (image / audio / video / file) inputs */
  media?: {
    /** Max number of items (for multi-shot photo galleries). */
    maxCount?: number | undefined;
    /** Image: target longest-edge in pixels for compression. */
    maxResolutionPx?: number | undefined;
    /** Image: JPEG quality 0–1. */
    quality?: number | undefined;
    /** Audio/Video: max duration in seconds. */
    maxDurationSec?: number | undefined;
    /** Burn GPS / timestamp watermark into image. */
    watermark?: boolean | undefined;
    /** Strip EXIF on save (privacy). */
    stripExif?: boolean | undefined;
    /** Force camera rather than gallery upload. */
    cameraOnly?: boolean | undefined;
    /** Front camera (e.g. selfie attestation) instead of rear. */
    frontCamera?: boolean | undefined;
    /** Allowed MIME types for the file picker. */
    accept?: string | undefined;
  } | undefined;

  /** Signature inputs */
  signature?: {
    penColor?: string | undefined; // HSL/hex
    penWidth?: number | undefined; // px
    backgroundColor?: string | undefined;
    /** Require the signer's printed name alongside the drawing. */
    requirePrintedName?: boolean | undefined;
  } | undefined;

  /** Range / Slider inputs */
  range?: {
    step?: number | undefined;
    showTicks?: boolean | undefined;
    showValueBubble?: boolean | undefined;
    /** Labels at min, mid, and max — e.g. "Poor / Fair / Excellent". */
    minLabel?: string | undefined;
    midLabel?: string | undefined;
    maxLabel?: string | undefined;
  } | undefined;

  /** Matrix question */
  matrix?: {
    rows?: { id: string; label: string }[] | undefined;
    columns?: { id: string; label: string; value: string }[] | undefined;
    /** Single = radio per row, multiple = checkboxes per row. */
    cellInput?: "single" | "multiple" | "scale" | undefined;
    /** Likert preset shortcut. */
    scale?: "likert5" | "likert7" | "satisfaction" | "agreement" | "frequency" | undefined;
  } | undefined;

  /** Rank input */
  rank?: {
    /** Show numeric stars instead of drag handles. */
    style?: "drag" | "stars" | "numbered" | undefined;
    maxItems?: number | undefined;
  } | undefined;

  /** Calculate */
  calc?: {
    /** Round to N decimal places when the result is numeric. */
    decimalPlaces?: number | undefined;
    /** Display the computed value to the respondent (read-only). */
    visible?: boolean | undefined;
  } | undefined;

  /** Note */
  note?: {
    /** Render mode — plain, callout, warning, success. */
    style?: "plain" | "info" | "success" | "warning" | "danger" | undefined;
    /** Allow markdown rendering. */
    markdown?: boolean | undefined;
  } | undefined;

  /** Acknowledge */
  acknowledge?: {
    /** Text shown beside the checkbox; defaults to "I acknowledge". */
    statement?: string | undefined;
    /** Require user to scroll through hint before checkbox unlocks. */
    requireScroll?: boolean | undefined;
  } | undefined;
}

export interface FormGroup {
  id: string;
  name: string;
  label: string;
  questions: Question[];
  repeat?: boolean | undefined;
  repeatCount?: number | undefined;
  allowDynamicRepeat?: boolean | undefined;
  relevant?: string | undefined;
  constraint?: string | undefined;
  constraintMessage?: string | undefined;
  /**
   * MDA follow-up: condition (XLSForm `relevant`-style expression referencing
   * Community Checklist question `name`s) that governs which visited communities
   * appear in this follow-up module's community list table. Empty = show all.
   */
  communityFilter?: string | undefined;
}

export interface GeofenceArea {
  id: string;
  name: string;
  coordinates: [number, number][];
  enabled: boolean;
}

export interface FormData {
  id: string;
  name: string;
  description: string;
  groups: FormGroup[];
  geofence?: GeofenceArea | undefined;
  settings: {
    allowAnonymous: boolean;
    requireLocation: boolean;
    offlineEnabled: boolean;
    autoSave: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export const QUESTION_TYPES: { type: QuestionType; label: string; icon: string; category: string }[] = [
  // Text inputs
  { type: "text", label: "Text", icon: "Type", category: "Text" },
  { type: "number", label: "Number", icon: "Hash", category: "Text" },
  { type: "note", label: "Note", icon: "StickyNote", category: "Text" },
  
  // Selection
  { type: "select_one", label: "Select One", icon: "CircleDot", category: "Choice" },
  { type: "select_multiple", label: "Select Multiple", icon: "CheckSquare", category: "Choice" },
  { type: "rank", label: "Ranking", icon: "ArrowUpDown", category: "Choice" },
  
  // Date/Time
  { type: "date", label: "Date", icon: "Calendar", category: "Date & Time" },
  { type: "time", label: "Time", icon: "Clock", category: "Date & Time" },
  { type: "datetime", label: "Date & Time", icon: "CalendarClock", category: "Date & Time" },
  
  // Location
  { type: "geopoint", label: "GPS Point", icon: "MapPin", category: "Location" },
  { type: "geotrace", label: "GPS Trace", icon: "Route", category: "Location" },
  { type: "geoshape", label: "GPS Shape", icon: "Hexagon", category: "Location" },
  
  // Media
  { type: "image", label: "Photo", icon: "Camera", category: "Media" },
  { type: "audio", label: "Audio", icon: "Mic", category: "Media" },
  { type: "video", label: "Video", icon: "Video", category: "Media" },
  { type: "file", label: "File Upload", icon: "Paperclip", category: "Media" },
  
  // Advanced
  { type: "barcode", label: "Barcode/QR", icon: "QrCode", category: "Advanced" },
  { type: "calculate", label: "Calculate", icon: "Calculator", category: "Advanced" },
  { type: "range", label: "Range/Slider", icon: "Sliders", category: "Advanced" },
  { type: "signature", label: "Signature", icon: "PenTool", category: "Advanced" },
  { type: "acknowledge", label: "Acknowledge", icon: "ThumbsUp", category: "Advanced" },
  { type: "matrix", label: "Matrix", icon: "Table", category: "Advanced" },
];
