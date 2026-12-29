// Documents component — what it offers and what the record officer attests to. Plain data with no browser or
// server imports: the web form and the phone's operations both read it, so the two never drift apart.

/** The services the Documents component offers. */
export const DOCUMENT_SERVICES = [
  "Consent form",
  "Beneficiary photos",
  "Beneficiary videos",
  "Beneficiary audio clips",
];

/** Documents is recognised by key or by label, so renamed modules still work. */
export const isDocumentsComponent = (component?: { key: string; label?: string | null | undefined } | null) =>
  Boolean(component) &&
  (component!.key === "documents" || /document/i.test(component!.label || ""));

/** The kinds of file each document type takes. */
export const DOCUMENT_ACCEPT: Record<string, string> = {
  "Beneficiary photos": "image/*",
  "Beneficiary videos": "video/*",
  "Beneficiary audio clips": "audio/*",
  "Consent form":
    "application/pdf,image/*,.doc,.docx,.odt",
};

/** The attestations a record officer must tick before they can sign. */
export const DOCUMENT_ATTESTATIONS = [
  {
    id: "purpose",
    text: "I explained the purpose of the programme, of this record and of any photograph, video or audio recording, in a language the person understands.",
  },
  {
    id: "voluntary",
    text: "I made clear that participation is entirely voluntary, and that consent may be withdrawn at any time without any loss of care or benefit.",
  },
  {
    id: "risks",
    text: "I explained the foreseeable benefits, risks and how the information and media will be stored, used and shared.",
  },
  {
    id: "questions",
    text: "I gave the person an opportunity to ask questions and answered every question to their satisfaction.",
  },
  {
    id: "capacity",
    text: "I satisfied myself that the person (or their legally authorised representative) has the capacity to consent and did so free of coercion or undue influence.",
  },
  {
    id: "copy",
    text: "A copy of the consent information was offered to the person, and the signed consent has been attached to this record.",
  },
];

/** Stored with every signed document. */
export const CONSENT_STATEMENT =
  "I attest that the consent recorded here was INFORMED consent, freely given after a full explanation in a language the person understands.";

export const CONSENT_GIVERS = [
  { value: "beneficiary", label: "The beneficiary" },
  { value: "parent_guardian", label: "Parent or guardian" },
  { value: "representative", label: "Legally authorised representative" },
];

/** Every way of consenting other than a written signature needs an impartial witness. */
export const CONSENT_MODES = [
  { value: "signature", label: "Written signature" },
  { value: "thumbprint", label: "Thumbprint (witnessed)" },
  { value: "verbal", label: "Verbal, with an impartial witness" },
];
