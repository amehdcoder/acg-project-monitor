export const certificateEmailPurpose = "quiz_certificate";

export function normalizeCertificateEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

export function certificateEmailReadiness(passed: boolean, email: string | null, senderReady: boolean): "below_threshold" | "missing_email" | "sender_setup" | "ready" {
  if (!passed) return "below_threshold";
  if (!normalizeCertificateEmail(email ?? "")) return "missing_email";
  return senderReady ? "ready" : "sender_setup";
}