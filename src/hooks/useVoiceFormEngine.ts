/**
 * Voice Form Engine — production-grade voice interaction system for form filling.
 *
 * State machine:
 *   IDLE → READING_QUESTION → LISTENING → PROCESSING → CONFIRMING → (CORRECTING) → IDLE/next
 *
 * Pillars: Navigation, Confirmation, Correction, Confidence, Adaptive Balance
 *
 * All mutually-recursive functions use refs to avoid stale closures.
 */

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { useVoiceConfidence, ConfidenceResult, ConfirmationPolicy, FieldRisk, classifyFieldRiskByLabel } from "./useVoiceConfidence";
import { useAudioCues } from "./useAudioCues";
import {
  parseSpokenNumber,
  parseSpokenTime,
  parseSpokenDate,
  parseYesNo,
  fuzzyMatchOption,
  extractMultipleOptions,
} from "@/lib/voiceParsing";
import { enableBargeIn, disableBargeIn } from "@/lib/speech/vadBargeIn";
import { setCloudSTTBias, clearCloudSTTBias } from "@/lib/speech/cloudSTT";
import { setTTSSpeaking } from "@/lib/speech/ttsState";

// ─── Types ──────────────────────────────────────────────────────────
export type VoiceFormState =
  | "idle"
  | "reading_question"
  | "listening"
  | "processing"
  | "confirming"
  | "correcting"
  | "reviewing"
  | "submitting";

export interface VoiceQuestion {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options?: { label: string; value: string }[] | undefined;
  hint?: string | undefined;
  groupId?: string | undefined;
  iterationIndex?: number | undefined;
  /** Hard min/max from form-builder validation. Used for instant range warnings. */
  min?: number | undefined;
  max?: number | undefined;
  /** Historical baseline computed from past submissions (mean & stddev). */
  baseline?: { mean: number; std: number; count: number } | undefined;
}

/** Outcome of a per-value validation check. */
export interface VoiceValueCheck {
  /** A blocking error — value cannot be saved as-is. */
  error?: string | undefined;
  /** A non-blocking warning — engine asks user to confirm before saving. */
  warning?: string | undefined;
  /** Suggested alternative value to offer ("Did you mean X?"). */
  suggestion?: string | number | undefined;
}

interface VoiceFormEngineOptions {
  enabled: boolean;
  questions: VoiceQuestion[];
  getResponse: (questionId: string) => any;
  setResponse: (questionId: string, value: any) => void;
  clearResponse: (questionId: string) => void;
  onSubmitRequest: () => void;
  onQuestionFocused?: ((questionId: string) => void) | undefined;
  language?: string | undefined;
  /** Triggered when a media/GPS action should be invoked. */
  onTriggerAction?: ((questionId: string, action: "capture_gps" | "take_photo" | "record_audio" | "record_video" | "scan_barcode" | "signature") => void) | undefined;
  /** Live interim transcript (gray text). Empty string when reset. */
  onInterimTranscript?: ((text: string) => void) | undefined;
  /** Final recognised text (black). */
  onFinalTranscript?: ((text: string) => void) | undefined;
  /** Called after the last question of a repeat-group iteration completes.
   *  Return true if a new iteration was added (engine will refresh questions). */
  onRepeatIterationComplete?: ((groupId: string, currentIterationIndex: number) => Promise<boolean> | boolean) | undefined;
  /** Pre-submit validation. Returns array of error messages (empty if valid). */
  onValidate?: (() => string[]) | undefined;
  /** Per-value validation/outlier check. Called BEFORE saving a numeric value.
   *  Return error to block, warning to require user confirmation, suggestion to offer alternative. */
  onPerValueValidate?: ((questionId: string, value: any, q: VoiceQuestion) => VoiceValueCheck | null) | undefined;
  /**
   * Optional drop-in replacement for the Web Speech API. When provided, the engine
   * records audio + transcribes via this function instead of `webkitSpeechRecognition`.
   * Used for the offline Whisper pipeline (works on flaky/no internet, supports
   * Hausa/Yoruba/Igbo/Nigerian English). Should reject with `Error("no_speech")`,
   * `Error("aborted")`, or `Error("not_allowed")` to match native semantics.
   */
  externalTranscriber?: (() => Promise<{ text: string; confidence: number }>) | undefined;
  /**
   * Per-form domain terms (ward / LGA / drug / proper-noun lexicon) merged
   * into the per-question hot-word grammar and forwarded to cloud STT as
   * `biased_keywords`. See `src/lib/speech/lexiconBoost.ts`.
   */
  lexicon?: string[] | undefined;
  /**
   * Fired after 2 consecutive low-confidence / no-speech attempts on the
   * same question. The form filler should focus the underlying input so
   * the user can type/tap an answer; the engine then advances to the next
   * question on its own.
   */
  onNeedsManualRepair?: ((questionId: string) => void) | undefined;
}

interface UndoEntry {
  questionId: string;
  previousValue: any;
}

// ─── Speech Helpers ─────────────────────────────────────────────────
const getSynth = () => (typeof window !== "undefined" ? window.speechSynthesis : null);

let cachedVoice: SpeechSynthesisVoice | null = null;
const getPreferredVoice = (lang = "en-US"): SpeechSynthesisVoice | null => {
  if (cachedVoice && cachedVoice.lang.startsWith(lang.split("-")[0]!)) return cachedVoice;
  const synth = getSynth();
  if (!synth) return null;
  const voices = synth.getVoices();
  const langPrefix = lang.split("-")[0];
  // Priority 1: offline (localService) high-quality voice in target language.
  // This is critical for field use without internet.
  const offlineHQ = voices.find(v =>
    v.localService && v.lang.startsWith(langPrefix!) &&
    /samantha|karen|fiona|victoria|daniel|moira|tessa|alex|premium|enhanced/i.test(v.name)
  );
  if (offlineHQ) { cachedVoice = offlineHQ; return cachedVoice; }
  // Priority 2: any offline voice in target language
  const offline = voices.find(v => v.localService && v.lang.startsWith(langPrefix!));
  if (offline) { cachedVoice = offline; return cachedVoice; }
  // Priority 3: online but preferred name
  const preferred = voices.find(v =>
    v.lang.startsWith(langPrefix!) && /samantha|karen|fiona|victoria|google.*female|zira|natural/i.test(v.name)
  );
  cachedVoice = preferred || voices.find(v => v.lang.startsWith(langPrefix!)) || voices[0] || null;
  return cachedVoice;
};

/**
 * Module-level handle to the currently-speaking utterance so that *any*
 * caller (notably the recogniser's first interim transcript) can interrupt
 * TTS instantly to deliver true conversational barge-in. Mirrors how Siri /
 * Alexa / Google Assistant duck their voice the moment the user starts
 * speaking, so the user never has to wait for the prompt to finish.
 */
let currentSpeechAbort: (() => void) | null = null;
let isCurrentlySpeaking = false;

export const isTTSSpeaking = () => isCurrentlySpeaking;
let lastTTSSpokeAt = 0;
// ─── Echo guard state ─────────────────────────────────────────────
// The text the TTS engine just spoke (or is currently speaking). The
// recogniser compares incoming transcripts against this to reject the
// device hearing its own prompt through the speakers ("echo" / "feedback").
let lastTTSText = "";
let lastTTSEndedAt = 0;
// ─── Hot-word biasing for current question ────────────────────────
// Option labels for the current select_one / select_multiple. Fed into
// SpeechGrammarList so the recogniser is biased toward matching them.
let currentHotWords: string[] = [];
export const setVoiceHotWords = (words: string[]) => {
  currentHotWords = (words || []).filter(Boolean).slice(0, 50);
};
export const clearVoiceHotWords = () => { currentHotWords = []; };

// Cheap Levenshtein for short strings (≤ 80 chars). Used by the echo guard
// to detect "the device just heard itself" even when STT garbles 1–2 chars.
const levenshtein = (a: string, b: string): number => {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const m = a.length, n = b.length;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
};

const normalizeForEcho = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/**
 * Returns true if `heard` is almost certainly the mic picking up the
 * currently/just-spoken TTS prompt. Compares whole string + checks if
 * `heard` is a fuzzy substring of the prompt (Levenshtein ≤ 2 per window).
 */
const isLikelyEcho = (heard: string): boolean => {
  if (!heard) return false;
  // Only guard while TTS is speaking or within 700 ms of it ending — after
  // that the user has had time to respond and we don't want to suppress
  // genuine answers that happen to overlap with prompt words.
  const since = Date.now() - lastTTSEndedAt;
  if (!isCurrentlySpeaking && since > 700) return false;
  const prompt = normalizeForEcho(lastTTSText);
  const said = normalizeForEcho(heard);
  if (!prompt || !said) return false;
  // Full-string fuzzy match
  if (levenshtein(said, prompt) < 3) return true;
  // Substring fuzzy match: scan windows of the prompt the same length as `said`
  if (said.length >= 4 && said.length <= prompt.length) {
    const len = said.length;
    for (let i = 0; i + len <= prompt.length; i++) {
      if (levenshtein(said, prompt.slice(i, i + len)) < 3) return true;
    }
  }
  return false;
};

export const interruptTTS = () => {

  try { currentSpeechAbort?.(); } catch { /* noop */ }
  try { getSynth()?.cancel(); } catch { /* noop */ }
  isCurrentlySpeaking = false;
  setTTSSpeaking(false);
  lastTTSEndedAt = Date.now();
  currentSpeechAbort = null;
};

/**
 * Speak with barge-in support: returns an object with the promise and a stop()
 * method. If the user starts speaking, the listener (recognition) can call
 * stop() to interrupt the speech.
 */
