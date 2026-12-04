import { describe, expect, it } from "vitest";
import { certificateEmailPurpose, certificateEmailReadiness, normalizeCertificateEmail } from "./certificateEmail";

describe("Certificate-only email configuration", () => {
  it("keeps addresses solely for certificates", () => {
    expect(certificateEmailPurpose).toBe("quiz_certificate");
  });
  it("accepts ordinary and plus-addressed recipient emails and rejects invalid addresses", () => {
    expect(normalizeCertificateEmail(" Amina+quiz@Example.org ")).toBe("amina+quiz@example.org");
    for (const value of ["", "amina", "amina@example", "Amina <amina@example.org>", "a@example.org\nb@example.org", "a".repeat(250) + "@example.org"]) {
      expect(normalizeCertificateEmail(value)).toBeNull();
    }
  });
  it("never makes a below-threshold participant eligible for email", () => {
    expect(certificateEmailReadiness(false, "amina@example.org", true)).toBe("below_threshold");
  });
  it("requires a valid email for a passing non-member", () => {
    expect(certificateEmailReadiness(true, null, true)).toBe("missing_email");
    expect(certificateEmailReadiness(true, "not-an-email", true)).toBe("missing_email");
  });
  it("does not promise a send before the sender domain is configured", () => {
    expect(certificateEmailReadiness(true, "amina@example.org", false)).toBe("sender_setup");
    expect(certificateEmailReadiness(true, "amina@example.org", true)).toBe("ready");
  });
});