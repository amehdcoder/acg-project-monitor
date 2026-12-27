import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { isSupported, type FormOption, type FormQuestion, plainText } from "@/lib/forms/logic";
import { capturePosition, describePosition, type Position } from "@/lib/location";

import { ChoiceField } from "./ChoiceField";

interface Props {
  question: FormQuestion;
  /** The choices on offer now; a cascading choice narrows them to its parent's answer. */
  options: FormOption[];
  value: unknown;
  onChange: (value: unknown) => void;
  problem?: string | undefined;
}

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const toTime = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;

function fromDay(value: unknown): Date | null {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

function fromTime(value: unknown): Date | null {
  const match = typeof value === "string" ? /^(\d{1,2}):(\d{2})/.exec(value) : null;
  if (!match) return null;
  const date = new Date();
  date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return date;
}

function isPosition(value: unknown): value is Position {
  return !!value && typeof value === "object" && typeof (value as Position).lat === "number" && typeof (value as Position).lng === "number";
}

function LocationInput({ value, onChange }: { value: unknown; onChange: (value: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const capture = async () => {
    setBusy(true);
    setProblem(null);
    const result = await capturePosition();
    setBusy(false);
    if ("position" in result) onChange(result.position);
    else setProblem(result.problem);
  };
  return (
    <View className="gap-stack">
      {isPosition(value) ? <Text className="text-[17px]">{describePosition(value)}</Text> : null}
      {problem ? <Text className="text-[15px] text-destructive">{problem}</Text> : null}
      <View className="flex-row items-center gap-item">
        <Button variant="tinted" disabled={busy} onPress={capture}>
          {isPosition(value) ? "Capture again" : "Capture my location"}
        </Button>
        {busy ? <ActivityIndicator /> : null}
      </View>
    </View>
  );
}

function Answer({ question, options, value, onChange }: Props) {
  if (!isSupported(question)) {
    return (
      <Text className="text-[15px] text-muted-foreground">
        This answer cannot be captured in the mobile app yet. You can send the form without it.
      </Text>
    );
  }
  switch (question.type) {
    case "select_one":
    case "select_multiple":
      // A place question whose list is kept by the web app has no choices stored with it: it is typed here.
      if (question.options.length === 0) {
        return <Input value={typeof value === "string" ? value : ""} onChangeText={onChange} placeholder="Type the name" autoCorrect={false} accessibilityLabel={question.label} />;
      }
      return <ChoiceField label={question.label} options={options} multiple={question.type === "select_multiple"} value={value} onChange={onChange} />;
    case "number":
    case "range": {
      const limits =
        question.min !== null && question.max !== null
          ? `${question.min} to ${question.max}`
          : question.min !== null
            ? `${question.min} or more`
            : question.max !== null
              ? `${question.max} or less`
              : "";
      return (
        <View className="flex-row items-center gap-item">
          <Input
            className="flex-1"
            value={value === undefined || value === null ? "" : String(value)}
            // Typed text is kept as typed; the rules read "4,5" and "4.5" alike.
            onChangeText={(text) => onChange(text.replace(",", "."))}
            keyboardType={question.wholeNumber ? "number-pad" : "decimal-pad"}
            placeholder={limits}
            accessibilityLabel={question.label}
          />
          {question.unit ? <Text className="text-[17px] text-muted-foreground">{question.unit}</Text> : null}
        </View>
      );
    }
    case "date":
    case "datetime": {
      const date = fromDay(value);
      if (!date) {
        return (
          <View className="flex-row">
            <Button variant="tinted" onPress={() => onChange(toDay(new Date()))}>
              Choose a date
            </Button>
          </View>
        );
      }
      return (
        <View className="gap-stack">
          <DateField label="Date" value={date} onChange={(next) => onChange(toDay(next))} />
          {question.required ? null : (
            <View className="flex-row">
              <Button variant="ghost" onPress={() => onChange("")}>
                Clear date
              </Button>
            </View>
          )}
        </View>
      );
    }
    case "time": {
      const time = fromTime(value);
      if (!time) {
        return (
          <View className="flex-row">
            <Button variant="tinted" onPress={() => onChange(toTime(new Date()))}>
              Choose a time
            </Button>
          </View>
        );
      }
      return <DateField label="Time" mode="time" value={time} onChange={(next) => onChange(toTime(next))} />;
    }
    case "acknowledge":
      return <Toggle label="I acknowledge" value={value === true} onChange={onChange} />;
    case "geopoint":
      return <LocationInput value={value} onChange={onChange} />;
    default: {
      const phone = /phone|mobile|telephone/i.test(question.name ?? "");
      return (
        <Input
          value={typeof value === "string" ? value : value === undefined || value === null ? "" : String(value)}
          onChangeText={onChange}
          // Short answers stay on one line; anything that is not a plain text question gets room to write.
          multiline={question.type !== "text"}
          keyboardType={phone ? "phone-pad" : "default"}
          textContentType={phone ? "telephoneNumber" : "none"}
          placeholder="Your answer"
          accessibilityLabel={question.label}
        />
      );
    }
  }
}

export function QuestionField(props: Props) {
  const { question, problem } = props;
  if (question.type === "note") {
    return (
      <View className="gap-inline rounded-control bg-card px-inset py-item">
        <Text className="text-[17px]">{plainText(question.label)}</Text>
        {question.hint ? <Text className="text-[15px] text-muted-foreground">{plainText(question.hint)}</Text> : null}
      </View>
    );
  }
  return (
    <View className="gap-stack">
      <View className="gap-inline">
        <Text className="text-[17px] font-semibold">
          {plainText(question.label)}
          {question.required ? <Text className="text-[17px] font-semibold text-primary"> *</Text> : null}
        </Text>
        {question.hint ? <Text className="text-[15px] text-muted-foreground">{plainText(question.hint)}</Text> : null}
      </View>
      <Answer {...props} />
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}