const speakAsync = (text: string, rate = 0.95, pitch = 1.0, lang = "en-US"): Promise<void> => {
  return new Promise((resolve) => {
    const synth = getSynth();
    if (!synth) { resolve(); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    u.pitch = pitch;
    u.volume = 1.0;
    u.lang = lang;
    const v = getPreferredVoice(lang);
    if (v) u.voice = v;
    // Chrome bug: long utterances get cut off after ~15s. Use a keep-alive timer.
    let keepAlive: ReturnType<typeof setInterval> | null = null;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (keepAlive) clearInterval(keepAlive);
      isCurrentlySpeaking = false;
      setTTSSpeaking(false);
      lastTTSEndedAt = Date.now();
      currentSpeechAbort = null;
      resolve();
    };
    currentSpeechAbort = () => {
      try { synth.cancel(); } catch { /* noop */ }
      finish();
    };
    // Record what we're about to speak so the STT echo guard can reject
    // the mic hearing this prompt back through the speakers.
    lastTTSText = text || "";
    isCurrentlySpeaking = true;
    setTTSSpeaking(true);
    u.onstart = () => {
      lastTTSSpokeAt = Date.now();
      keepAlive = setInterval(() => { synth.pause(); synth.resume(); }, 10000);
    };
    u.onend = () => finish();
    u.onerror = (e) => {
      if (e.error !== "interrupted" && e.error !== "canceled") console.warn("TTS error:", e.error);
      finish();
    };
    synth.speak(u);
  });
};


const stopSpeaking = () => { interruptTTS(); };

// ─── Command Parser ─────────────────────────────────────────────────
type CommandType =
  | "next" | "previous" | "repeat" | "skip" | "help" | "options"
  | "where_am_i" | "jump" | "review" | "submit" | "edit"
  | "change" | "clear" | "undo" | "redo" | "spell" | "confirm"
  | "cancel" | "fast_mode" | "careful_mode" | "none"
  | "add" | "remove" | "replace" | "change_day" | "change_month" | "change_year"
  | "start_over" | "correct_that";

interface ParsedCommand {
  type: CommandType;
  target?: string | undefined;
  value?: string | undefined;
}

