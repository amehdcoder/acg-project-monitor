import { describe, expect, it } from "vitest";
import { certificatePasses, certificateLayoutValid, defaultCertificateLayout, fitCertificateName } from "../../../supabase/functions/_shared/quizCertificates";
describe("Quiz certificate rules", () => {
  it("requires the administrator's minimum threshold including equality", () => {
    expect(certificatePasses(79.99, 80, true)).toBe(false);
    expect(certificatePasses(80, 80, true)).toBe(true);
    expect(certificatePasses(80, 85, true)).toBe(false);
  });
  it("never certifies an unfinished or invalid result", () => {
    expect(certificatePasses(100, 70, false)).toBe(false);
    expect(certificatePasses(NaN, 70, true)).toBe(false);
    expect(certificatePasses(101, 70, true)).toBe(false);
  });
  it("keeps the recipient name within the uploaded template", () => {
    expect(certificateLayoutValid(defaultCertificateLayout)).toBe(true);
    expect(certificateLayoutValid({ ...defaultCertificateLayout, x: 0 })).toBe(false);
  });
  it("shrinks long names to fit without clipping", () => {
    const name = "Amina Yusuf Mohammed Abdullahi";
    const measure = (text: string, size: number) => text.length * size / 2;
    const size = fitCertificateName(name, 30, 200, measure);
    expect(measure(name, size)).toBeCloseTo(200);
    expect(size).toBeLessThan(30);
  });
});