import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Type,
  Hash,
  StickyNote,
  CircleDot,
  CheckSquare,
  ArrowUpDown,
  Calendar,
  Clock,
  CalendarClock,
  MapPin,
  Route,
  Hexagon,
  Camera,
  Mic,
  Video,
  Paperclip,
  QrCode,
  Calculator,
  Sliders,
  PenTool,
  ThumbsUp,
  Table,
  GripVertical,
  Trash2,
  Settings,
  Copy,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  GitBranch,
  Link2,
  Folder,
} from "lucide-react";
import { Question, QuestionType, QUESTION_TYPES } from "./types";
import AdvancedQuestionSettings from "./AdvancedQuestionSettings";
import QuestionGroupComponent from "./QuestionGroup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Plus } from "lucide-react";
import { useState } from "react";
import { isMdaFollowUpGroup } from "@/lib/mdaFollowUp";

const iconMap: Record<string, React.ComponentType<{ className?: string | undefined }>> = {
  text: Type,
  number: Hash,
  note: StickyNote,
  select_one: CircleDot,
  select_multiple: CheckSquare,
  rank: ArrowUpDown,
  date: Calendar,
  time: Clock,
  datetime: CalendarClock,
  geopoint: MapPin,
  geotrace: Route,
  geoshape: Hexagon,
  image: Camera,
  audio: Mic,
  video: Video,
  file: Paperclip,
  barcode: QrCode,
  calculate: Calculator,
  range: Sliders,
  signature: PenTool,
  acknowledge: ThumbsUp,
  matrix: Table,
};

interface SortableQuestionProps {
  question: Question;
  onUpdate: (question: Question) => void;
  onDelete: (id: string) => void;
  onDuplicate: (question: Question) => void;
  onSkipLogic?: ((question: Question) => void) | undefined;
  onValidation?: ((question: Question) => void) | undefined;
  /** All questions in the form (flat list across all groups) — used for cascade parent picker */
  allQuestions?: Question[] | undefined;
}