function parseCommand(text: string): ParsedCommand {
  const lower = text.toLowerCase().trim();

  if (/^(next|continue|go ahead|move on|carry on|proceed|yes please|okay|ok)$/i.test(lower) ||
      lower === "yes" || lower === "go") return { type: "next" };
  if (/^(previous|back|go back|before)$/i.test(lower)) return { type: "previous" };
  if (/^(repeat|read again|say again|what was that|pardon)$/i.test(lower)) return { type: "repeat" };
  if (/^(skip|skip this|pass)$/i.test(lower)) return { type: "skip" };
  if (/^(help|instructions|what do i do|how)$/i.test(lower)) return { type: "help" };
  if (/^(what are my options|options|list options|show options|choices)$/i.test(lower)) return { type: "options" };
  if (/^(where am i|which question|current|position)$/i.test(lower)) return { type: "where_am_i" };
  if (/^(review|review my answers|review answers|summary)$/i.test(lower)) return { type: "review" };
  if (/^(submit|send|finish|done|complete)$/i.test(lower)) return { type: "submit" };
  if (/^(confirm|yes correct|that's right|correct|right)$/i.test(lower)) return { type: "confirm" };
  if (/^(cancel|stop|never mind|nevermind)$/i.test(lower)) return { type: "cancel" };
  if (/^(undo)$/i.test(lower)) return { type: "undo" };
  if (/^(redo)$/i.test(lower)) return { type: "redo" };
  if (/^(fast mode|speed up)$/i.test(lower)) return { type: "fast_mode" };
  if (/^(careful mode|slow down|safe mode)$/i.test(lower)) return { type: "careful_mode" };
  // Correction commands — natural ways to say "fix/redo my last answer"
  if (/^(correct that|correction|no wait|wait no|scratch that|no i meant|that's wrong|that is wrong|i meant|i made a mistake|mistake|no that's wrong|wrong)$/i.test(lower)) return { type: "correct_that" };
  if (/^(start over|restart|redo this question|clear)$/i.test(lower)) return { type: "start_over" };
  if (/^(spell|spelling|spell it|letter by letter)$/i.test(lower)) return { type: "spell" };

  const jumpMatch = lower.match(/(?:go to|jump to|question)\s+(\d+)/);
  if (jumpMatch) return { type: "jump", target: jumpMatch[1] };

  const editMatch = lower.match(/^(?:edit|change|fix|update|modify)\s+(.+)/);
  if (editMatch) return { type: "edit", target: editMatch[1] };

  const removeMatch = lower.match(/^(?:remove|deselect|uncheck)\s+(.+)/);
  if (removeMatch) return { type: "remove", target: removeMatch[1] };

  const addMatch = lower.match(/^(?:add|select|check)\s+(.+)/);
  if (addMatch) return { type: "add", target: addMatch[1] };

  const replaceMatch = lower.match(/^replace\s+(.+?)\s+with\s+(.+)/);
  if (replaceMatch) return { type: "replace", target: replaceMatch[1], value: replaceMatch[2] };

  if (/^change\s*day/i.test(lower)) return { type: "change_day" };
  if (/^change\s*month/i.test(lower)) return { type: "change_month" };
  if (/^change\s*year/i.test(lower)) return { type: "change_year" };

  if (/^(change|change my answer|change it)$/i.test(lower)) return { type: "change" };
  if (/^(clear|clear response|clear answer)$/i.test(lower)) return { type: "clear" };

  return { type: "none" };
}

// ─── Number / Time helpers (delegated to global parsers) ──────────
function extractNumber(text: string): string | null {
  return parseSpokenNumber(text);
}

function extractTime(text: string): string | null {
  return parseSpokenTime(text);
}

// ─── Letter/Phonetic Extraction ────────────────────────────────────
function extractSpelledLetters(text: string): string {
  // NATO phonetic + common English letter homophones so users can spell
  // a word naturally — e.g. "B as in boy", "ay bee see", "alpha bravo charlie"
  // — and clearly mark spaces with "space" / "blank" / "gap".
  const nato: Record<string, string> = {
    alpha: "a", bravo: "b", charlie: "c", delta: "d", echo: "e", foxtrot: "f",
    golf: "g", hotel: "h", india: "i", juliet: "j", juliett: "j", kilo: "k", lima: "l",
    mike: "m", november: "n", oscar: "o", papa: "p", quebec: "q", romeo: "r",
    sierra: "s", tango: "t", uniform: "u", victor: "v", whiskey: "w", whisky: "w",
    xray: "x", "x-ray": "x", yankee: "y", zulu: "z",
    // Common spoken letter sounds (homophones)
    ay: "a", ai: "a", aye: "a",
    bee: "b", be: "b",
    cee: "c", see: "c", sea: "c",
    dee: "d",
    ee: "e",
    ef: "f", eff: "f",
    gee: "g",
    aitch: "h", haitch: "h",
    eye: "i",
    jay: "j",
    kay: "k",
    el: "l", ell: "l",
    em: "m",
    en: "n",
    oh: "o", owe: "o",
    pee: "p", pea: "p",
    cue: "q", queue: "q",
    ar: "r", are: "r", arr: "r",
    es: "s", ess: "s",
    tee: "t", tea: "t",
    you: "u", yoo: "u",
    vee: "v",
    "double-u": "w", doubleu: "w",
    ex: "x",
    why: "y", wye: "y",
    zee: "z", zed: "z",
    // Spoken digits
    zero: "0", oh0: "0", one: "1", two: "2", three: "3", four: "4",
    five: "5", six: "6", seven: "7", eight: "8", nine: "9",
    // Whitespace + punctuation (spelling mode space markers)
    space: " ", blank: " ", gap: " ", whitespace: " ",
    spacebar: " ",
    dot: ".", period: ".", point: ".",
    dash: "-", hyphen: "-", minus: "-",
    underscore: "_", under: "_",
    at: "@", "at-sign": "@",
    comma: ",", slash: "/", backslash: "\\",
  };
  // Normalise: drop "as in <word>" hints (e.g. "B as in boy" → "B"),
  // expand multi-word space cues ("new word", "next word", "leave a space")
  // into a single literal space, and strip filler words so they don't get
  // silently turned into noise letters.
  const cleaned = text
    .toLowerCase()
    // Multi-word space cues — must run before single-word filler stripping
    .replace(/\b(new word|next word|new line|leave a space|add a space|insert space|insert a space|put a space|then space|space bar)\b/g, " space ")
    .replace(/\bas in\s+\w+/g, " ")
    .replace(/\bfor\s+\w+/g, " ") // "B for boy"
    .replace(/\b(and|then|next|uh|um|er|like|so)\b/g, " ");
  const words = cleaned.split(/[\s,]+/).filter(Boolean);
  const out = words.map(w => {
    if (nato[w]) return nato[w];
    if (w.length === 1 && /[a-z0-9]/.test(w)) return w;
    return "";
  }).join("");
  // Collapse repeated spaces into one — users sometimes say "space space"
  // which would otherwise produce "  " (two spaces) in the buffer.
  return out.replace(/ {2,}/g, " ");
}

// ─── Answer vs Command Disambiguation ──────────────────────────────
// Returns true if spoken text is likely meant as an answer, not a command
function isLikelyAnswer(text: string, q: VoiceQuestion): boolean {
  const lower = text.toLowerCase().trim();

  // For acknowledge questions, "yes/ok/okay/confirm" ARE valid answers
  if (q.type === "acknowledge") {
    if (["yes", "ok", "okay", "confirm", "agree", "acknowledge", "right", "correct"].includes(lower)) {
      return true;
    }
  }

  // For select_one/select_multiple, check if text matches an option label/value
  if ((q.type === "select_one" || q.type === "select_multiple") && q.options?.length) {
    const match = q.options.some(o =>
      o.label.toLowerCase() === lower ||
      o.value.toLowerCase() === lower ||
      lower.includes(o.label.toLowerCase()) ||
      o.label.toLowerCase().includes(lower)
    );
    if (match) return true;
  }

  return false;
}

// ══════════════════════════════════════════════════════════════════════
// Main Hook
// ══════════════════════════════════════════════════════════════════════
export const useVoiceFormEngine = (opts: VoiceFormEngineOptions) => {
  const { enabled, questions, getResponse, setResponse, clearResponse, onSubmitRequest, onQuestionFocused, language } = opts;

  const [state, setState] = useState<VoiceFormState>("idle");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [lastConfidence, setLastConfidence] = useState<ConfidenceResult | null>(null);
  const [lastPolicy, setLastPolicy] = useState<ConfirmationPolicy | null>(null);
  const [spellingBuffer, setSpellingBuffer] = useState("");
  const [isSpellingMode, setIsSpellingMode] = useState(false);
  const [pendingValue, setPendingValue] = useState<any>(null);

  const undoStackRef = useRef<UndoEntry[]>([]);
  const redoStackRef = useRef<UndoEntry[]>([]);
  const recognitionRef = useRef<any>(null);
  const abortRef = useRef(false);
  const isActiveRef = useRef(false);

  const confidence = useVoiceConfidence();
  const audioCues = useAudioCues();

  const currentQuestion = useMemo(() => questions[currentIndex] || null, [questions, currentIndex]);

  // ═══ Stable refs for all options & latest values ═══════════════
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const questionsRef = useRef(questions);
  questionsRef.current = questions;

  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;

  const pendingValueRef = useRef(pendingValue);
  pendingValueRef.current = pendingValue;

  const confidenceRef = useRef(confidence);
  confidenceRef.current = confidence;

  const audioCuesRef = useRef(audioCues);
  audioCuesRef.current = audioCues;

  // ─── On-device speech model pre-warming ────────────────────────
  // Chrome 138+ exposes static helpers to install an on-device speech-recognition
  // pack so the engine works offline with the same accuracy as the online API.
  // We attempt this once when the engine mounts; failures are silent (older
  // browsers / unsupported languages simply continue using the online path while
  // the network is available, and our offline-fallback prompt will guide the
  // user when there is no connection at all).
  useEffect(() => {
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    // English-only policy: always pre-warm en-US, never the raw app language
    // code (which would trigger "language-not-supported").
    const lang = "en-US";
    let cancelled = false;
    (async () => {
      try {
        if (typeof SR.availableOnDevice === "function") {
          const status = await SR.availableOnDevice(lang);
          // status: "available" | "downloadable" | "unavailable"
          if (!cancelled && status === "downloadable" && typeof SR.installOnDevice === "function") {
            // Fire-and-forget; the browser handles the download in the background.
            SR.installOnDevice(lang).catch(() => {});
          }
        }
      } catch { /* unsupported — safe to ignore */ }
    })();
    return () => { cancelled = true; };
  }, [language]);

  // ─── Pre-warm offline TTS voices ───────────────────────────────
  // Browsers populate getVoices() asynchronously. Calling it once on mount and
  // again on the `voiceschanged` event ensures `getPreferredVoice()` returns
  // the best offline voice immediately the first time it's needed — including
  // when the user goes offline mid-form.
  useEffect(() => {
    const synth = getSynth();
    if (!synth) return;
    synth.getVoices();
    const onChange = () => { synth.getVoices(); };
    synth.addEventListener?.("voiceschanged", onChange);
    return () => { synth.removeEventListener?.("voiceschanged", onChange); };
  }, []);

  // ─── Reactive Advance ─────────────────────────────────────────
  // Watch for changes to the current question's value. If it gets filled 
  // (via voice OR manual UI interaction), we advance to the next 
  // question immediately. This ensures the voice assistant stays in 
  // sync with the form state at all times.
  useEffect(() => {
    if (!opts.enabled || !isActiveRef.current || state === "idle" || state === "processing" || state === "reviewing") return;
    
    const q = questions[currentIndex];
    if (!q) return;
    
    const val = opts.getResponse(q.id);
    const isFilled = val !== undefined && val !== null && val !== "" && 
                   !(Array.isArray(val) && val.length === 0);
    
    // Auto-advance criteria:
    // 1. Current field is filled.
    // 2. Field type is "single-shot" (not select_multiple).
    // 3. We are currently in a "waiting" state (reading or listening).
    if (isFilled && q.type !== "select_multiple" && (state === "reading_question" || state === "listening")) {
      // Small delay to allow the user to hear a confirmation sound if any
      const timer = setTimeout(() => {
        if (!abortRef.current) goToIndexRef.current(currentIndex + 1);
      }, 500); 
      return () => clearTimeout(timer);
    }
  return undefined;
}, [currentIndex, state, questions, opts.enabled, opts.getResponse]);


  // ─── Recognition Control ───────────────────────────────────────
  // Tunable noise / confidence threshold. Anything below this is treated as
  // background noise and silently ignored — preventing accidental wake-ups.
  // Empirically: 0.45 rejects most TV/radio chatter, accepts clear speech.
  const MIN_CONFIDENCE = 0.45;
  // Minimum spoken word count to even consider as a real utterance.
  const MIN_WORD_LEN = 1;

  const startRecognition = useCallback((): Promise<{ text: string; confidence: number }> => {
    // ─── External transcriber (e.g. offline Whisper) takes precedence ────
    // When the form is configured for offline multilingual STT we bypass
    // webkitSpeechRecognition entirely. The transcriber handles its own
    // recording window; we just surface its result + (estimated) confidence.
    const ext = optsRef.current.externalTranscriber;
    if (ext) {
      return ext().then(
        (r) => {
          const text = (r.text || "").trim();
          if (!text) throw new Error("no_speech");
          optsRef.current.onFinalTranscript?.(text);
          return { text, confidence: r.confidence ?? 0.7 };
        },
        (err) => {
          // Normalise to the same error vocabulary as the Web Speech path.
          const msg = err?.message || String(err);
          if (/permission|not_allowed/i.test(msg)) throw new Error("not_allowed");
          if (/abort/i.test(msg)) throw new Error("aborted");
          if (/no_speech|empty/i.test(msg)) throw new Error("no_speech");
          throw err;
        },
      );
    }

    return new Promise((resolve, reject) => {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) { reject(new Error("not_supported")); return; }

      const rec = new SpeechRecognition();
      rec.continuous = false;
      // interimResults=true → live transcript while user speaks (gray text in UI)
      rec.interimResults = true;
      // ─── ENGLISH-ONLY POLICY ───────────────────────────────────────
      // The app's voice mode is hard-locked to English (en-US) for maximum
      // recognition accuracy. Passing any other locale (or a raw app-language
      // code like "ha"/"yo") to the Web Speech engine causes Chrome to throw
      // "language-not-supported" — that error has historically surfaced as
      // "This language is not supported on this device." We avoid it
      // entirely by always using en-US here.
      rec.lang = "en-US";
      rec.maxAlternatives = 5;

      // ─── HOT-WORD GRAMMAR / PHRASE BIASING ────────────────────────
      // For select_one / select_multiple questions we feed the option
      // labels to the recogniser as a JSGF grammar. Chrome/Edge use this
      // as a strong prior toward those words — measurably improves
      // accuracy on short option names (e.g. "negative" vs "negativ").
      try {
        const SGL: any = (window as any).SpeechGrammarList || (window as any).webkitSpeechGrammarList;
        if (SGL && currentHotWords.length) {
          const tokens = Array.from(new Set(
            currentHotWords
              .flatMap(w => w.toLowerCase().split(/[^a-z0-9]+/))
              .filter(t => t.length >= 2)
          )).slice(0, 64);
          if (tokens.length) {
            const jsgf = `#JSGF V1.0; grammar opts; public <opt> = ${tokens.join(" | ")} ;`;
            const list = new SGL();
            list.addFromString(jsgf, 1);
            (rec as any).grammars = list;
          }
        }
      } catch { /* grammars unsupported — safe to ignore */ }

      
      // ─── CONVERSATIONAL BARGE-IN ──────────────────────────────────
      // Connect native speech-start event to TTS cancellation. This 
      // ensures the app "ducks" its voice the absolute millisecond 
      // the user starts making sound, even before the first word is 
      // recognized. This is the industry standard for voice assistants.
      rec.onspeechstart = () => {
        // Barge-in protection: ignore sounds for the first 400ms of an 
        // utterance to avoid the mic hearing the start of the speaker's 
        // own sound (echo) and cutting itself off immediately.
        const elapsed = Date.now() - lastTTSSpokeAt;
        if (isCurrentlySpeaking && elapsed > 400) {
          interruptTTS();
        }
      };


      // ─── ON-DEVICE / OFFLINE RECOGNITION (Chrome 138+) ─────────────

      // Only request on-device mode when the engine reports the en-US pack
      // is actually available. Forcing processLocally=true without an
      // installed pack is the #1 cause of "language-not-supported" errors.
      try {
        const SR: any = SpeechRecognition;
        const checkOnDevice = typeof SR.availableOnDevice === "function";
        if (checkOnDevice) {
          // Fire-and-forget availability probe; if available, set processLocally.
          // Otherwise leave the recogniser in cloud mode (works in all browsers
          // with internet) so we never block on missing language packs.
          SR.availableOnDevice("en-US")
            .then((status: string) => {
              if (status === "available") {
                try { (rec as any).processLocally = true; } catch { /* noop */ }
              } else if (status === "downloadable" && typeof SR.installOnDevice === "function") {
                // Kick off background install for next time, but do NOT force
                // processLocally on this session — it would fail.
                SR.installOnDevice("en-US").catch(() => {});
              }
            })
            .catch(() => { /* probe unsupported — stay in cloud mode */ });
        }
      } catch { /* property not supported in this engine — safe to ignore */ }

      // Timeout fallback — if no result in 12s, treat as no_speech
      const timeout = setTimeout(() => {
        try { rec.abort(); } catch {
          /* noop */
        }
        reject(new Error("no_speech"));
      }, 12000);

      let lastInterim = "";

      rec.onresult = (event: any) => {
        let interim = "";
        let final = "";
        let bestConf = 0;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          // Best-of-N alternative selection — boosts accuracy
          let best = res[0];
          for (let a = 1; a < res.length; a++) {
            if ((res[a].confidence ?? 0) > (best.confidence ?? 0)) best = res[a];
          }
          if (res.isFinal) {
            final += best.transcript;
            bestConf = Math.max(bestConf, best.confidence ?? 0);
          } else {
            interim += best.transcript;
          }
        }
        if (interim && interim !== lastInterim) {
          lastInterim = interim;
          // ─── BARGE-IN ──────────────────────────────────────────
          // The moment the user starts speaking, duck the TTS prompt so
          // the conversation feels like a natural back-and-forth between
          // two humans rather than a strict turn-based reader.
          if (isCurrentlySpeaking) interruptTTS();
          optsRef.current.onInterimTranscript?.(interim);
        }
        if (final) {
          clearTimeout(timeout);
          optsRef.current.onInterimTranscript?.("");
          const cleaned = final.trim();
          // ─── Echo guard: drop transcripts that are the device hearing
          // its own TTS prompt back through the speakers. Active only
          // during TTS + 700 ms after; uses fuzzy (Levenshtein) match so
          // a slightly garbled echo is still suppressed.
          if (isLikelyEcho(cleaned)) {
            reject(new Error("noise_rejected"));
            return;
          }
          // ─── Noise gate: reject low-confidence short bursts that are
          // almost certainly background noise (TV, music, conversation
          // across the room, mic bumps, etc.). This is the same approach
          // used by Siri/Alexa "wake-word confidence" filtering.
          const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
          if (
            (bestConf > 0 && bestConf < MIN_CONFIDENCE) &&
            wordCount <= 2
          ) {
            // Treat as noise — keep listening
            reject(new Error("noise_rejected"));
            return;
          }
          if (wordCount < MIN_WORD_LEN) {
            reject(new Error("no_speech"));
            return;
          }
          optsRef.current.onFinalTranscript?.(cleaned);
          resolve({ text: cleaned, confidence: bestConf || 0.7 });
        }
      };
      rec.onerror = (event: any) => {
        clearTimeout(timeout);
        optsRef.current.onInterimTranscript?.("");
        if (event.error === "no-speech") {
          reject(new Error("no_speech"));
        } else if (event.error === "aborted") {
          reject(new Error("aborted"));
        } else if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          reject(new Error("not_allowed"));
        } else if (event.error === "network") {
          // Browser tried to reach Google/Apple speech servers and failed.
          // Surface as `network_offline` so the listen loop can retry on
          // device or fall back to spelling mode without losing the question.
          reject(new Error("network_offline"));
        } else if (event.error === "language-not-supported") {
          reject(new Error("language_unsupported"));
        } else {
          reject(new Error(event.error || "recognition_error"));
        }
      };
      rec.onend = () => { clearTimeout(timeout); };
      recognitionRef.current = rec;
      try {
        rec.start();
      } catch (e) {
        clearTimeout(timeout);
        reject(new Error("start_failed"));
      }
    });
  }, [language]);

  const stopRecognition = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
  }, []);

  // ═══════════════════════════════════════════════════════════════
  // Use refs for all mutually-recursive functions to break the
  // stale closure cycle that prevented continuation after Q1.
  // ═══════════════════════════════════════════════════════════════

  const processQuestionRef = useRef<(index: number) => Promise<void>>(async () => {});
  const listenForAnswerRef = useRef<(q: VoiceQuestion, index: number) => Promise<void>>(async () => {});
  const handleCommandRef = useRef<(cmd: ParsedCommand, rawText: string, q: VoiceQuestion, index: number) => Promise<boolean>>(async () => false);
  const processAnswerRef = useRef<(text: string, rawConf: number, q: VoiceQuestion, index: number) => Promise<boolean>>(async () => false);
  const goToIndexRef = useRef<(index: number) => Promise<void> | void>(() => {});
  const doReviewRef = useRef<() => Promise<void>>(async () => {});
  const doSubmitFlowRef = useRef<() => Promise<void>>(async () => {});
  const listenForSpellingRef = useRef<(q: VoiceQuestion, index: number) => Promise<void>>(async () => {});

  // ─── goToIndex ────────────────────────────────────────────────
  goToIndexRef.current = async (index: number) => {
    const qs = questionsRef.current;
    // If moving forward across the last question of a repeat-group iteration,
    // ask the user (verbally) if they want to add another iteration.
    if (index > 0 && index <= qs.length) {
      const prev = qs[index - 1];
      const next = qs[index];
      const isLastOfIteration =
        prev?.groupId &&
        prev.iterationIndex !== undefined &&
        (!next || next.groupId !== prev.groupId || next.iterationIndex !== prev.iterationIndex);
      if (isLastOfIteration && optsRef.current.onRepeatIterationComplete) {
        try {
          await speakAsync(`Iteration ${prev.iterationIndex! + 1} complete. Would you like to add another iteration? Say "yes" to add or "no" to continue.`);
          const { text } = await startRecognition();
          const yn = parseYesNo(text);
          if (yn === true) {
            const added = await optsRef.current.onRepeatIterationComplete(prev.groupId!, prev.iterationIndex!);
            if (added) {
              await speakAsync("Adding a new iteration.");
              // Wait one tick for parent to update questions, then continue at new index
              await new Promise(r => setTimeout(r, 300));
              const newQs = questionsRef.current;
              // Find first question of the new iteration just added
              const newIterIdx = (prev.iterationIndex || 0) + 1;
              const newFirstIdx = newQs.findIndex(q => q.groupId === prev.groupId && q.iterationIndex === newIterIdx);
              if (newFirstIdx >= 0) {
                processQuestionRef.current(newFirstIdx);
                return;
              }
            }
          }
        } catch { /* fall through to normal advance */ }
      }
    }
    if (index >= qs.length) {
      doReviewRef.current();
      return;
    }
    if (index < 0) index = 0;
    processQuestionRef.current(index);
  };

  // ─── processQuestion ─────────────────────────────────────────
  processQuestionRef.current = async (index: number) => {
    const qs = questionsRef.current;
    if (!optsRef.current.enabled || abortRef.current || index >= qs.length) return;

    const q = qs[index];
    setCurrentIndex(index);
    optsRef.current.onQuestionFocused?.(q!.id);
    audioCuesRef.current.playNavigate();

    // Bias the recogniser toward this question's option labels (hot-word grammar).
    // Merge per-form lexicon (proper nouns, ward/LGA names, drug names) so
    // Scribe + Web Speech both prefer domain terms over phonetic neighbours.
    const lex = (optsRef.current.lexicon || []).filter(Boolean);
    const baseHot = (q!.type === "select_one" || q!.type === "select_multiple") && q!.options?.length
      ? q!.options.map(o => o.label)
      : (q!.type === "boolean" || q!.type === "yes_no" || q!.type === "acknowledge")
        ? ["yes", "no", "skip", "next", "repeat", "previous"]
        : ["next", "previous", "repeat", "skip", "help", "review", "options", "spell"];
    setVoiceHotWords([...baseHot, ...lex]);

    // Tell the cloud STT layer to pass biased_keywords + (for numeric fields)
    // numeric_only=true. This is a no-op when externalTranscriber is the
    // browser's Web Speech API or offline Whisper.
    const isNumericField = ["number", "integer", "decimal", "range"].includes(q!.type);
    setCloudSTTBias({
      keywords: [...baseHot, ...lex].slice(0, 64),
      numericOnly: isNumericField,
    });


    // 1. READ
    setState("reading_question");
    const questionNum = index + 1;
    const total = qs.length;
    let announcement = `Question ${questionNum} of ${total}. `;
    announcement += q!.label.replace(/<[^>]*>/g, "") + ". ";
    announcement += q!.required ? "This is mandatory." : "This is optional.";

    if (q!.options?.length) {
      announcement += ` Your options are: ${q!.options.map((o, i) => `${i + 1}, ${o.label}`).join(". ")}.`;
    }
    if (q!.type === "text") announcement += " Say your answer, or say 'spell' for letter-by-letter mode.";
    else if (["number", "integer", "decimal"].includes(q!.type)) announcement += " Say the number.";
    else if (q!.type === "date") announcement += " Say the date, for example, March 12 2026.";
    else if (q!.type === "time") announcement += " Say the time, for example, 3:30 PM.";
    else if (q!.type === "range") announcement += " Say a number for the scale.";
    else if (q!.type === "note") { /* notes don't need an answer */ }
    else if (q!.type === "select_one") announcement += " Say the name or number of your choice.";
    else if (q!.type === "select_multiple") announcement += " Say each option to select it. Say 'done' when finished.";
    else if (q!.type === "geopoint") announcement += " Say 'capture location'.";
    else if (q!.type === "image") announcement += " Say 'take photo'.";
    else if (q!.type === "audio") announcement += " Say 'record audio'.";
    else if (q!.type === "video") announcement += " Say 'record video'.";
    else if (q!.type === "barcode") announcement += " Say 'scan barcode'.";
    else if (q!.type === "acknowledge") announcement += " Say 'acknowledge' or 'yes'.";
    else if (q!.type === "signature") announcement += " Please draw your signature below. Say 'done' when finished.";

    const existing = optsRef.current.getResponse(q!.id);
    if (existing !== undefined && existing !== null && existing !== "" && !(Array.isArray(existing) && existing.length === 0)) {
      if (Array.isArray(existing)) {
        announcement += ` Current answer: ${existing.join(", ")}.`;
      } else {
        announcement += ` Current answer: ${existing}.`;
      }
    }

    announcement += " You can also say 'skip', 'help', 'review', or 'options'.";

    // TTS sequencing:
    //   • Web Speech path: kick off TTS without awaiting — the inline
    //     recogniser hears the user speak and barges in (ducks TTS).
    //   • External transcriber path (cloud Scribe / on-device Whisper):
    //     the external recorder has no barge-in hook into our TTS, so if
    //     we open the mic while TTS is still playing the speakers leak
    //     the prompt into the mic, the VAD trips on our own voice,
    //     ElevenLabs hears garbled audio, and the engine ends up saying
    //     "I didn't hear anything" instead of letting the user answer.
    //     So: wait for the prompt to finish before opening the mic.
    const hasExternal = !!optsRef.current.externalTranscriber;
    if (hasExternal) {
      await speakAsync(announcement);
      // Small settle delay so the speaker tail and any echo-cancellation
      // adaptation window have fully cleared before we start recording.
      await new Promise(r => setTimeout(r, 180));
    } else {
      void speakAsync(announcement);
    }
    if (abortRef.current) return;

    // 2. LISTEN
    await listenForAnswerRef.current(q!, index);
  };

  // ─── listenForAnswer ──────────────────────────────────────────
  listenForAnswerRef.current = async (q: VoiceQuestion, index: number) => {
    if (abortRef.current) return;
    setState("listening");
    audioCuesRef.current.playFocus();

    let attempts = 0;
    const maxAttempts = 5; // Increased for reliability in noisy field conditions
    let repairFired = false;

    // Trip the repair flow once per question: after 2 failed cycles surface
    // the input for tap/type entry (engine keeps listening in parallel so
    // either modality can win). Speak a short heads-up so the user knows.
    const maybeFireRepair = async () => {
      if (repairFired || attempts < 2) return;
      repairFired = true;
      const cb = optsRef.current.onNeedsManualRepair;
      if (cb) {
        try { cb(q.id); } catch { /* noop */ }
        await speakAsync("You can also tap the field to type your answer.");
      }
    };

    while (attempts < maxAttempts && !abortRef.current) {
      try {
        const { text, confidence: rawConf } = await startRecognition();
        if (abortRef.current) return;
        setState("processing");

        // Only treat as command if it's clearly a navigation/meta command,
        // NOT if the question type expects the same word as an answer
        const cmd = parseCommand(text);
        const isAnswerLikeCommand = (
          cmd.type === "next" || cmd.type === "confirm"
        ) && isLikelyAnswer(text, q);

        if (!isAnswerLikeCommand) {
          const handled = await handleCommandRef.current(cmd, text, q, index);
          if (handled) return;
        }

        const accepted = await processAnswerRef.current(text, rawConf, q, index);
        if (accepted) return;

        attempts++;
        await maybeFireRepair();
      } catch (err: any) {
        if (abortRef.current) return;
        if (err.message === "noise_rejected") {
          // Background noise / cross-talk. Silently keep listening — do NOT
          // count as an attempt and do NOT speak (would interrupt the user).
          setState("listening");
          continue;
        }
        if (err.message === "no_speech") {
          attempts++;
          await maybeFireRepair();
          if (attempts < maxAttempts) {
            // Gentle progressively shorter prompts
            if (attempts <= 2) {
              await speakAsync("I didn't hear anything. Please say your answer.");
            } else {
              await speakAsync("Still listening. Go ahead.");
            }
            setState("listening");
          }
        } else if (err.message === "aborted") {
          return;
        } else if (err.message === "not_allowed") {
          await speakAsync("Microphone access was denied. Please enable microphone permission and try again.");
          stopEngineRef.current();
          return;
        } else if (err.message === "network_offline") {
          // ─── OFFLINE FALLBACK ──────────────────────────────────
          // Browser speech servers unreachable. The earlier startRecognition
          // call already requested on-device mode; if that also failed, the
          // device simply has no on-device pack installed for this language.
          // Surface a clear, instructive prompt so the user can keep going
          // by spelling letter-by-letter (which uses the same recogniser
          // but with shorter/simpler utterances that on-device packs handle
          // better) or skip if the question is optional.
          attempts++;
          if (attempts < maxAttempts) {
            await speakAsync(
              "Voice recognition is offline. I'll keep trying. You can also say 'spell' to enter your answer letter by letter, or 'skip' if this question is optional."
            );
            // Brief back-off so we don't hammer the (still-unreachable) server.
            await new Promise(r => setTimeout(r, 1200));
            setState("listening");
          }
        } else if (err.message === "language_unsupported") {
          // Should be unreachable now that we always use en-US, but if a
          // browser still throws this we keep going silently in English
          // rather than alarming the user.
          attempts++;
          setState("listening");
        } else if (err.message === "start_failed") {
          // Brief delay then retry — mic might be busy from TTS
          await new Promise(r => setTimeout(r, 500));
          attempts++;
          setState("listening");
        } else {
          attempts++;
          if (attempts < maxAttempts) {
            await speakAsync("There was an issue with the microphone. Please try again.");
            setState("listening");
          }
        }
      }
    }

    if (!abortRef.current) {
      await speakAsync("Let's move on. You can come back to this question later by saying 'edit' followed by the question number.");
      audioCuesRef.current.playWarning();
      goToIndexRef.current(index + 1);
    }
  };

  // ─── handleCommand ────────────────────────────────────────────
  handleCommandRef.current = async (cmd: ParsedCommand, rawText: string, q: VoiceQuestion, index: number): Promise<boolean> => {
    const { getResponse, setResponse, clearResponse } = optsRef.current;
    const qs = questionsRef.current;
    const cues = audioCuesRef.current;
    const conf = confidenceRef.current;

    switch (cmd.type) {
      case "next":
        if (q.required) {
          const val = getResponse(q.id);
          if (val === undefined || val === null || val === "" || (Array.isArray(val) && val.length === 0)) {
            await speakAsync("This question is mandatory. Please provide your answer first.");
            await listenForAnswerRef.current(q, index);
            return true;
          }
        }
        cues.playNavigate();
        goToIndexRef.current(index + 1);
        return true;

      case "skip":
        if (q.required) {
          await speakAsync("This question is mandatory and cannot be skipped. Please provide your answer.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
        cues.playNavigate();
        await speakAsync("Skipped.");
        goToIndexRef.current(index + 1);
        return true;

      case "previous":
        if (index > 0) {
          cues.playNavigate();
          goToIndexRef.current(index - 1);
        } else {
          await speakAsync("You are at the first question.");
          await listenForAnswerRef.current(q, index);
        }
        return true;

      case "repeat":
        await processQuestionRef.current(index);
        return true;

      case "help": {
        let helpText = `You are on question ${index + 1} of ${qs.length}. `;
        helpText += `Say "next" to move forward, "previous" to go back, "repeat" to hear this question again. `;
        helpText += `Say "options" to hear available choices. Say "review" to review all your answers. `;
        helpText += `Say "skip" for optional questions. Say "spell" for letter-by-letter input. `;
        helpText += `Say "edit" followed by a question number or field name to jump to it. `;
        helpText += `Say "fast mode" or "careful mode" to adjust confirmation level. `;
        helpText += `Say "undo" to undo your last answer.`;
        await speakAsync(helpText);
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "options":
        if (q.options?.length) {
          const optList = q.options.map((o, i) => `${i + 1}: ${o.label}`).join(". ");
          await speakAsync(`Available options: ${optList}. Say the name or number to select.`);
        } else {
          await speakAsync("This question does not have predefined options.");
        }
        await listenForAnswerRef.current(q, index);
        return true;

      case "where_am_i": {
        const answered = qs.filter(qq => {
          const v = getResponse(qq.id);
          return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);
        }).length;
        await speakAsync(`You are on question ${index + 1} of ${qs.length}. ${answered} questions answered so far.`);
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "jump": {
        const jumpNum = parseInt(cmd.target || "0");
        if (jumpNum >= 1 && jumpNum <= qs.length) {
          cues.playNavigate();
          goToIndexRef.current(jumpNum - 1);
        } else {
          await speakAsync(`Question ${cmd.target} does not exist. Questions range from 1 to ${qs.length}.`);
          await listenForAnswerRef.current(q, index);
        }
        return true;
      }

      case "edit":
        if (cmd.target) {
          const target = cmd.target.toLowerCase();
          const matchIdx = qs.findIndex(qq =>
            qq.label.toLowerCase().replace(/<[^>]*>/g, "").includes(target)
          );
          if (matchIdx >= 0) {
            cues.playNavigate();
            goToIndexRef.current(matchIdx);
            return true;
          }
          const num = parseInt(cmd.target);
          if (!isNaN(num) && num >= 1 && num <= qs.length) {
            goToIndexRef.current(num - 1);
            return true;
          }
          await speakAsync(`I couldn't find a question matching "${cmd.target}". Try saying the question number.`);
          await listenForAnswerRef.current(q, index);
        }
        return true;

      case "review":
        await doReviewRef.current();
        return true;

      case "submit":
        await doSubmitFlowRef.current();
        return true;

      case "clear":
      case "start_over":
        undoStackRef.current.push({ questionId: q.id, previousValue: getResponse(q.id) });
        clearResponse(q.id);
        cues.playClick();
        await speakAsync("Answer cleared. Please provide your new answer.");
        await listenForAnswerRef.current(q, index);
        return true;

      case "correct_that":
      case "undo": {
        // "Correct that" / "scratch that" / "undo" — restore previous value AND
        // re-prompt for a fresh answer (user clearly wants to fix something).
        const undoEntry = undoStackRef.current.pop();
        if (undoEntry) {
          redoStackRef.current.push({ questionId: undoEntry.questionId, previousValue: getResponse(undoEntry.questionId) });
          setResponse(undoEntry.questionId, undoEntry.previousValue);
          cues.playClick();
          if (cmd.type === "correct_that") {
            await speakAsync("Okay, let's correct that. Please say your answer again.");
          } else {
            await speakAsync(`Undone. Restored previous answer: ${undoEntry.previousValue ?? "empty"}.`);
          }
        } else {
          // Nothing to undo — but if "correct that", just clear current and re-ask
          if (cmd.type === "correct_that") {
            clearResponse(q.id);
            cues.playClick();
            await speakAsync("Okay. Please say your answer again.");
          } else {
            await speakAsync("Nothing to undo.");
          }
        }
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "redo": {
        const redoEntry = redoStackRef.current.pop();
        if (redoEntry) {
          undoStackRef.current.push({ questionId: redoEntry.questionId, previousValue: getResponse(redoEntry.questionId) });
          setResponse(redoEntry.questionId, redoEntry.previousValue);
          await speakAsync(`Redone. Answer: ${redoEntry.previousValue}.`);
        } else {
          await speakAsync("Nothing to redo.");
        }
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "spell":
        setIsSpellingMode(true);
        setSpellingBuffer("");
        await speakAsync("Spelling mode. Say each letter clearly, one at a time — for example A, B, C — or use NATO words like Alpha, Bravo, Charlie. Say 'space' or 'new word' to add a space between words, 'backspace' to delete the last letter, 'clear' to start over, and 'done' when finished.");
        await listenForSpellingRef.current(q, index);
        return true;

      case "confirm":
        if (pendingValueRef.current !== null) {
          undoStackRef.current.push({ questionId: q.id, previousValue: getResponse(q.id) });
          setResponse(q.id, pendingValueRef.current);
          setPendingValue(null);
          conf.recordSuccess();
          cues.playSuccess();
          await speakAsync("Confirmed.");
          goToIndexRef.current(index + 1);
          return true;
        }
        return false;

      case "change":
        setPendingValue(null);
        await speakAsync("Okay, please say your new answer.");
        await listenForAnswerRef.current(q, index);
        return true;

      case "fast_mode":
        conf.setMode("fast");
        cues.playClick();
        await speakAsync("Fast mode activated. I will confirm less often.");
        await listenForAnswerRef.current(q, index);
        return true;

      case "careful_mode":
        conf.setMode("careful");
        cues.playClick();
        await speakAsync("Careful mode activated. I will confirm every answer.");
        await listenForAnswerRef.current(q, index);
        return true;

      case "cancel":
        stopEngineRef.current();
        return true;

      case "remove":
        if (q.type === "select_multiple" && cmd.target) {
          const current = getResponse(q.id);
          if (Array.isArray(current)) {
            const tgt = cmd.target.toLowerCase();
            const match = q.options?.find(o => o.label.toLowerCase() === tgt || o.value.toLowerCase() === tgt);
            if (match) {
              undoStackRef.current.push({ questionId: q.id, previousValue: [...current] });
              setResponse(q.id, current.filter((v: string) => v !== match.value));
              cues.playClick();
              await speakAsync(`Removed ${match.label}.`);
            } else {
              await speakAsync(`I couldn't find "${cmd.target}" in your selections.`);
            }
          }
          await listenForAnswerRef.current(q, index);
          return true;
        }
        return false;

      case "add":
        if (q.type === "select_multiple" && cmd.target) {
          const tgt = cmd.target.toLowerCase();
          const match = q.options?.find(o => o.label.toLowerCase() === tgt || o.value.toLowerCase() === tgt);
          if (match) {
            const current = getResponse(q.id) || [];
            if (!current.includes(match.value)) {
              undoStackRef.current.push({ questionId: q.id, previousValue: [...current] });
              setResponse(q.id, [...current, match.value]);
              cues.playClick();
              await speakAsync(`Added ${match.label}.`);
            } else {
              await speakAsync(`${match.label} is already selected.`);
            }
          } else {
            await speakAsync(`I couldn't find "${cmd.target}" in the options.`);
          }
          await listenForAnswerRef.current(q, index);
          return true;
        }
        return false;

      default:
        return false;
    }
  };

  // ─── processAnswer ────────────────────────────────────────────
  processAnswerRef.current = async (text: string, rawConf: number, q: VoiceQuestion, index: number): Promise<boolean> => {
    const { getResponse, setResponse } = optsRef.current;
    const conf = confidenceRef.current;
    const cues = audioCuesRef.current;
    const fieldRisk = classifyFieldRiskByLabel(q.label, q.type, q.required);
    let extractedValue: any = text.trim();

    switch (q.type) {
      case "select_one": {
        if (!q.options?.length) break;
        const match = fuzzyMatchOption(text, q.options);
        if (match) { extractedValue = match.value; break; }
        await speakAsync(`I couldn't match "${text}" to any option. Say the option name or number.`);
        conf.recordCorrection();
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "select_multiple": {
        if (!q.options?.length) break;
        const lower = text.toLowerCase().trim();
        if (lower === "done" || lower === "finished") {
          const val = getResponse(q.id);
          if (Array.isArray(val) && val.length > 0) {
            const labels = val.map((v: string) => q.options!.find(o => o.value === v)?.label || v);
            await speakAsync(`You selected: ${labels.join(", ")}. Say "continue" to proceed, or say "add" or "remove" to change.`);
            setState("confirming");
            try {
              const { text: confText } = await startRecognition();
              const confCmd = parseCommand(confText);
              if (confCmd.type === "next" || confCmd.type === "confirm") {
                conf.recordSuccess();
                cues.playSuccess();
                goToIndexRef.current(index + 1);
              } else {
                await handleCommandRef.current(confCmd, confText, q, index);
              }
            } catch { /* fall through */ }
            return true;
          }
        }
        // Multiple at once: "select red and blue and green"
        const matches = extractMultipleOptions(text, q.options);
        if (matches.length > 0) {
          const current = Array.isArray(getResponse(q.id)) ? [...getResponse(q.id)] : [];
          undoStackRef.current.push({ questionId: q.id, previousValue: [...current] });
          let added = 0;
          for (const m of matches) {
            if (!current.includes(m.value)) { current.push(m.value); added++; }
          }
          setResponse(q.id, current);
          cues.playClick();
          const addedLabels = matches.map(m => m.label).join(", ");
          await speakAsync(`Selected ${addedLabels}. Say another option, or say "done".`);
          await listenForAnswerRef.current(q, index);
          return true;
        }
        await speakAsync(`I couldn't match "${text}" to an option. Say the option name or number.`);
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "number":
      case "integer":
      case "decimal": {
        const num = extractNumber(text);
        if (num !== null) {
          extractedValue = num;
        } else {
          await speakAsync("I couldn't understand that number. Please say it again clearly.");
          conf.recordCorrection();
          await listenForAnswerRef.current(q, index);
          return true;
        }
        break;
      }

      case "date":
      case "datetime": {
        const parsed = parseSpokenDate(text, q.type === "datetime");
        if (parsed) {
          extractedValue = parsed;
        } else {
          await speakAsync("I couldn't understand that date. Please say it clearly, for example, January 15 2025.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
        break;
      }
      case "time": {
        const timeVal = extractTime(text);
        if (timeVal) {
          extractedValue = timeVal;
        } else {
          await speakAsync("I couldn't understand that time. Please say it clearly, for example, 3:30 PM or 15 hundred hours.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
        break;
      }

      case "boolean":
      case "yes_no": {
        const yn = parseYesNo(text);
        if (yn !== null) {
          extractedValue = yn;
        } else {
          await speakAsync("Please say 'yes' or 'no'.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
        break;
      }

      case "geopoint":
      case "image":
      case "audio":
      case "video":
      case "barcode":
      case "signature": {
        const actionMap: Record<string, "capture_gps" | "take_photo" | "record_audio" | "record_video" | "scan_barcode" | "signature"> = {
          geopoint: "capture_gps", image: "take_photo", audio: "record_audio",
          video: "record_video", barcode: "scan_barcode", signature: "signature",
        };
        const lower = text.toLowerCase();
        const triggerWords: Record<string, string[]> = {
          geopoint: ["capture", "location", "gps", "position", "coord", "here", "now", "yes", "ok", "okay", "go", "take", "start"],
          image: ["photo", "picture", "capture", "image", "camera", "snap", "shot", "take", "yes", "ok", "okay", "go", "start"],
          audio: ["record", "audio", "start", "begin", "microphone", "mic", "yes", "ok", "okay", "go"],
          video: ["record", "video", "start", "begin", "film", "yes", "ok", "okay", "go"],
          barcode: ["scan", "barcode", "code", "qr", "yes", "ok", "okay", "go", "start"],
          signature: ["done", "finished", "complete", "signed", "yes", "ok", "okay"],
        };
        const triggers = triggerWords[q.type] || [];
        const skipWords = ["skip", "pass", "later"];
        if (skipWords.some(w => lower.includes(w)) && !q.required) {
          await speakAsync("Skipped.");
          goToIndexRef.current(index + 1);
          return true;
        }
        if (triggers.some(t => lower.includes(t)) || q.required) {
          // Trigger the host capture flow. Do NOT write magic strings to response.
          optsRef.current.onTriggerAction?.(q.id, actionMap[q.type]!);
          cues.playClick();
          const actionLabels: Record<string, string> = {
            capture_gps: "Capturing GPS location now. Please hold still.",
            take_photo: "Opening camera now. Position your shot and the app will capture it.",
            record_audio: "Starting audio recording. Speak now. Recording will save automatically.",
            record_video: "Starting video recording. The app will capture and save it.",
            scan_barcode: "Opening scanner. Point your camera at the barcode.",
            signature: "Please draw your signature on the screen.",
          };
          await speakAsync(actionLabels[actionMap[q.type]!] || "Action triggered.");

          // Poll up to 30s for the capture component to populate the response
          const pollMs = q.type === "geopoint" ? 15000 : 30000;
          const start = Date.now();
          let captured = false;
          while (Date.now() - start < pollMs && !abortRef.current) {
            await new Promise(r => setTimeout(r, 500));
            const v = optsRef.current.getResponse(q.id);
            const isValid = q.type === "geopoint"
              ? (v && typeof v === "object" && "lat" in v)
              : (v !== undefined && v !== null && v !== "" &&
                  !(typeof v === "string" && v.startsWith("__voice_trigger")));
            if (isValid) { captured = true; break; }
          }
          if (captured) {
            const successMsg: Record<string, string> = {
              geopoint: "Location captured.", image: "Photo captured.",
              audio: "Audio recorded.", video: "Video recorded.",
              barcode: "Barcode scanned.", signature: "Signature saved.",
            };
            await speakAsync(successMsg[q.type] || "Captured.");
            cues.playSuccess();
            goToIndexRef.current(index + 1);
            return true;
          }
          // Timed out — re-prompt for required, otherwise advance
          if (q.required) {
            await speakAsync(`I'm still waiting for the ${q.type} capture. Say "${triggers[0]}" to try again, or use the on-screen button to capture manually.`);
            await listenForAnswerRef.current(q, index);
            return true;
          }
          await speakAsync("Skipping for now. You can come back to this question later.");
          goToIndexRef.current(index + 1);
          return true;
        }
        await speakAsync(`Please say "${triggers[0] || "start"}" to begin, or "skip" to move on.`);
        await listenForAnswerRef.current(q, index);
        return true;
      }

      case "range": {
        const num = extractNumber(text);
        if (num !== null) {
          extractedValue = parseInt(num);
        } else {
          await speakAsync("Please say a number for the scale.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
        break;
      }

      case "acknowledge": {
        if (parseYesNo(text) === true || /(acknowledge|got it|understood)/i.test(text)) {
          extractedValue = true;
        } else {
          await speakAsync("Say 'yes' or 'acknowledge' to confirm.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
        break;
      }
    }

    // ─── Per-value validation & outlier check (range warnings) ───
    // Runs BEFORE the confidence/confirmation flow so that range/outlier
    // errors are surfaced verbally and the user can correct or confirm.
    if (extractedValue !== undefined && extractedValue !== null && extractedValue !== "") {
      const check = optsRef.current.onPerValueValidate?.(q.id, extractedValue, q);
      if (check?.error) {
        // Hard error — never save. Re-prompt verbally.
        cues.playWarning();
        await speakAsync(`${check.error} Please say your answer again.`);
        conf.recordCorrection();
        await listenForAnswerRef.current(q, index);
        return true;
      }
      if (check?.warning) {
        // Soft warning (range / outlier). Ask user to confirm before saving.
        cues.playWarning();
        setPendingValue(extractedValue);
        setState("confirming");
        const suggestionPart = check.suggestion !== undefined
          ? ` Did you mean ${check.suggestion}? Say "yes" to confirm ${extractedValue}, or say a different value.`
          : ` Say "yes" to confirm ${extractedValue}, or say a different value.`;
        await speakAsync(`${check.warning}${suggestionPart}`);
        try {
          const { text: confText } = await startRecognition();
          const lowerC = confText.toLowerCase().trim();
          // Explicit yes → save the originally-extracted value
          if (parseYesNo(confText) === true || /^(confirm|correct|right|that's right|keep it|save it)/.test(lowerC)) {
            // Fall through to confidence/save flow with the original value
          } else if (check.suggestion !== undefined && (lowerC.includes(String(check.suggestion)) || parseSpokenNumber(confText) === String(check.suggestion))) {
            // User accepted the suggestion
            extractedValue = typeof check.suggestion === "number" ? check.suggestion : parseFloat(String(check.suggestion));
          } else {
            // Re-process the spoken text as a new answer
            setPendingValue(null);
            return await processAnswerRef.current(confText, 0.7, q, index);
          }
          setPendingValue(null);
        } catch {
          setPendingValue(null);
          await speakAsync("I didn't hear a confirmation. Please say your answer again.");
          await listenForAnswerRef.current(q, index);
          return true;
        }
      }
    }

    // ─── Confidence check & confirmation ────────────────────────
    setState("confirming");
    const confResult = conf.scoreConfidence(rawConf, String(extractedValue), q.type, q.options);
    setLastConfidence(confResult);

    const policy = conf.getConfirmationPolicy(confResult, fieldRisk, String(extractedValue), q.type);
    setLastPolicy(policy);

    if (policy.action === "reprompt") {
      cues.playWarning();
      await speakAsync(policy.ttsScript);
      conf.recordCorrection();
      await listenForAnswerRef.current(q, index);
      return true;
    }

    if (policy.action === "guided_correction") {
      cues.playWarning();
      await speakAsync(policy.ttsScript);
      conf.recordCorrection();
      await listenForAnswerRef.current(q, index);
      return true;
    }

    if (policy.action === "auto_accept") {
      undoStackRef.current.push({ questionId: q.id, previousValue: getResponse(q.id) });
      setResponse(q.id, extractedValue);
      conf.recordSuccess();
      cues.playSuccess();
      await speakAsync(policy.ttsScript);
      goToIndexRef.current(index + 1);
      return true;
    }

    // soft_confirm or strict_confirm → announce and listen for confirm/change
    setPendingValue(extractedValue);
    await speakAsync(policy.ttsScript);

    try {
      const { text: confText } = await startRecognition();
      const confCmd = parseCommand(confText);
      if (confCmd.type === "confirm" || confCmd.type === "next") {
        undoStackRef.current.push({ questionId: q.id, previousValue: getResponse(q.id) });
        setResponse(q.id, extractedValue);
        setPendingValue(null);
        conf.recordSuccess();
        cues.playSuccess();
        await speakAsync("Confirmed.");
        goToIndexRef.current(index + 1);
        return true;
      } else if (confCmd.type === "change" || confCmd.type === "start_over" || confCmd.type === "cancel") {
        setPendingValue(null);
        conf.recordCorrection();
        await speakAsync("Okay, please say your answer again.");
        await listenForAnswerRef.current(q, index);
        return true;
      } else if (confCmd.type === "spell") {
        setPendingValue(null);
        setIsSpellingMode(true);
        setSpellingBuffer("");
        await speakAsync("Spelling mode. Say each letter. Say 'space' or 'new word' between words. Say 'done' when finished.");
        await listenForSpellingRef.current(q, index);
        return true;
      } else {
        // Treat as new answer
        setPendingValue(null);
        return await processAnswerRef.current(confText, 0.7, q, index);
      }
    } catch {
      if (policy.action === "soft_confirm") {
        undoStackRef.current.push({ questionId: q.id, previousValue: getResponse(q.id) });
        setResponse(q.id, extractedValue);
        setPendingValue(null);
        conf.recordSuccess();
        cues.playSuccess();
        goToIndexRef.current(index + 1);
        return true;
      }
      setPendingValue(null);
      await speakAsync("I didn't hear a confirmation. Please say your answer again.");
      await listenForAnswerRef.current(q, index);
      return true;
    }
  };

  // ─── Spelling Mode ────────────────────────────────────────────
  listenForSpellingRef.current = async (q: VoiceQuestion, index: number) => {
    const { getResponse, setResponse } = optsRef.current;
    const conf = confidenceRef.current;
    const cues = audioCuesRef.current;
    let buffer = "";
    while (!abortRef.current) {
      try {
        const { text } = await startRecognition();
        const lower = text.toLowerCase().trim();
        if (lower === "done" || lower === "finished") {
          if (buffer) {
            // STRENGTHENED CONFIRMATION: read the spelt word back twice — once
            // letter-by-letter, then as a whole word — and require an explicit
            // "confirm" / "yes" before saving. This guarantees the user hears
            // exactly what will land in the text box and can correct it.
            const letterReadout = buffer.split("").map(c => c === " " ? "space" : c.toUpperCase()).join(", ");
            await speakAsync(
              `You spelt: ${letterReadout}. That is the word "${buffer}". ` +
              `Say "confirm" to save, "clear" to start over, or "backspace" to remove the last letter.`
            );
            // Wait for an explicit confirmation
            try {
              const { text: confText } = await startRecognition();
              const confLower = confText.toLowerCase().trim();
              if (/^(confirm|yes|yep|yeah|save|correct|right|ok|okay)$/.test(confLower)) {
                setIsSpellingMode(false);
                undoStackRef.current.push({ questionId: q.id, previousValue: getResponse(q.id) });
                setResponse(q.id, buffer);
                conf.recordSuccess();
                cues.playSuccess();
                await speakAsync(`Saved: ${buffer}.`);
                goToIndexRef.current(index + 1);
                return;
              }
              if (/^(clear|start over|reset)$/.test(confLower)) {
                buffer = "";
                setSpellingBuffer("");
                cues.playClick();
                await speakAsync("Cleared. Start spelling again.");
                continue;
              }
              if (/^(backspace|delete|remove)$/.test(confLower)) {
                buffer = buffer.slice(0, -1);
                setSpellingBuffer(buffer);
                cues.playClick();
                await speakAsync(buffer ? `Deleted last letter. So far: ${buffer.split("").join(", ")}. Say "done" to confirm again.` : "All cleared.");
                continue;
              }
              // Treat as additional letters appended to the buffer
              const extra = extractSpelledLetters(confText);
              if (extra) {
                buffer += extra;
                setSpellingBuffer(buffer);
                await speakAsync(`Added ${extra}. Now: ${buffer.split("").join(", ")}. Say "done" when finished.`);
                continue;
              }
              await speakAsync("I didn't catch a confirmation. Say 'confirm' to save or keep spelling.");
              continue;
            } catch {
              await speakAsync("I didn't hear a confirmation. Say 'confirm' to save the spelt word.");
              continue;
            }
          } else {
            await speakAsync("No letters captured. Returning to normal mode.");
            setIsSpellingMode(false);
            await listenForAnswerRef.current(q, index);
          }
          return;
        }
        if (lower === "clear" || lower === "start over") {
          buffer = "";
          setSpellingBuffer("");
          cues.playClick();
          await speakAsync("Cleared. Start spelling again.");
          continue;
        }
        if (lower === "backspace" || lower === "delete") {
          buffer = buffer.slice(0, -1);
          setSpellingBuffer(buffer);
          cues.playClick();
          await speakAsync(buffer ? `Deleted last letter. So far: ${buffer.split("").join(", ")}.` : "All cleared.");
          continue;
        }
        const letters = extractSpelledLetters(text);
        if (letters) {
          buffer += letters;
          setSpellingBuffer(buffer);
          cues.playClick();
          // Read the new letter(s) clearly using NATO-style emphasis so the
          // user can verify each character before saying "done".
          const spoken = letters.split("").map(c => c === " " ? "space" : c.toUpperCase()).join(", ");
          const fullSoFar = buffer.split("").map(c => c === " " ? "space" : c.toUpperCase()).join(", ");
          await speakAsync(`Got ${spoken}. Word so far: ${fullSoFar}. Continue, or say "done" to confirm.`);
        } else {
          await speakAsync("I didn't catch that letter. Try saying it like 'A as in Apple', or use NATO phonetics: Alpha, Bravo, Charlie.");
        }
      } catch (err: any) {
        if (err.message === "aborted") return;
        await speakAsync("I didn't hear anything. Say a letter, or 'done' to finish.");
      }
    }
  };

  // ─── Review Mode ──────────────────────────────────────────────
  doReviewRef.current = async () => {
    const { getResponse } = optsRef.current;
    const qs = questionsRef.current;
    setState("reviewing");
    const answered: string[] = [];
    const unanswered: string[] = [];

    qs.forEach((q, i) => {
      const val = getResponse(q.id);
      const hasAnswer = val !== undefined && val !== null && val !== "" && !(Array.isArray(val) && val.length === 0);
      if (hasAnswer) {
        const display = Array.isArray(val)
          ? val.map((v: string) => q.options?.find(o => o.value === v)?.label || v).join(", ")
          : String(val);
        answered.push(`Question ${i + 1}, ${q.label.replace(/<[^>]*>/g, "")}: ${display}`);
      } else {
        unanswered.push(`Question ${i + 1}, ${q.label.replace(/<[^>]*>/g, "")}${q.required ? " (mandatory)" : ""}`);
      }
    });

    let review = `Review summary. ${answered.length} questions answered, ${unanswered.length} unanswered. `;
    if (answered.length > 0) {
      review += "Answered questions: " + answered.join(". ") + ". ";
    }
    if (unanswered.length > 0) {
      review += "Unanswered: " + unanswered.join(". ") + ". ";
    }
    review += "Say a question number to edit, 'submit' to submit, or 'continue' to go back to the form.";

    await speakAsync(review);

    try {
      const { text } = await startRecognition();
      const cmd = parseCommand(text);
      if (cmd.type === "submit") {
        await doSubmitFlowRef.current();
      } else if (cmd.type === "jump") {
        const num = parseInt(cmd.target || "0");
        if (num >= 1 && num <= qs.length) goToIndexRef.current(num - 1);
        else {
          await speakAsync("Invalid question number.");
          await doReviewRef.current();
        }
      } else if (cmd.type === "edit" && cmd.target) {
        const num = parseInt(cmd.target);
        if (!isNaN(num) && num >= 1 && num <= qs.length) goToIndexRef.current(num - 1);
      } else {
        goToIndexRef.current(currentIndexRef.current);
      }
    } catch {
      goToIndexRef.current(currentIndexRef.current);
    }
  };

  // ─── Submit Flow ──────────────────────────────────────────────
  doSubmitFlowRef.current = async () => {
    const { getResponse } = optsRef.current;
    const qs = questionsRef.current;
    const cues = audioCuesRef.current;
    setState("submitting");

    // 1. Check required fields known to engine
    const missing = qs.filter(q => {
      if (!q.required) return false;
      const v = getResponse(q.id);
      return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    });

    if (missing.length > 0) {
      const list = missing.slice(0, 3).map((m, i) => `${i + 1}, ${m.label.replace(/<[^>]*>/g, "")}`).join(". ");
      const more = missing.length > 3 ? ` And ${missing.length - 3} more.` : "";
      await speakAsync(`Cannot submit yet. ${missing.length} mandatory question${missing.length > 1 ? "s are" : " is"} unanswered: ${list}.${more} Taking you to the first one now.`);
      const idx = qs.findIndex(q => q.id === missing[0]!.id);
      goToIndexRef.current(idx >= 0 ? idx : 0);
      return;
    }

    // 2. Run host-level validation (regex, min/max, repeat reasons, geofence, GPS)
    const hostErrors = optsRef.current.onValidate?.() || [];
    if (hostErrors.length > 0) {
      const list = hostErrors.slice(0, 3).join(". ");
      const more = hostErrors.length > 3 ? ` And ${hostErrors.length - 3} more.` : "";
      await speakAsync(`There ${hostErrors.length === 1 ? "is" : "are"} ${hostErrors.length} validation error${hostErrors.length > 1 ? "s" : ""} to fix before submitting. ${list}.${more} Please correct ${hostErrors.length === 1 ? "it" : "them"} and try again.`);
      cues.playWarning();
      setState("idle");
      isActiveRef.current = false;
      return;
    }

    await speakAsync("All questions are answered and validated. Are you sure you want to submit? Say 'confirm' or 'cancel'.");
    try {
      const { text } = await startRecognition();
      const cmd = parseCommand(text);
      if (cmd.type === "confirm" || cmd.type === "next") {
        cues.playSuccess();
        await speakAsync("Submitting your form now.");
        optsRef.current.onSubmitRequest();
      } else {
        await speakAsync("Submission cancelled. Returning to the form.");
        goToIndexRef.current(currentIndexRef.current);
      }
    } catch {
      await speakAsync("I didn't hear a response. Submission cancelled.");
      goToIndexRef.current(currentIndexRef.current);
    }
  };

  // ─── stopEngine ref ───────────────────────────────────────────
  const stopEngineRef = useRef(() => {});
  stopEngineRef.current = () => {
    abortRef.current = true;
    isActiveRef.current = false;
    stopRecognition();
    stopSpeaking();
    clearVoiceHotWords();
    clearCloudSTTBias();
    setState("idle");
    audioCuesRef.current.playClick();
  };

  // ─── Engine Start/Stop (stable callbacks for external use) ────
  const startEngine = useCallback(async () => {
    if (!enabled) return;
    abortRef.current = false;
    isActiveRef.current = true;
    audioCuesRef.current.playSuccess();
    // Light-up Silero VAD so the user can talk over TTS at any time. Hard-
    // cancels the current utterance the instant ~150 ms of speech is heard.
    void enableBargeIn({
      onBargeIn: () => {
        if (isCurrentlySpeaking) interruptTTS();
      },
    });
    await speakAsync(
      `Voice Form Mode activated. You have ${questionsRef.current.length} questions. ` +
      `I will read each question and wait for your voice answer. ` +
      `Say "help" at any time for available commands. ` +
      `Say "fast mode" to reduce confirmations, or "careful mode" for more checking. ` +
      `Let's begin.`
    );
    processQuestionRef.current(0);
  }, [enabled]);

  const stopEngine = useCallback(() => {
    stopEngineRef.current();
    void disableBargeIn();
  }, []);

  const goToIndex = useCallback((index: number) => {
    goToIndexRef.current(index);
  }, []);

  const processQuestion = useCallback((index: number) => {
    processQuestionRef.current(index);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current = true;
      stopRecognition();
      stopSpeaking();
      void disableBargeIn();
    };
  }, [stopRecognition]);

  return {
    state,
    currentIndex,
    currentQuestion,
    isActive: state !== "idle",
    lastConfidence,
    lastPolicy,
    isSpellingMode,
    spellingBuffer,

    startEngine,
    stopEngine,
    goToIndex,
    processQuestion,

    mode: confidence.getMode(),
    setMode: confidence.setMode,
  };
};
