import { useState } from "react";
import { Question, FormGroup } from "./types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { 
  ChevronDown, 
  ChevronUp, 
  Folder, 
  Trash2, 
  GripVertical, 
  Repeat,
  GitBranch,
  Link2,
  ShieldCheck,
  ArrowUp,
  ArrowDown,
  Copy,
  Ungroup,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { getFollowUpIcon } from "@/components/FormFiller/followUpIcons";

interface QuestionGroupProps {
  group: FormGroup;
  onUpdate: (group: FormGroup) => void;
  onDelete: (groupId: string) => void;
  onDuplicate?: ((group: FormGroup) => void) | undefined;
  onUngroup?: ((group: FormGroup) => void) | undefined;
  onSkipLogic?: ((group: FormGroup) => void) | undefined;
  onValidation?: ((group: FormGroup) => void) | undefined;
  onFollowUpLink?: ((group: FormGroup) => void) | undefined;
  /** When true, show the MDA follow-up linking control for this group. */
  isFollowUpGroup?: boolean | undefined;
  /** Explicit role gate: Systems Admin, Super Admin, Owner, and Co-owner only. */
  canBuildMdaFollowUps?: boolean | undefined;
  onMoveUp?: (() => void) | undefined;
  onMoveDown?: (() => void) | undefined;
  isFirst?: boolean | undefined;
  isLast?: boolean | undefined;
  /** When true the group is treated as a beautiful follow-up module (case management) */
  followUpMode?: boolean | undefined;
  children: React.ReactNode;
}

