import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

/** Rows in the shape of a list while it loads. */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" className="gap-inset px-margin pt-inset">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="gap-stack">
          <View className="h-[18px] rounded-control bg-muted" style={{ width: `${70 - (i % 3) * 12}%` }} />
          <View className="h-[14px] rounded-control bg-muted" style={{ width: `${45 - (i % 2) * 10}%` }} />
        </View>
      ))}
    </View>
  );
}

/** A read that failed with nothing saved to show. */
export function LoadProblem({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <View className="items-center gap-item px-margin py-pause">
      <Text className="text-center text-[17px]">{what} could not be loaded.</Text>
      <Text className="text-center text-[15px] text-muted-foreground">Check your connection and try again.</Text>
      <Button variant="tinted" onPress={onRetry}>
        Try again
      </Button>
    </View>
  );
}

/** Shown above a list that is a saved copy because the phone has no signal. */
export function SavedCopyNote() {
  return (
    <Text accessibilityLiveRegion="polite" className="px-margin pb-stack text-[13px] text-muted-foreground">
      No connection. Showing the copy saved on this phone.
    </Text>
  );
}

const TONES: Record<string, string> = {
  active: "bg-primary/15 text-primary",
  on_track: "bg-primary/15 text-primary",
  done: "bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200",
  due: "bg-accent text-accent-foreground",
  on_hold: "bg-accent text-accent-foreground",
  overdue: "bg-destructive/15 text-destructive",
  at_risk: "bg-destructive/15 text-destructive",
  deceased: "bg-destructive/15 text-destructive",
};

/** A status word as the project names it, tinted by what it means. */
export function StatusTag({ value, label: given }: { value: string; label?: string }) {
  const label = given ?? value.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
  const tone = TONES[value] ?? "bg-muted text-muted-foreground";
  // A tone is its fill classes, then its text classes.
  const at = tone.indexOf(" text-");
  const fill = tone.slice(0, at);
  const ink = tone.slice(at + 1);
  return (
    <View className={`self-start rounded-control px-stack py-inline ${fill}`}>
      <Text className={`text-[13px] font-semibold ${ink}`}>{label}</Text>
    </View>
  );
}
