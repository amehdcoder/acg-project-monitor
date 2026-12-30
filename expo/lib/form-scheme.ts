// A form drawn as its web version has one look whatever the phone is set to: the native controls inside it (date
// picker, switch) are told which appearance that look is, so their own text reads on the form's surfaces.
import { createContext, useContext } from "react";

export type FormScheme = "light" | "dark";

export const FormSchemeContext = createContext<FormScheme | null>(null);

/** The appearance of the form around this control, or null outside a form with its own look. */
export const useFormScheme = (): FormScheme | null => useContext(FormSchemeContext);
