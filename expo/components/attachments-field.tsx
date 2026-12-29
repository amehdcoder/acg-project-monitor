import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { addFiles, addPhoto, addVideo, fileChooserAvailable, forgetFiles, type FilesResult } from "@/lib/files";
import { chooserTypes, fileProblem, kindOf, offered, prettySize, type FileKind, type LocalFile } from "@/lib/files-core";
import { photosAvailable } from "@/lib/photos";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Props {
  /** The document type, said in messages: "Consent form". */
  what: string;
  /** The kinds of file this document type takes, as the web lists them. */
  rules: readonly string[] | undefined;
  limits: { maxFileBytes: number; maxFiles: number };
  value: LocalFile[];
  onChange: (files: LocalFile[]) => void;
}

const ICON: Record<FileKind, ReturnType<typeof symbolProps>> = {
  image: symbolProps("photo"),
  video: symbolProps("film", { android: "movie" }),
  audio: symbolProps("waveform"),
  document: symbolProps("doc.text"),
};

/** The files of a Documents record: as many as needed, each shown with its size and removable, kept on this phone until sent. */
export function AttachmentsField({ what, rules, limits, value, onChange }: Props) {
  const c = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const can = offered(rules);

  const add = async (pick: () => Promise<FilesResult>) => {
    setBusy(true);
    setProblem(null);
    const result = await pick();
    setBusy(false);
    if ("problem" in result) return setProblem(result.problem);
    if (!("files" in result)) return;
    const taken: LocalFile[] = [];
    for (const file of result.files) {
      const refused = fileProblem(file, rules, limits, value.length + taken.length, what);
      if (refused) {
        forgetFiles([file]);
        setProblem(refused);
      } else taken.push(file);
    }
    if (taken.length) onChange([...value, ...taken]);
  };

  const full = value.length >= limits.maxFiles;
  return (
    <View className="gap-item">
      {value.length === 0 ? (
        <View className="min-h-[96px] w-full items-center justify-center gap-inline rounded-control border border-dashed border-border bg-muted px-inset py-item">
          {busy ? <ActivityIndicator /> : <SymbolView {...symbolProps("paperclip")} size={26} tintColor={c.mutedForeground} />}
          <Text className="text-center text-[15px] text-muted-foreground">{busy ? "Preparing the file…" : "Nothing attached yet"}</Text>
        </View>
      ) : (
        <View className="overflow-hidden rounded-control border border-border">
          {value.map((file, index) => (
            <View key={file.id} className={index === 0 ? "min-h-[56px] flex-row items-center gap-item bg-background pl-inset" : "min-h-[56px] flex-row items-center gap-item border-t border-border bg-background pl-inset"}>
              <SymbolView {...ICON[kindOf(file.mime)]} size={22} tintColor={c.primary} />
              <View className="flex-1 gap-inline py-item">
                <Text className="text-[15px]" numberOfLines={2}>
                  {file.name}
                </Text>
                <Text className="text-[13px] text-muted-foreground">{prettySize(file.size)} · on this phone</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${file.name}`}
                disabled={busy}
                onPress={() => {
                  forgetFiles([file]);
                  setProblem(null);
                  onChange(value.filter((item) => item.id !== file.id));
                }}
                className="min-h-[48px] min-w-[48px] items-center justify-center active:opacity-60"
              >
                <SymbolView {...symbolProps("trash")} size={20} tintColor={c.destructive} />
              </Pressable>
            </View>
          ))}
          {busy ? (
            <View className="min-h-[48px] flex-row items-center gap-item border-t border-border px-inset">
              <ActivityIndicator />
              <Text className="flex-1 text-[15px] text-muted-foreground">Preparing the file…</Text>
            </View>
          ) : null}
        </View>
      )}
      <View className="flex-row flex-wrap gap-stack">
        {can.photo && photosAvailable ? (
          <>
            <Button variant="tinted" disabled={busy || full} onPress={() => void add(() => addPhoto("camera"))} accessibilityLabel={`Take a photo for ${what}`}>
              Take photo
            </Button>
            <Button variant="tinted" disabled={busy || full} onPress={() => void add(() => addPhoto("library"))} accessibilityLabel={`Choose a photo for ${what}`}>
              Choose photo
            </Button>
          </>
        ) : null}
        {can.video ? (
          <Button variant="tinted" disabled={busy || full} onPress={() => void add(addVideo)} accessibilityLabel={`Choose a video for ${what}`}>
            Choose video
          </Button>
        ) : null}
        {can.audio && fileChooserAvailable ? (
          <Button variant="tinted" disabled={busy || full} onPress={() => void add(() => addFiles(chooserTypes(rules, "audio")))} accessibilityLabel={`Choose audio clips for ${what}`}>
            Choose audio clips
          </Button>
        ) : null}
        {can.file && fileChooserAvailable ? (
          <Button variant="tinted" disabled={busy || full} onPress={() => void add(() => addFiles(chooserTypes(rules, "file")))} accessibilityLabel={`Choose files for ${what}`}>
            Choose files
          </Button>
        ) : null}
      </View>
      {(can.audio || can.file) && !fileChooserAvailable ? <Text className="text-[13px] text-muted-foreground">Update the app to attach audio clips and document files.</Text> : null}
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
          {problem}
        </Text>
      ) : null}
      <Text className="text-[13px] text-muted-foreground">
        {can.video && !can.photo ? "Record the video with this phone's camera first, then choose it here. " : ""}
        {can.audio && !can.photo ? "Record the clip with this phone's recorder first, then choose it here. " : ""}
        Kept on this phone and sent with the record.
      </Text>
    </View>
  );
}
