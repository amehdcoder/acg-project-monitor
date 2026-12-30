import { router, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useMemo, useRef } from "react";
import { FlatList, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { homeHeaderLeft } from "@/components/back-button";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { ProjectSwitcher } from "@/components/project-switcher";
import { ListSkeleton, LoadProblem, SavedCopyNote, StatusTag } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { listQuizzes, type ListQuizzesOutput } from "@/lib/api.gen";
import { quizDevice } from "@/lib/device";
import { useProject } from "@/lib/project";
import { inProject } from "@/lib/project-core";
import { standing } from "@/lib/quiz-core";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Quiz = ListQuizzesOutput["quizzes"][number];

function QuizRow({ quiz }: { quiz: Quiz }) {
  const c = useThemeColors();
  const tag = standing(quiz);
  const count = quiz.questionCount === 1 ? "1 question" : `${quiz.questionCount} questions`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${quiz.title}. ${tag.label}.`}
      onPress={() => router.push({ pathname: "/quiz/[id]", params: { id: quiz.id } })}
      className="min-h-[76px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:bg-muted"
    >
      <View className="h-[44px] w-[44px] items-center justify-center rounded-full bg-primary/15">
        <SymbolView {...symbolProps("checkmark.seal", { android: "quiz" })} size={24} tintColor={c.primary} />
      </View>
      <View className="flex-1 gap-stack">
        <Text className="text-[17px] font-semibold leading-[22px]">{quiz.title}</Text>
        <View className="flex-row flex-wrap items-center gap-stack">
          <StatusTag value={tag.tone} label={tag.label} />
          {quiz.questionCount > 0 ? <Text className="text-[13px] text-muted-foreground">{count}</Text> : null}
        </View>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
    </Pressable>
  );
}

/** Quizzes: the open project's published quizzes, each with the test that is open and what this account scored. */
export default function QuizzesScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { current } = useProject();
  const list = useSaved("quizzes", async () => listQuizzes(await quizDevice()));
  const quizzes = useMemo(() => (list.data?.quizzes ?? []).filter((quiz) => inProject(quiz, current)), [list.data, current]);

  // An administrator opens and closes tests at any time: read the list again whenever the tab comes back into view.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void list.refresh();
    }, [list.refresh]),
  );

  return (
    <>
      <Stack.Screen options={{ title: "Quizzes", headerLeft: homeHeaderLeft }} />
      <FlatList
        className="bg-background"
        data={list.loading || list.failed ? [] : quizzes}
        keyExtractor={(quiz) => quiz.id}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} />}
        contentContainerStyle={{
          paddingTop: Platform.OS === "ios" ? 8 : 12,
          paddingBottom: clearance + insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 8,
          flexGrow: 1,
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
        }}
        ListHeaderComponent={
          <View className="gap-item pb-item">
            <ProjectSwitcher detail="Assessments for this project" />
            {list.offline && list.data ? <SavedCopyNote /> : null}
          </View>
        }
        ListEmptyComponent={
          list.loading ? (
            <ListSkeleton rows={4} />
          ) : list.failed ? (
            <LoadProblem what="The quizzes" onRetry={() => void list.refresh()} />
          ) : (
            <EmptyState
              systemImage="checkmark.seal"
              title="No quizzes in this project yet"
              description={current ? `${current.name} has no published quiz. A quiz appears here as soon as an administrator publishes one for this project.` : "A quiz appears here as soon as an administrator publishes one for a project you belong to."}
              action={{ label: "Check again", onPress: () => void list.refresh() }}
            />
          )
        }
        renderItem={({ item }) => <QuizRow quiz={item} />}
      />
    </>
  );
}
