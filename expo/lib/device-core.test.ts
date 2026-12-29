import { describe, expect, test } from "bun:test";

import { collectorNameValid, deviceAccountId, homeOf, isDeviceAccount, joinFormProblem, parseProjectQr } from "./device-core";

describe("reading a project QR code", () => {
  test("the web's join address gives the code and the PIN", () => {
    expect(parseProjectQr("https://www.amehnities.org/join?code=k7m2qp&pin=4821")).toEqual({ code: "K7M2QP", pin: "4821" });
    expect(parseProjectQr("https://handscollect.lovable.app/join?code=K7M2QP")).toEqual({ code: "K7M2QP" });
  });
  test("a bare code is accepted", () => {
    expect(parseProjectQr("  k7m2qp ")).toEqual({ code: "K7M2QP" });
  });
  test("any other address or text is not a project code", () => {
    expect(parseProjectQr("https://example.com/other?code=K7M2QP")).toBeNull();
    expect(parseProjectQr("https://example.com/join")).toBeNull();
    expect(parseProjectQr("https://example.com/join?code=a b")).toBeNull();
    expect(parseProjectQr("AMH/2026/0001")).toBeNull();
    expect(parseProjectQr("abc")).toBeNull();
  });
});

describe("joining", () => {
  test("a collector or device name is required, up to 120 characters", () => {
    expect(collectorNameValid("  ")).toBe(false);
    expect(collectorNameValid("Aisha — Kaugama 3")).toBe(true);
    expect(collectorNameValid("x".repeat(121))).toBe(false);
  });
  test("the form names what is missing", () => {
    expect(joinFormProblem("", "Aisha")).toContain("project code");
    expect(joinFormProblem("K7", "Aisha")).toContain("at least four");
    expect(joinFormProblem("K7M2QP", " ")).toContain("name");
    expect(joinFormProblem("K7M2QP", "Aisha")).toBeNull();
  });
  test("saved work is kept per joined project", () => {
    expect(deviceAccountId("ABCDEF00-0000-4000-8000-000000000001")).toBe("device:abcdef00-0000-4000-8000-000000000001");
    expect(isDeviceAccount(deviceAccountId("a"))).toBe(true);
    expect(isDeviceAccount("0b0e3f6a-1111-4222-8333-444444444444")).toBe(false);
  });
  test("a joined project shows forms only", () => {
    const home = homeOf({ project: { id: "p1", name: "Kano MDA" }, label: "Aisha", forms: [{}, {}], microplan: {} });
    expect(home.user).toEqual({ name: "Aisha", email: null, active: true, approved: true });
    expect(home.projects).toEqual([{ id: "p1", name: "Kano MDA", formCount: 3, recordsEnabled: false, recordsTitle: null }]);
  });
});
