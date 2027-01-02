import type { AndroidSymbol, SFSymbol } from "expo-symbols";

import { palette } from "./theme";

export interface AppTab {
  name: string;
  title: string;
  sf: { default: SFSymbol; selected: SFSymbol };
  md: AndroidSymbol;
  web: AndroidSymbol;
}

/** The app's four places. Records is offered only to people with a project where it is set up, Chat only to accounts. */
export const tabs: AppTab[] = [
  { name: "(forms)", title: "Forms", sf: { default: "doc.text", selected: "doc.text.fill" }, md: "description", web: "description" },
  { name: "records", title: "Records", sf: { default: "person.2", selected: "person.2.fill" }, md: "group", web: "group" },
  { name: "quizzes", title: "Quizzes", sf: { default: "checkmark.seal", selected: "checkmark.seal.fill" }, md: "quiz", web: "quiz" },
  { name: "chat", title: "Chat", sf: { default: "bubble.left.and.bubble.right", selected: "bubble.left.and.bubble.right.fill" }, md: "forum", web: "forum" },
];

export const accent = palette.light.primary;
export const accentTint = "#d6e8f7";