const SortableQuestion = ({
  question,
  onUpdate,
  onDelete,
  onDuplicate,
  onSkipLogic,
  onValidation,
  allQuestions = [],
}: SortableQuestionProps) => {
  const [expanded, setExpanded] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: question.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const Icon = iconMap[question.type] || Type;

  const handleLabelChange = (label: string) => {
    onUpdate({ ...question, label });
  };

  const handleRequiredChange = (required: boolean) => {
    onUpdate({ ...question, required });
  };

  const handleHintChange = (hint: string) => {
    onUpdate({ ...question, hint });
  };

  const addOption = () => {
    const newOption = {
      id: `opt-${Date.now()}`,
      label: `Option ${(question.options?.length || 0) + 1}`,
      value: `option_${(question.options?.length || 0) + 1}`,
    };
    onUpdate({
      ...question,
      options: [...(question.options || []), newOption],
    });
  };

  const slugifyValue = (s: string) => s.toLowerCase().trim().replace(/\s+/g, "_");

  const updateOption = (optionId: string, label: string) => {
    onUpdate({
      ...question,
      options: question.options?.map((opt) => {
        if (opt.id !== optionId) return opt;
        // Auto-sync the XML value from the label ONLY while it hasn't been
        // manually customised (i.e. it still matches the auto-derived slug).
        const autoValue = slugifyValue(opt.label);
        const valueIsAuto = !opt.value || opt.value === autoValue;
        return { ...opt, label, value: valueIsAuto ? slugifyValue(label) : opt.value };
      }),
    });
  };

  const updateOptionValue = (optionId: string, value: string) => {
    onUpdate({
      ...question,
      options: question.options?.map((opt) =>
        opt.id === optionId
          ? { ...opt, value: value.toLowerCase().replace(/\s+/g, "_") }
          : opt
      ),
    });
  };

  const removeOption = (optionId: string) => {
    onUpdate({
      ...question,
      options: question.options?.filter((opt) => opt.id !== optionId),
    });
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group rounded-xl border border-border bg-card transition-all ${
        isDragging ? "shadow-lg" : "hover:border-acg-gold/30 hover:shadow-soft"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 p-3 sm:p-4">
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="h-5 w-5 text-muted-foreground" />
        </div>

        <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-primary/10 shrink-0">
          <Icon className="h-5 w-5 text-primary" />
        </div>

        <div className="flex-1 min-w-0 basis-full sm:basis-0 order-3 sm:order-none">
          <Input
            value={question.label}
            onChange={(e) => handleLabelChange(e.target.value)}
            placeholder="Enter question label"
            className="border-0 bg-transparent p-0 text-base font-medium focus-visible:ring-0 w-full"
          />
          <p className="text-xs text-muted-foreground capitalize">
            {question.type.replace("_", " ")}
          </p>
        </div>

        <div className="flex items-center gap-1 ml-auto sm:opacity-0 transition-opacity sm:group-hover:opacity-100">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setExpanded(!expanded)}
            title="Edit question"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onSkipLogic?.(question)}
            title="Skip logic"
            className={question.relevant ? "text-primary" : ""}
          >
            <GitBranch className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onValidation?.(question)}
            title="Validation criteria"
            className={question.constraint ? "text-primary" : ""}
          >
            <ShieldCheck className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDuplicate(question)}
            title="Duplicate"
          >
            <Copy className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(question.id)}
            className="text-destructive hover:text-destructive"
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border p-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label htmlFor={`required-${question.id}`}>Required</Label>
              <Switch
                id={`required-${question.id}`}
                checked={question.required}
                onCheckedChange={handleRequiredChange}
              />
            </div>

            {/* Question Name (XLSForm reference name) */}
            <div className="space-y-2">
              <Label htmlFor={`name-${question.id}`}>Question Name (for references)</Label>
              <Input
                id={`name-${question.id}`}
                value={question.name || ""}
                onChange={(e) => onUpdate({ ...question, name: e.target.value.replace(/\s+/g, "_") })}
                placeholder="e.g. age, gender, location"
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Use this name in skip logic and calculations as <code className="rounded bg-muted px-1">${"{"}name{"}"}</code>
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`hint-${question.id}`}>Hint Text</Label>
              <Input
                id={`hint-${question.id}`}
                value={question.hint || ""}
                onChange={(e) => handleHintChange(e.target.value)}
                placeholder="Add a hint for respondents (supports HTML)"
              />
            </div>

            {/* Relevant (Skip Logic) expression */}
            <div className="space-y-2">
              <Label htmlFor={`relevant-${question.id}`}>Skip Logic (relevant)</Label>
              <Input
                id={`relevant-${question.id}`}
                value={question.relevant || ""}
                onChange={(e) => onUpdate({ ...question, relevant: e.target.value })}
                placeholder="e.g. ${gender} = 'female'"
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Show this question only when the condition is true. Use <code className="rounded bg-muted px-1">${"{"}name{"}"}</code> to reference other questions.
              </p>
            </div>

            {/* Calculate expression */}
            {question.type === "calculate" && (
              <div className="space-y-2">
                <Label htmlFor={`calc-${question.id}`}>Calculation Expression</Label>
                <Input
                  id={`calc-${question.id}`}
                  value={question.calculation || ""}
                  onChange={(e) => onUpdate({ ...question, calculation: e.target.value })}
                  placeholder="e.g. ${age} + ${weight} or ${gps_location}"
                  className="font-mono text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Supports <code className="rounded bg-muted px-1">${"{"}name{"}"}</code> references to text, number, and GPS questions. Math expressions like <code className="rounded bg-muted px-1">${"{"}a{"}"} + ${"{"}b{"}"}</code> are auto-evaluated.
                </p>
              </div>
            )}

            {(question.type === "select_one" ||
              question.type === "select_multiple" ||
              question.type === "rank") && (
              <div className="space-y-2">
                <Label>Options</Label>
                <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 px-1">
                  <span className="text-xs font-medium text-muted-foreground">Label (shown to user)</span>
                  <span className="text-xs font-medium text-muted-foreground">XML value (used in skip logic)</span>
                  <span />
                </div>
                <div className="space-y-2">
                  {question.options?.map((option) => (
                    <div key={option.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                      <Input
                        value={option.label}
                        onChange={(e) => updateOption(option.id, e.target.value)}
                        placeholder="Option label"
                      />
                      <Input
                        value={option.value}
                        onChange={(e) => updateOptionValue(option.id, e.target.value)}
                        placeholder="xml_value"
                        className="font-mono text-sm"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeOption(option.id)}
                        className="shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={addOption}
                    className="w-full"
                  >
                    Add Option
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  The XML value defaults from the label (lowercase, spaces become underscores) but can be overwritten. Skip-logic formulas reference this value, e.g. <code className="rounded bg-muted px-1">${"{"}name{"}"} = 'yes'</code>.
                </p>


                {/* Choice filter (raw ODK expression — legacy / XLSForm import) */}
                <div className="space-y-2 pt-2">
                  <Label htmlFor={`choiceFilter-${question.id}`}>Choice Filter (XLSForm)</Label>
                  <Input
                    id={`choiceFilter-${question.id}`}
                    value={question.choiceFilter || ""}
                    onChange={(e) => onUpdate({ ...question, choiceFilter: e.target.value })}
                    placeholder="e.g. state=${state}"
                    className="font-mono text-sm"
                  />
                  <p className="text-xs text-muted-foreground">Advanced: raw ODK choice_filter expression. Use the Cascade section below for a guided setup.</p>
                </div>

                {/* ─── CASCADE / DEPENDENT DROPDOWN SECTION ─── */}
                {question.type === "select_one" || question.type === "select_multiple" ? (
                  <div className="mt-4 rounded-lg border border-primary/20 bg-primary/[0.03] p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Link2 className="h-4 w-4 text-primary" />
                        <span className="text-sm font-semibold text-primary">Cascade / Dependent Select</span>
                        {question.cascadeParentId && (
                          <Badge variant="secondary" className="text-xs">Active</Badge>
                        )}
                      </div>
                      <Switch
                        id={`cascade-toggle-${question.id}`}
                        checked={!!question.cascadeParentId}
                        onCheckedChange={(enabled) => {
                          if (!enabled) {
                            // Clear cascade config and parentValue tags from all options
                            onUpdate({
                              ...question,
                              cascadeParentId: undefined,
                              options: question.options?.map(opt => ({ ...opt, parentValue: undefined })),
                            });
                          } else {
                            // Enable — just set a placeholder; user must pick parent below
                            onUpdate({ ...question, cascadeParentId: "" });
                          }
                        }}
                      />
                    </div>

                    {question.cascadeParentId !== undefined && (
                      <>
                        <p className="text-xs text-muted-foreground">
                          Choose a parent question, then tag each option of this question to the parent answer it should appear under.
                        </p>

                        {/* Parent question picker */}
                        <div className="space-y-1">
                          <Label className="text-xs">Parent Question</Label>
                          <Select
                            value={question.cascadeParentId || ""}
                            onValueChange={(val) => {
                              // Changing parent clears all parentValue tags
                              onUpdate({
                                ...question,
                                cascadeParentId: val,
                                options: question.options?.map(opt => ({ ...opt, parentValue: undefined })),
                              });
                            }}
                          >
                            <SelectTrigger className="text-sm">
                              <SelectValue placeholder="Select a parent question…" />
                            </SelectTrigger>
                            <SelectContent>
                              {allQuestions
                                .filter(q =>
                                  q.id !== question.id &&
                                  q.type === "select_one" &&
                                  (q.options?.length ?? 0) > 0
                                )
                                .map(q => (
                                  <SelectItem key={q.id} value={q.id}>
                                    {q.label || q.name || q.id}
                                  </SelectItem>
                                ))
                              }
                              {allQuestions.filter(q => q.id !== question.id && q.type === "select_one").length === 0 && (
                                <div className="px-3 py-2 text-xs text-muted-foreground">
                                  No upstream Select One questions found.
                                </div>
                              )}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Per-option parent-answer tagger */}
                        {question.cascadeParentId && (() => {
                          const parentQ = allQuestions.find(q => q.id === question.cascadeParentId);
                          if (!parentQ) return null;
                          return (
                            <div className="space-y-2">
                              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 text-xs font-medium text-muted-foreground border-b border-border pb-1">
                                <span>Child Option</span>
                                <span className="text-center">→</span>
                                <span>Show when parent =</span>
                              </div>
                              {(question.options || []).map(opt => (
                                <div key={opt.id} className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
                                  <span className="text-sm truncate" title={opt.label}>{opt.label || <span className="text-muted-foreground italic">Untitled</span>}</span>
                                  <span className="text-center text-xs text-muted-foreground">→</span>
                                  <Select
                                    value={opt.parentValue || "__any__"}
                                    onValueChange={(pv) => {
                                      const next = pv === "__any__" ? undefined : pv;
                                      onUpdate({
                                        ...question,
                                        options: question.options?.map(o =>
                                          o.id === opt.id ? { ...o, parentValue: next } : o
                                        ),
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="h-7 text-xs">
                                      <SelectValue placeholder="Any / unset" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="__any__">Any / unset</SelectItem>
                                      {(parentQ.options || []).map(pOpt => (
                                        <SelectItem key={pOpt.id} value={pOpt.value}>
                                          {pOpt.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              ))}
                              <p className="text-xs text-muted-foreground pt-1">
                                Options tagged <span className="font-medium">"Any / unset"</span> always appear regardless of the parent answer.
                              </p>
                            </div>
                          );
                        })()}
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            )}

            {(question.type === "number" || question.type === "range") && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Min Value</Label>
                  <Input
                    type="number"
                    value={question.validation?.min || ""}
                    onChange={(e) =>
                      onUpdate({
                        ...question,
                        validation: {
                          ...question.validation,
                          min: Number(e.target.value),
                        },
                      })
                    }
                    placeholder="Min"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Max Value</Label>
                  <Input
                    type="number"
                    value={question.validation?.max || ""}
                    onChange={(e) =>
                      onUpdate({
                        ...question,
                        validation: {
                          ...question.validation,
                          max: Number(e.target.value),
                        },
                      })
                    }
                    placeholder="Max"
                  />
                </div>
              </div>
            )}

            {(question.type === "date" || question.type === "datetime") && (
              <div className="space-y-2">
                <Label htmlFor={`dateFormat-${question.id}`}>Date Format</Label>
                <Select
                  value={question.dateFormat || "YYYY-MM-DD"}
                  onValueChange={(val) =>
                    onUpdate({ ...question, dateFormat: val as Question["dateFormat"] })
                  }
                >
                  <SelectTrigger id={`dateFormat-${question.id}`}>
                    <SelectValue placeholder="Choose a format" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (ISO) — 2025-12-31</SelectItem>
                    <SelectItem value="DD/MM/YYYY">DD/MM/YYYY — 31/12/2025</SelectItem>
                    <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (US) — 12/31/2025</SelectItem>
                    <SelectItem value="DD-MM-YYYY">DD-MM-YYYY — 31-12-2025</SelectItem>
                    <SelectItem value="DD.MM.YYYY">DD.MM.YYYY (EU) — 31.12.2025</SelectItem>
                    <SelectItem value="DD MMM YYYY">DD MMM YYYY — 31 Dec 2025</SelectItem>
                    <SelectItem value="MMM DD, YYYY">MMM DD, YYYY — Dec 31, 2025</SelectItem>
                    <SelectItem value="DD MMMM YYYY">DD MMMM YYYY — 31 December 2025</SelectItem>
                    <SelectItem value="MMMM DD, YYYY">MMMM DD, YYYY — December 31, 2025</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Controls how the date appears to respondents. Stored values stay ISO for sync &amp; export.
                </p>
              </div>
            )}

            {/* Per-type advanced settings (text masks, number units, GPS accuracy, media compression, etc.) */}
            <AdvancedQuestionSettings question={question} onUpdate={onUpdate} />
          </div>
        </div>
      )}
    </div>
  );
};

// Droppable zone inside each group for cross-container drag-and-drop
const GroupDropZone = ({ groupId, children }: { groupId: string; children: React.ReactNode }) => {
  const { setNodeRef, isOver } = useDroppable({ id: `group-drop-${groupId}` });
  return (
    <div
      ref={setNodeRef}
      className={`min-h-[40px] rounded-lg transition-colors ${isOver ? "bg-primary/10 ring-2 ring-primary/30" : ""}`}
    >
      {children}
    </div>
  );
};

interface FormCanvasProps {
  questions: Question[];
  onQuestionsChange: (questions: Question[]) => void;
  onOpenSkipLogic?: ((question: Question) => void) | undefined;
  onOpenValidation?: ((question: Question) => void) | undefined;
  groups?: import("./types").FormGroup[] | undefined;
  onGroupsChange?: ((groups: import("./types").FormGroup[]) => void) | undefined;
  onOpenGroupSkipLogic?: ((group: import("./types").FormGroup) => void) | undefined;
  onOpenGroupValidation?: ((group: import("./types").FormGroup) => void) | undefined;
  onOpenFollowUpLink?: ((group: import("./types").FormGroup) => void) | undefined;
  /** When case management is enabled, groups represent beautiful follow-up modules */
  caseManagementEnabled?: boolean | undefined;
  /** When true (MDA checklist), show the follow-up linking control on follow-up groups. */
  isMdaChecklist?: boolean | undefined;
  /** Explicit role gate for MDA follow-up builder buttons. */
  canBuildMdaFollowUps?: boolean | undefined;
}

const FormCanvas = ({ questions, onQuestionsChange, onOpenSkipLogic, onOpenValidation, groups = [], onGroupsChange, onOpenGroupSkipLogic, onOpenGroupValidation, onOpenFollowUpLink, caseManagementEnabled = false, isMdaChecklist = false, canBuildMdaFollowUps = false }: FormCanvasProps) => {
  // Flat list of ALL questions (grouped + ungrouped) — fed to SortableQuestion
  // so the cascade parent-picker can see every select_one question in the form.
  const allQuestions: Question[] = [
    ...groups.flatMap(g => g.questions),
    ...questions,
  ];
  const { setNodeRef, isOver } = useDroppable({
    id: "form-canvas",
  });

  const handleUpdate = (updatedQuestion: Question) => {
    // Check if question is in a group
    const groupIdx = groups.findIndex(g => g.questions.some(q => q.id === updatedQuestion.id));
    if (groupIdx >= 0 && onGroupsChange) {
      const updatedGroups = groups.map((g, i) => i === groupIdx ? {
        ...g,
        questions: g.questions.map(q => q.id === updatedQuestion.id ? updatedQuestion : q),
      } : g);
      onGroupsChange(updatedGroups);
    } else {
      onQuestionsChange(
        questions.map((q) => (q.id === updatedQuestion.id ? updatedQuestion : q))
      );
    }
  };

  const handleDelete = (id: string) => {
    // Check if question is in a group
    const groupIdx = groups.findIndex(g => g.questions.some(q => q.id === id));
    if (groupIdx >= 0 && onGroupsChange) {
      const updatedGroups = groups.map((g, i) => i === groupIdx ? {
        ...g,
        questions: g.questions.filter(q => q.id !== id),
      } : g);
      onGroupsChange(updatedGroups);
    } else {
      onQuestionsChange(questions.filter((q) => q.id !== id));
    }
  };

  const handleDuplicate = (question: Question) => {
    const newQuestion = {
      ...question,
      id: `q-${Date.now()}`,
      label: `${question.label} (copy)`,
    };
    // Check if in a group
    const groupIdx = groups.findIndex(g => g.questions.some(q => q.id === question.id));
    if (groupIdx >= 0 && onGroupsChange) {
      const g = groups[groupIdx];
      const qIdx = g!.questions.findIndex(q => q.id === question.id);
      const newQs = [...g!.questions];
      newQs.splice(qIdx + 1, 0, newQuestion);
      const updatedGroups = groups.map((gr, i) => i === groupIdx ? { ...gr, questions: newQs } : gr);
      onGroupsChange(updatedGroups);
    } else {
      const index = questions.findIndex((q) => q.id === question.id);
      const newQuestions = [...questions];
      newQuestions.splice(index + 1, 0, newQuestion);
      onQuestionsChange(newQuestions);
    }
  };

  const handleMoveToGroup = (questionId: string, groupId: string) => {
    if (!onGroupsChange) return;
    const question = questions.find(q => q.id === questionId);
    if (!question) return;
    // Remove from ungrouped
    onQuestionsChange(questions.filter(q => q.id !== questionId));
    // Add to group
    const updatedGroups = groups.map(g => g.id === groupId ? {
      ...g,
      questions: [...g.questions, question],
    } : g);
    onGroupsChange(updatedGroups);
  };

  const handleRemoveFromGroup = (questionId: string, groupId: string) => {
    if (!onGroupsChange) return;
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    const question = group.questions.find(q => q.id === questionId);
    if (!question) return;
    // Remove from group
    const updatedGroups = groups.map(g => g.id === groupId ? {
      ...g,
      questions: g.questions.filter(q => q.id !== questionId),
    } : g);
    onGroupsChange(updatedGroups);
    // Add to ungrouped
    onQuestionsChange([...questions, question]);
  };

  const handleUngroupGroup = (groupId: string) => {
    if (!onGroupsChange) return;
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    // Move all questions back to ungrouped, then remove the (now empty) group
    onQuestionsChange([...questions, ...group.questions]);
    onGroupsChange(groups.filter(g => g.id !== groupId));
  };

  const handleDeleteGroup = (groupId: string) => {
    if (!onGroupsChange) return;
    // Remove the group and all its questions entirely
    onGroupsChange(groups.filter(g => g.id !== groupId));
  };

  const handleDuplicateGroup = (group: import("./types").FormGroup) => {
    if (!onGroupsChange) return;
    const newGroupId = `group-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const duplicatedQuestions = group.questions.map(q => ({
      ...q,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      options: q.options?.map(opt => ({
        ...opt,
        id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
    }));
    const newGroup: import("./types").FormGroup = {
      ...group,
      id: newGroupId,
      label: `${group.label} (copy)`,
      questions: duplicatedQuestions,
    };
    const groupIndex = groups.findIndex(g => g.id === group.id);
    const newGroups = [...groups];
    newGroups.splice(groupIndex + 1, 0, newGroup);
    onGroupsChange(newGroups);
  };

  const handleUpdateGroup = (updatedGroup: import("./types").FormGroup) => {
    if (!onGroupsChange) return;
    onGroupsChange(groups.map(g => g.id === updatedGroup.id ? updatedGroup : g));
  };

  const handleAddQuestionToGroup = (groupId: string, type: QuestionType) => {
    if (!onGroupsChange) return;
    const typeInfo = QUESTION_TYPES.find(qt => qt.type === type);
    const newQuestion: Question = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      label: `New ${typeInfo?.label || type} Question`,
      required: false,
      options: (type === "select_one" || type === "select_multiple" || type === "rank")
        ? [
            { id: `opt-${Date.now()}-1`, label: "Option 1", value: "option_1" },
            { id: `opt-${Date.now()}-2`, label: "Option 2", value: "option_2" },
          ]
        : undefined,
    };
    const updatedGroups = groups.map(g =>
      g.id === groupId ? { ...g, questions: [...g.questions, newQuestion] } : g
    );
    onGroupsChange(updatedGroups);
  };

  const hasContent = questions.length > 0 || groups.length > 0;

  return (
    <ScrollArea className="flex-1 h-full">
      <div
        ref={setNodeRef}
        className={`min-h-[400px] sm:min-h-[600px] p-3 sm:p-6 transition-colors ${
          isOver ? "bg-acg-gold/5" : ""
        }`}
      >
        {!hasContent ? (
          <div className="flex h-[500px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-border">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <Type className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="font-display text-lg font-semibold text-foreground">
                Start Building Your Form
              </h3>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                Drag question types from the left panel and drop them here to
                build your form
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Follow-up modules banner (case management) */}
            {caseManagementEnabled && groups.length > 0 && (
              <div className="rounded-xl border border-accent/30 bg-accent/5 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Folder className="h-4 w-4 text-primary" />
                  Follow-up Modules
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Each group below becomes a follow-up visit completed later from the case record — they are not part of the main registration form.
                </p>
              </div>
            )}
            {/* Render Groups */}
            {groups.map((group, groupIndex) => (
              <QuestionGroupComponent
                key={group.id}
                group={group}
                followUpMode={caseManagementEnabled}
                onUpdate={handleUpdateGroup}
                onDelete={handleDeleteGroup}
                onDuplicate={handleDuplicateGroup}
                onUngroup={(g) => handleUngroupGroup(g.id)}
                onSkipLogic={onOpenGroupSkipLogic}
                onValidation={onOpenGroupValidation}
                onFollowUpLink={onOpenFollowUpLink}
                isFollowUpGroup={isMdaChecklist && isMdaFollowUpGroup(group)}
                canBuildMdaFollowUps={canBuildMdaFollowUps}
                onMoveUp={() => {
                  if (onGroupsChange && groupIndex > 0) {
                    const newGroups = [...groups];
                    [newGroups[groupIndex - 1], newGroups[groupIndex]] = [newGroups[groupIndex]!, newGroups[groupIndex - 1]!];
                    onGroupsChange(newGroups);
                  }
                }}
                onMoveDown={() => {
                  if (onGroupsChange && groupIndex < groups.length - 1) {
                    const newGroups = [...groups];
                    [newGroups[groupIndex], newGroups[groupIndex + 1]] = [newGroups[groupIndex + 1]!, newGroups[groupIndex]!];
                    onGroupsChange(newGroups);
                  }
                }}
                isFirst={groupIndex === 0}
                isLast={groupIndex === groups.length - 1}
              >
                <GroupDropZone groupId={group.id}>
                  {group.questions.length === 0 ? (
                    <div className="rounded-lg border-2 border-dashed border-border/50 p-6 text-center">
                      <p className="text-sm text-muted-foreground">
                        No questions yet. Drag questions here or add below.
                      </p>
                    </div>
                  ) : (
                    <SortableContext
                      items={group.questions.map(q => q.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-3">
                        {group.questions.map((question) => (
                          <div key={question.id} className="relative">
                            <SortableQuestion
                              question={question}
                              onUpdate={handleUpdate}
                              onDelete={handleDelete}
                              onDuplicate={handleDuplicate}
                              onSkipLogic={onOpenSkipLogic}
                              onValidation={onOpenValidation}
                              allQuestions={allQuestions}
                            />
                            <button
                              onClick={() => handleRemoveFromGroup(question.id, group.id)}
                              className="absolute -right-2 -top-2 z-10 h-6 w-6 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-xs hover:bg-destructive/90 shadow-xs"
                              title="Remove from group"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    </SortableContext>
                  )}
                </GroupDropZone>

                {/* Add Question to Group button */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full mt-2 border-dashed border-primary/40 text-primary hover:bg-primary/5 gap-2">
                      <Plus className="h-4 w-4" />
                      Add Question to Group
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56 max-h-[400px] overflow-y-auto" align="center">
                    {(() => {
                      const categories = [...new Set(QUESTION_TYPES.map(qt => qt.category))];
                      return categories.map((cat) => (
                        <div key={cat}>
                          <DropdownMenuLabel className="text-xs text-muted-foreground">{cat}</DropdownMenuLabel>
                          {QUESTION_TYPES.filter(qt => qt.category === cat).map(qt => {
                            const Icon = iconMap[qt.type] || Type;
                            return (
                              <DropdownMenuItem
                                key={qt.type}
                                onClick={() => handleAddQuestionToGroup(group.id, qt.type)}
                                className="gap-2 cursor-pointer"
                              >
                                <Icon className="h-4 w-4 text-primary" />
                                {qt.label}
                              </DropdownMenuItem>
                            );
                          })}
                          <DropdownMenuSeparator />
                        </div>
                      ));
                    })()}
                  </DropdownMenuContent>
                </DropdownMenu>
              </QuestionGroupComponent>
            ))}

            {/* Ungrouped Questions */}
            {questions.length > 0 && (
              <>
                {(groups.length > 0 || caseManagementEnabled) && (
                  <div className="flex items-center gap-2 pt-2">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-xs text-muted-foreground font-medium">
                      {caseManagementEnabled ? "Registration Questions (main form)" : "Ungrouped Questions"}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                )}
                <SortableContext
                  items={questions.map((q) => q.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-3">
                    {questions.map((question) => (
                      <div key={question.id} className="relative">
                        <SortableQuestion
                          question={question}
                          onUpdate={handleUpdate}
                          onDelete={handleDelete}
                          onDuplicate={handleDuplicate}
                          onSkipLogic={onOpenSkipLogic}
                          onValidation={onOpenValidation}
                          allQuestions={allQuestions}
                        />
                        {groups.length > 0 && (
                          <div className="mt-1 flex gap-1 flex-wrap">
                            {groups.map(g => (
                              <button
                                key={g.id}
                                onClick={() => handleMoveToGroup(question.id, g.id)}
                                className="text-[10px] px-2 py-0.5 rounded-full border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
                              >
                                → {g.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </SortableContext>
              </>
            )}
          </div>
        )}
      </div>
    </ScrollArea>
  );
};

export default FormCanvas;
