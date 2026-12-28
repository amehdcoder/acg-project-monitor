import { describe, expect, test } from "bun:test";

import { channels, formLook, noteColors, STANDARD_LOOK, type FormTheme } from "./look";

const colors = { background: "#f6f8fb", foreground: "#0f172a", card: "#ffffff", primary: "#2563eb", accent: "#0ea5e9", headerBg: "#0c2340", headerText: "#ffffff", border: "#e2e8f0" };
const theme: FormTheme = { density: "spacious", radius: 8, light: colors, dark: { ...colors, background: "#0b1120", primary: "#fde047" } };

describe("a form's own look", () => {
  test("a form without a theme keeps the app's look", () => {
    expect(formLook(null, false)).toBe(STANDARD_LOOK);
    expect(STANDARD_LOOK.colors).toBeNull();
  });
  test("spacing, corners and the palette for the current mode come from the form", () => {
    const light = formLook(theme, false);
    expect(light.gap).toBe(28);
    expect(light.radius).toBe(8);
    expect(light.colors?.background).toBe("#f6f8fb");
    expect(formLook(theme, true).colors?.background).toBe("#0b1120");
    expect(formLook({ ...theme, density: "compact" }, false).gap).toBe(8);
  });
  test("text on the form's main colour stays readable", () => {
    expect(formLook(theme, false).colors?.primaryForeground).toBe("#ffffff");
    expect(formLook(theme, true).colors?.primaryForeground).toBe("#0f172a");
  });
  test("colours are written the way the app's tokens are", () => {
    expect(channels("#0b6bbf")).toBe("11 107 191");
    expect(channels("#fff")).toBe("255 255 255");
  });
  test("a note keeps its colour and has a dark counterpart", () => {
    expect(noteColors("q7", false)).toEqual(noteColors("q7", false));
    expect(noteColors("q7", true)).not.toEqual(noteColors("q7", false));
  });
});
