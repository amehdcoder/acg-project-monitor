import { PixelRatio, Pressable, type PressableProps } from "react-native";

import { cn } from "@/lib/utils";

import { Text } from "./Text";

interface ButtonProps extends PressableProps {
  // Use tinted for secondary actions, not outline.
  variant?: "default" | "tinted" | "ghost";
  children: string;
}

// The name is always shown whole: it is centred and wraps onto a second line in a narrow button, and a button
// beside others may shrink to share the row instead of running off the screen.
const baseStyles = "min-h-[44px] items-center justify-center rounded-control px-[14px] py-3";

// A one-word name ("Clear", "Close", "Done") has nowhere to wrap, so its button never gives up width to the row:
// squeezed, the phone drops the last letter instead of wrapping. A longer name may shrink and wrap.
const oneWord = (name: string) => !/\s/.test(name.trim());
const fits = (name: string) => (oneWord(name) ? "shrink-0" : "shrink");

// A short one-word name is also given room for every letter at the phone's text size, whatever width the phone
// reports for it: a name measured a fraction too narrow lost its last letter ("Clea", "Clos").
const room = (name: string) => (oneWord(name) && name.trim().length <= 12 ? { minWidth: Math.ceil(name.trim().length * 10.5 * Math.min(PixelRatio.getFontScale(), 1.6)) + 6 } : undefined);

// Tinted pressed state stops at 18% in dark mode: the label falls under 4.5:1 on a card beyond that.
const variantStyles = {
  default: "bg-primary active:bg-primary/90",
  tinted: "bg-primary/15 active:bg-primary/20 dark:active:bg-primary/[0.18]",
  ghost: "active:bg-secondary",
};

const textVariantStyles = {
  default: "font-semibold text-primary-foreground",
  tinted: "font-semibold text-primary",
  ghost: "text-primary",
};

export function Button({ variant = "default", children, className, ...props }: ButtonProps) {
  return (
    <Pressable accessibilityRole="button" className={cn(baseStyles, fits(children), variantStyles[variant], className)} {...props}>
      {/* The name is measured with a little room to spare and never fitted letter by letter: some Android fonts
          report a width a fraction too narrow, which cut the last letter off ("Clea", "Clos"). */}
      <Text
        className={cn("px-[3px] text-center", textVariantStyles[variant])}
        style={room(children)}
        textBreakStrategy="simple"
        android_hyphenationFrequency="none"
        lineBreakStrategyIOS="standard"
        allowFontScaling
        maxFontSizeMultiplier={1.6}
      >
        {children}
      </Text>
    </Pressable>
  );
}
