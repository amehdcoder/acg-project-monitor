import { vars } from "nativewind";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { View } from "react-native";

import { FormSchemeContext } from "@/lib/form-scheme";
import { channels, formLook, isLight, STANDARD_LOOK, type FormLook, type FormTheme } from "@/lib/forms/look";
import { useAppColorScheme, useThemeColors } from "@/lib/theme";

const LookContext = createContext<FormLook>(STANDARD_LOOK);

/** The look of the form being filled in: the app's own, or the form's theme from the web Form Builder. */
export const useFormLook = (): FormLook => useContext(LookContext);

/** The current look for one form, in light or dark as the phone is set. */
export function useLookFor(theme: FormTheme | null | undefined): FormLook {
  const dark = useAppColorScheme() === "dark";
  return useMemo(() => formLook(theme, dark), [theme, dark]);
}

/** Colours for icons and other props inside a form: the form's own where it has a theme. */
export function useFormColors() {
  const app = useThemeColors();
  const { colors } = useFormLook();
  return useMemo(() => (colors ? { ...app, ...colors, cardForeground: colors.foreground } : app), [app, colors]);
}

/** Everything inside takes the form's colours through the app's usual colour classes. */
export function FormLookProvider({ look, children }: { look: FormLook; children: ReactNode }) {
  const style = useMemo(() => {
    const c = look.colors;
    if (!c) return null;
    return vars({
      "--background": channels(c.background),
      "--foreground": channels(c.foreground),
      "--card": channels(c.card),
      "--card-foreground": channels(c.foreground),
      "--primary": channels(c.primary),
      "--primary-foreground": channels(c.primaryForeground),
      "--border": channels(c.border),
      "--muted": channels(c.muted),
      "--muted-foreground": channels(c.mutedForeground),
      "--input": channels(c.input),
      "--secondary": channels(c.muted),
      "--secondary-foreground": channels(c.foreground),
    });
  }, [look.colors]);
  return (
    <LookContext.Provider value={look}>
      <FormSchemeContext.Provider value={look.colors ? (isLight(look.colors.background) ? "light" : "dark") : null}>
        <View style={[{ flex: 1 }, style]}>{children}</View>
      </FormSchemeContext.Provider>
    </LookContext.Provider>
  );
}