const QuestionGroupComponent = ({
  group,
  onUpdate,
  onDelete,
  onDuplicate,
  onUngroup,
  onSkipLogic,
  onValidation,
  onFollowUpLink,
  isFollowUpGroup = false,
  canBuildMdaFollowUps = false,
  onMoveUp,
  onMoveDown,
  isFirst = false,
  isLast = false,
  followUpMode = false,
  children,
}: QuestionGroupProps) => {
  const [isOpen, setIsOpen] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [draftLabel, setDraftLabel] = useState(group.label);
  const FollowUpIcon = followUpMode ? getFollowUpIcon(group.label, group.name) : Folder;

  const startEditName = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraftLabel(group.label);
    setEditingName(true);
  };
  const saveName = () => {
    const next = draftLabel.trim();
    if (next && next !== group.label) onUpdate({ ...group, label: next });
    setEditingName(false);
  };
  const cancelName = () => {
    setDraftLabel(group.label);
    setEditingName(false);
  };

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <div
        className={`overflow-hidden rounded-xl border ${
          followUpMode
            ? "border-accent/40 bg-gradient-to-br from-accent/10 via-primary/5 to-transparent shadow-soft"
            : "border-primary/30 bg-primary/5"
        }`}
      >
        <CollapsibleTrigger asChild>
          <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-primary/10 transition-colors">
            <div className="flex items-center gap-3">
              <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                  followUpMode
                    ? "bg-gradient-to-br from-primary/25 to-accent/25 text-primary ring-1 ring-accent/30"
                    : "bg-primary/20"
                }`}
              >
                <FollowUpIcon className="h-5 w-5 text-primary" />
              </div>
              <div>
                {editingName ? (
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <Input
                      autoFocus
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); saveName(); }
                        if (e.key === "Escape") { e.preventDefault(); cancelName(); }
                      }}
                      className="h-8 w-56 max-w-[60vw]"
                      placeholder="Group name"
                    />
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-green-600" title="Save name" onClick={(e) => { e.stopPropagation(); saveName(); }}>
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" title="Cancel" onClick={(e) => { e.stopPropagation(); cancelName(); }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-medium text-foreground">{group.label}</h3>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" title="Rename group" onClick={startEditName}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {followUpMode && (
                    <span className="flex items-center gap-1 font-medium text-accent-foreground/80">
                      <Repeat className="h-3 w-3" />
                      Follow-up module
                    </span>
                  )}
                  <span>{group.questions.length} questions</span>
                  {group.repeat && (
                    <span className="flex items-center gap-1 text-primary">
                      <Repeat className="h-3 w-3" />
                      Repeat group{group.repeatCount ? ` (×${group.repeatCount})` : ""}
                    </span>
                  )}
                  {group.relevant && (
                    <span className="flex items-center gap-1 text-blue-600">
                      <GitBranch className="h-3 w-3" />
                      Skip logic
                    </span>
                  )}
                  {group.constraint && (
                    <span className="flex items-center gap-1 text-green-600">
                      <ShieldCheck className="h-3 w-3" />
                      Validation
                    </span>
                  )}
                  {isFollowUpGroup && group.communityFilter && (
                    <span className="flex items-center gap-1 text-fuchsia-600">
                      <Link2 className="h-3 w-3" />
                      Community filter
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {/* Move Up/Down buttons */}
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveUp?.();
                }}
                disabled={isFirst}
                className="h-8 w-8"
                title="Move group up"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveDown?.();
                }}
                disabled={isLast}
                className="h-8 w-8"
                title="Move group down"
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onSkipLogic?.(group);
                }}
                className={`h-8 w-8 ${group.relevant ? "text-primary" : ""}`}
                title="Skip logic"
              >
                <GitBranch className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onValidation?.(group);
                }}
                className={`h-8 w-8 ${group.constraint ? "text-primary" : ""}`}
                title="Validation criteria"
              >
                <ShieldCheck className="h-4 w-4" />
              </Button>
              {isFollowUpGroup && canBuildMdaFollowUps && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFollowUpLink?.(group);
                  }}
                  className="h-8 gap-1.5 bg-gradient-to-r from-fuchsia-600 to-primary text-white shadow-soft hover:opacity-90"
                  title="Build & link follow-up questions"
                >
                  <Link2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Build follow-up</span>
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicate?.(group);
                }}
                className="h-8 w-8"
                title="Duplicate group"
              >
                <Copy className="h-4 w-4" />
              </Button>
              {onUngroup && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUngroup(group);
                  }}
                  className="h-8 w-8"
                  title="Ungroup — move questions out and remove this group"
                >
                  <Ungroup className="h-4 w-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(group.id);
                }}
                className="h-8 w-8 text-destructive hover:text-destructive"
                title="Delete group"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
              {isOpen ? (
                <ChevronUp className="h-5 w-5 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t border-primary/20 p-4 space-y-3">
            {children}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
};



interface CreateGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (group: FormGroup) => void;
}

export const CreateGroupDialog = ({
  open,
  onOpenChange,
  onCreate,
}: CreateGroupDialogProps) => {
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [isRepeat, setIsRepeat] = useState(false);
  const [repeatCount, setRepeatCount] = useState(1);
  const [allowDynamic, setAllowDynamic] = useState(true);

  const handleCreate = () => {
    if (!name.trim() || !label.trim()) return;

    onCreate({
      id: `group-${Date.now()}`,
      name: name.toLowerCase().replace(/\s+/g, "_"),
      label,
      questions: [],
      repeat: isRepeat,
      repeatCount: isRepeat ? repeatCount : undefined,
      allowDynamicRepeat: isRepeat ? allowDynamic : undefined,
    });

    setName("");
    setLabel("");
    setIsRepeat(false);
    setRepeatCount(1);
    setAllowDynamic(true);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Question Group</DialogTitle>
          <DialogDescription>
            Group related questions together. Optionally make it a repeat group.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="group-label">Group Label</Label>
            <Input
              id="group-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Household Members"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="group-name">Group Name (ID)</Label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., household_members"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg bg-muted/50 p-4">
            <div>
              <p className="font-medium text-foreground">Repeat Group</p>
              <p className="text-sm text-muted-foreground">
                Allow users to add multiple entries (e.g., sampling households)
              </p>
            </div>
            <Switch checked={isRepeat} onCheckedChange={setIsRepeat} />
          </div>

          {isRepeat && (
            <div className="space-y-4 rounded-lg border border-border p-4 bg-muted/30">
              <div className="space-y-2">
                <Label htmlFor="repeat-count">Number of iterations (repetitions)</Label>
                <Input
                  id="repeat-count"
                  type="number"
                  min={1}
                  max={500}
                  value={repeatCount}
                  onChange={(e) => setRepeatCount(Math.max(1, Number(e.target.value)))}
                />
                <p className="text-xs text-muted-foreground">
                  Define how many times this group of questions will be repeated during data collection.
                  For example, set to 10 to sample 10 households with the same set of questions.
                </p>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Allow user to adjust count</p>
                  <p className="text-xs text-muted-foreground">Let data collectors add or remove repetitions</p>
                </div>
                <Switch
                  checked={allowDynamic}
                  onCheckedChange={setAllowDynamic}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="acg" onClick={handleCreate} disabled={!name.trim() || !label.trim()}>
            Create Group
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QuestionGroupComponent;
