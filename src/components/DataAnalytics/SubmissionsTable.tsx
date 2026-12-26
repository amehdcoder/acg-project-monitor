import { useState, useMemo, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import {
  MapPin, Search, ArrowUp, ArrowDown, ArrowUpDown,
  Pencil, Save, X, Trash2, ShieldCheck, Undo2, ChevronDown, ChevronUp,
  SlidersHorizontal, Check, Filter, CalendarIcon,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { format as formatDateFns } from "date-fns";
import { cn } from "@/lib/utils";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import type { SubmissionRecord } from "@/hooks/useDataAnalytics";
import { cleanFieldKey } from "@/lib/formLabelUtils";
import TablePagination from "@/components/ui/table-pagination";
import { useIsMobile } from "@/hooks/use-mobile";
import MediaAttachment, { isMediaValue } from "@/components/DataAnalytics/MediaAttachment";

interface SubmissionsTableProps {
  submissions: SubmissionRecord[];
  loading?: boolean | undefined;
  pageSize?: number | undefined;
  questionLabels?: Record<string, string> | undefined;
  onSubmissionUpdate?: ((id: string, updatedData: Record<string, any>) => void) | undefined;
  onSubmissionDelete?: ((id: string) => void) | undefined;
  onSubmissionValidate?: ((id: string) => void) | undefined;
}

type SortDirection = "asc" | "desc" | null;
interface SortConfig { key: string; direction: SortDirection; }

const isGPSValue = (value: any): boolean =>
  value && typeof value === "object" && !Array.isArray(value) && ("lat" in value || "latitude" in value);

const formatCellValue = (value: any): string => {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString();
  if (typeof value === "string") return value.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  if (Array.isArray(value)) return value.map(formatCellValue).join(", ");
  if (isGPSValue(value)) {
    return `${Number(value.lat || value.latitude).toFixed(4)}, ${Number(value.lng || value.longitude).toFixed(4)}`;
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const getRawSortValue = (value: any): string | number => {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") return value.toLowerCase();
  return formatCellValue(value).toLowerCase();
};

const formatDate = (dateString: string) => {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const SortIcon = ({ direction }: { direction: SortDirection }) => {
  if (direction === "asc") return <ArrowUp className="h-3 w-3 ml-1 inline" />;
  if (direction === "desc") return <ArrowDown className="h-3 w-3 ml-1 inline" />;
  return <ArrowUpDown className="h-3 w-3 ml-1 inline opacity-40" />;
};

const SubmissionsTable = ({
  submissions, loading, pageSize: initialPageSize = 20, questionLabels,
  onSubmissionUpdate, onSubmissionDelete, onSubmissionValidate,
}: SubmissionsTableProps) => {
  const isMobile = useIsMobile();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortConfig>({ key: "", direction: null });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [pendingDeletes, setPendingDeletes] = useState<Set<string>>(new Set());
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<"all" | "sent" | "pending">("all");
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const deleteTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const toggleSort = (key: string) => {
    setSort((prev) => {
      if (prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return { key: "", direction: null };
    });
    setCurrentPage(1);
  };

  const dataColumns = useMemo(() => {
    const keySet = new Set<string>();
    submissions.forEach((s) => {
      if (s.data && typeof s.data === "object") Object.keys(s.data).forEach((k) => keySet.add(k));
    });
    return Array.from(keySet);
  }, [submissions]);

  const activeFilterCount = (statusFilter !== "all" ? 1 : 0) + (dateFrom ? 1 : 0) + (dateTo ? 1 : 0);

  const clearFilters = () => {
    setStatusFilter("all");
    setDateFrom(undefined);
    setDateTo(undefined);
  };

  const filtered = useMemo(() => {
    let visible = submissions.filter((s) => !pendingDeletes.has(s.id));

    // Status filter
    if (statusFilter === "sent") visible = visible.filter((s) => s.status === "sent");
    else if (statusFilter === "pending") visible = visible.filter((s) => s.status !== "sent");

    // Date filters
    if (dateFrom) {
      const from = dateFrom.getTime();
      visible = visible.filter((s) => s.submitted_at && new Date(s.submitted_at).getTime() >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999);
      visible = visible.filter((s) => s.submitted_at && new Date(s.submitted_at).getTime() <= to.getTime());
    }

    // Search
    if (!search.trim()) return visible;
    const q = search.toLowerCase();
    return visible.filter((s) => {
      if (s.submitter_name?.toLowerCase().includes(q)) return true;
      if (s.location?.toLowerCase().includes(q)) return true;
      if (s.data) return Object.values(s.data).some((v) => formatCellValue(v).toLowerCase().includes(q));
      return false;
    });
  }, [submissions, search, pendingDeletes, statusFilter, dateFrom, dateTo]);

  const sorted = useMemo(() => {
    if (!sort.key || !sort.direction) return filtered;
    const dir = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let aVal: any, bVal: any;
      if (sort.key === "submitter_name") { aVal = (a.submitter_name || "").toLowerCase(); bVal = (b.submitter_name || "").toLowerCase(); }
      else if (sort.key === "submitted_at") { aVal = a.submitted_at || ""; bVal = b.submitted_at || ""; }
      else if (sort.key === "status") { aVal = a.status || ""; bVal = b.status || ""; }
      else { aVal = getRawSortValue(a.data?.[sort.key]); bVal = getRawSortValue(b.data?.[sort.key]); }
      if (typeof aVal === "number" && typeof bVal === "number") return (aVal - bVal) * dir;
      return String(aVal).localeCompare(String(bVal)) * dir;
    });
  }, [filtered, sort]);

  const totalPages = Math.ceil(sorted.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const paginated = sorted.slice(startIndex, startIndex + pageSize);

  const getColumnLabel = (key: string) => {
    if (questionLabels && questionLabels[key]) return questionLabels[key];
    return cleanFieldKey(key);
  };

  // --- Editing ---
  const startEdit = (submission: SubmissionRecord) => {
    setEditingId(submission.id);
    setEditData({ ...submission.data });
  };

  const cancelEdit = () => { setEditingId(null); setEditData({}); };

  const handleFieldChange = (key: string, newValue: string, originalValue: any) => {
    let parsed: any = newValue;
    if (typeof originalValue === "number") parsed = newValue === "" ? null : Number(newValue);
    else if (typeof originalValue === "boolean") parsed = newValue === "true" || newValue === "Yes";
    setEditData((prev) => ({ ...prev, [key]: parsed }));
  };

  const saveEdit = async (submissionId: string) => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("form_submissions")
        .update({ data: editData })
        .eq("id", submissionId);
      if (error) throw error;
      onSubmissionUpdate?.(submissionId, editData);
      setEditingId(null);
      setEditData({});
      toast({ title: "Saved", description: "Submission data updated successfully." });
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  // --- Validate ---
  const validateSubmission = async (submissionId: string) => {
    try {
      const { error } = await supabase
        .from("form_submissions")
        .update({ status: "sent" })
        .eq("id", submissionId);
      if (error) throw error;
      onSubmissionValidate?.(submissionId);
      toast({ title: "Validated", description: "Submission marked as validated." });
    } catch (err: any) {
      toast({ title: "Validation failed", description: err.message, variant: "destructive" });
    }
  };

  // --- Soft-delete with undo ---
  const UNDO_DELAY = 8000;

  const commitDelete = useCallback(async (ids: string[]) => {
    try {
      const { error } = await supabase
        .from("form_submissions")
        .delete()
        .in("id", ids);
      if (error) throw error;
      ids.forEach((id) => onSubmissionDelete?.(id));
    } catch (err: any) {
      setPendingDeletes((prev) => {
        const n = new Set(prev);
        ids.forEach((id) => n.delete(id));
        return n;
      });
      toast({ title: "Delete failed", description: err.message, variant: "destructive" });
    }
  }, [onSubmissionDelete]);

  const undoDelete = useCallback((ids: string[]) => {
    ids.forEach((id) => {
      const timer = deleteTimers.current.get(id);
      if (timer) { clearTimeout(timer); deleteTimers.current.delete(id); }
    });
    setPendingDeletes((prev) => {
      const n = new Set(prev);
      ids.forEach((id) => n.delete(id));
      return n;
    });
    toast({ title: "Restored", description: `${ids.length} submission(s) restored.` });
  }, []);

  const scheduleDelete = useCallback((ids: string[]) => {
    setPendingDeletes((prev) => {
      const n = new Set(prev);
      ids.forEach((id) => n.add(id));
      return n;
    });
    setSelectedIds((prev) => {
      const n = new Set(prev);
      ids.forEach((id) => n.delete(id));
      return n;
    });

    toast({
      title: `${ids.length} submission(s) deleted`,
      description: "Click Undo to restore.",
      action: (
        <Button variant="outline" size="sm" onClick={() => undoDelete(ids)} className="gap-1">
          <Undo2 className="h-3.5 w-3.5" />
          Undo
        </Button>
      ),
      duration: UNDO_DELAY,
    });

    const timer = setTimeout(() => {
      ids.forEach((id) => deleteTimers.current.delete(id));
      commitDelete(ids);
    }, UNDO_DELAY);

    ids.forEach((id) => deleteTimers.current.set(id, timer));
  }, [commitDelete, undoDelete]);

  const deleteSubmission = (submissionId: string) => scheduleDelete([submissionId]);
  const bulkDelete = () => scheduleDelete(Array.from(selectedIds));

  // --- Selection ---
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === paginated.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginated.map((s) => s.id)));
    }
  };

  const toggleCardExpanded = (id: string) => {
    setExpandedCards((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const isEditable = (value: any) =>
    !isGPSValue(value) && (typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value === null);

  const SortableHead = ({ sortKey, children, className = "" }: { sortKey: string; children: React.ReactNode; className?: string | undefined }) => (
    <TableHead className={`cursor-pointer select-none hover:bg-muted/70 transition-colors ${className}`} onClick={() => toggleSort(sortKey)}>
      <span className="inline-flex items-center">{children}<SortIcon direction={sort.key === sortKey ? sort.direction : null} /></span>
    </TableHead>
  );

  // --- Delete confirmation dialog shared ---
  const DeleteDialog = ({ onConfirm, label }: { onConfirm: () => void; label: string }) => (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="Delete">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{label}</AlertDialogTitle>
          <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (loading) {
    return (
      <Card className="border-0 shadow-card">
        <CardHeader><CardTitle>Submissions</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-12 bg-muted rounded" />)}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-0 shadow-card">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 flex-wrap">
          <CardTitle>
            Submissions <span className="text-sm font-normal text-muted-foreground">({sorted.length.toLocaleString()})</span>
          </CardTitle>
          {selectedIds.size > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" disabled={bulkDeleting}>
                  <Trash2 className="h-4 w-4 mr-1" />
                  Delete {selectedIds.size}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {selectedIds.size} submission(s)?</AlertDialogTitle>
                  <AlertDialogDescription>This action cannot be undone. The selected submissions will be permanently removed.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={bulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search submissions..." value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }} className="pl-9 h-9" />
        </div>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No submissions found.</div>
        ) : (
          <>
            {/* ── MOBILE CARD LAYOUT ── */}
            {isMobile ? (
              <div className="space-y-3">
                {/* Select-all + sort bar */}
                <div className="flex items-center justify-between px-1 gap-2">
                  <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={paginated.length > 0 && selectedIds.size === paginated.length}
                      onCheckedChange={toggleSelectAll}
                    />
                    Select all
                  </label>

                  <div className="flex items-center gap-2">
                    {/* ── Mobile Filter (bottom sheet) ── */}
                    <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
                      <SheetTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs relative">
                          <Filter className="h-3.5 w-3.5" />
                          Filter
                          {activeFilterCount > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center">
                              {activeFilterCount}
                            </span>
                          )}
                        </Button>
                      </SheetTrigger>
                      <SheetContent side="bottom" className="rounded-t-2xl pb-8 max-h-[85vh] overflow-y-auto">
                        <SheetHeader className="mb-4">
                          <SheetTitle>Filter Submissions</SheetTitle>
                        </SheetHeader>
                        <div className="space-y-6">
                          {/* Status filter */}
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-foreground">Status</p>
                            <div className="flex gap-2">
                              {([
                                { value: "all" as const, label: "All" },
                                { value: "pending" as const, label: "Pending" },
                                { value: "sent" as const, label: "Validated" },
                              ]).map((opt) => (
                                <Button
                                  key={opt.value}
                                  variant={statusFilter === opt.value ? "default" : "outline"}
                                  size="sm"
                                  className="flex-1 h-10 text-sm"
                                  onClick={() => { setStatusFilter(opt.value); setCurrentPage(1); }}
                                >
                                  {opt.label}
                                </Button>
                              ))}
                            </div>
                          </div>

                          {/* Date From */}
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-foreground">From Date</p>
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" className={cn("w-full justify-start text-left h-10", !dateFrom && "text-muted-foreground")}>
                                  <CalendarIcon className="mr-2 h-4 w-4" />
                                  {dateFrom ? formatDateFns(dateFrom, "PPP") : "Select start date"}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                  mode="single"
                                  selected={dateFrom}
                                  onSelect={(d) => { setDateFrom(d); setCurrentPage(1); }}
                                  initialFocus
                                  className={cn("p-3 pointer-events-auto")}
                                />
                              </PopoverContent>
                            </Popover>
                          </div>

                          {/* Date To */}
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-foreground">To Date</p>
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" className={cn("w-full justify-start text-left h-10", !dateTo && "text-muted-foreground")}>
                                  <CalendarIcon className="mr-2 h-4 w-4" />
                                  {dateTo ? formatDateFns(dateTo, "PPP") : "Select end date"}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                  mode="single"
                                  selected={dateTo}
                                  onSelect={(d) => { setDateTo(d); setCurrentPage(1); }}
                                  initialFocus
                                  className={cn("p-3 pointer-events-auto")}
                                />
                              </PopoverContent>
                            </Popover>
                          </div>

                          {/* Actions */}
                          <div className="flex gap-3 pt-2">
                            {activeFilterCount > 0 && (
                              <Button variant="outline" className="flex-1 h-10" onClick={() => { clearFilters(); setCurrentPage(1); }}>
                                Clear All
                              </Button>
                            )}
                            <Button className="flex-1 h-10" onClick={() => setFilterSheetOpen(false)}>
                              Apply ({sorted.length} results)
                            </Button>
                          </div>
                        </div>
                      </SheetContent>
                    </Sheet>

                    {/* ── Mobile Sort Picker (bottom sheet) ── */}
                    <Sheet>
                      <SheetTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          {sort.key ? (
                            <span className="max-w-[80px] truncate">
                              {sort.key === "submitter_name" ? "Name" : sort.key === "submitted_at" ? "Date" : sort.key === "status" ? "Status" : getColumnLabel(sort.key)}
                              {sort.direction === "asc" ? " ↑" : " ↓"}
                            </span>
                          ) : (
                            "Sort"
                          )}
                        </Button>
                      </SheetTrigger>
                      <SheetContent side="bottom" className="rounded-t-2xl pb-8">
                        <SheetHeader className="mb-4">
                          <SheetTitle>Sort Submissions</SheetTitle>
                        </SheetHeader>
                        <div className="space-y-1">
                          {[
                            { key: "submitter_name", label: "Submitted By" },
                            { key: "submitted_at", label: "Date" },
                            { key: "status", label: "Status" },
                            ...dataColumns.map((k) => ({ key: k, label: getColumnLabel(k) })),
                          ].map(({ key, label }) => {
                            const isActive = sort.key === key;
                            return (
                              <button
                                key={key}
                                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm transition-colors ${
                                  isActive
                                    ? "bg-primary/10 text-primary font-medium"
                                    : "hover:bg-muted text-foreground"
                                }`}
                                onClick={() => toggleSort(key)}
                              >
                                <span>{label}</span>
                                <span className="flex items-center gap-2">
                                  {isActive && sort.direction === "asc" && <ArrowUp className="h-4 w-4" />}
                                  {isActive && sort.direction === "desc" && <ArrowDown className="h-4 w-4" />}
                                  {isActive && <Check className="h-4 w-4" />}
                                </span>
                              </button>
                            );
                          })}
                          {sort.key && (
                            <button
                              className="w-full text-center text-sm text-muted-foreground py-3 hover:text-foreground transition-colors"
                              onClick={() => { setSort({ key: "", direction: null }); setCurrentPage(1); }}
                            >
                              Clear sort
                            </button>
                          )}
                        </div>
                      </SheetContent>
                    </Sheet>
                  </div>
                </div>

                {paginated.map((submission, idx) => {
                  const isEditing = editingId === submission.id;
                  const isExpanded = expandedCards.has(submission.id);
                  const previewKeys = dataColumns.slice(0, 3);
                  const extraKeys = dataColumns.slice(3);

                  return (
                    <Card
                      key={submission.id}
                      className={`border transition-colors ${selectedIds.has(submission.id) ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}
                    >
                      <CardContent className="p-4">
                        {/* Card header row */}
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Checkbox
                              checked={selectedIds.has(submission.id)}
                              onCheckedChange={() => toggleSelect(submission.id)}
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-sm text-foreground truncate">{submission.submitter_name || "—"}</p>
                              <p className="text-xs text-muted-foreground">{formatDate(submission.submitted_at)} · #{startIndex + idx + 1}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Badge
                              variant={submission.status === "sent" ? "default" : "secondary"}
                              className={`text-xs ${submission.status === "sent" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}
                            >
                              {submission.status === "sent" ? "Validated" : "Pending"}
                            </Badge>
                          </div>
                        </div>

                        {/* Preview fields */}
                        {previewKeys.length > 0 && (
                          <div className="space-y-2 mb-3">
                            {previewKeys.map((key) => {
                              const value = isEditing ? (editData[key] ?? submission.data?.[key]) : submission.data?.[key];
                              const originalValue = submission.data?.[key];
                              return (
                                <div key={key} className="grid grid-cols-2 gap-2 text-sm">
                                  <span className="text-muted-foreground truncate text-xs font-medium">{getColumnLabel(key)}</span>
                                  {isEditing && isEditable(originalValue) ? (
                                    <Input
                                      className="h-7 text-sm"
                                      value={value === null || value === undefined ? "" : String(value)}
                                      onChange={(e) => handleFieldChange(key, e.target.value, originalValue)}
                                    />
                                  ) : isMediaValue(value) ? (
                                    <MediaAttachment value={value} compact />
                                  ) : isGPSValue(value) ? (
                                    <div className="flex items-center gap-1">
                                      <MapPin className="h-3 w-3 text-primary shrink-0" />
                                      <span className="font-mono text-xs truncate">{formatCellValue(value)}</span>
                                    </div>
                                  ) : (
                                    <span className={`text-xs truncate ${value === null || value === undefined ? "text-muted-foreground" : "text-foreground"}`}>
                                      {formatCellValue(value)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Expanded extra fields */}
                        {isExpanded && extraKeys.length > 0 && (
                          <div className="space-y-2 mb-3 pt-2 border-t border-border">
                            {extraKeys.map((key) => {
                              const value = isEditing ? (editData[key] ?? submission.data?.[key]) : submission.data?.[key];
                              const originalValue = submission.data?.[key];
                              return (
                                <div key={key} className="grid grid-cols-2 gap-2 text-sm">
                                  <span className="text-muted-foreground truncate text-xs font-medium">{getColumnLabel(key)}</span>
                                  {isEditing && isEditable(originalValue) ? (
                                    <Input
                                      className="h-7 text-sm"
                                      value={value === null || value === undefined ? "" : String(value)}
                                      onChange={(e) => handleFieldChange(key, e.target.value, originalValue)}
                                    />
                                  ) : isMediaValue(value) ? (
                                    <MediaAttachment value={value} compact />
                                  ) : isGPSValue(value) ? (
                                    <div className="flex items-center gap-1">
                                      <MapPin className="h-3 w-3 text-primary shrink-0" />
                                      <span className="font-mono text-xs truncate">{formatCellValue(value)}</span>
                                    </div>
                                  ) : (
                                    <span className={`text-xs truncate ${value === null || value === undefined ? "text-muted-foreground" : "text-foreground"}`}>
                                      {formatCellValue(value)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Show more / actions row */}
                        <div className="flex items-center justify-between pt-2 border-t border-border">
                          {extraKeys.length > 0 ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs gap-1 text-muted-foreground px-1"
                              onClick={() => toggleCardExpanded(submission.id)}
                            >
                              {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              {isExpanded ? "Show less" : `+${extraKeys.length} more fields`}
                            </Button>
                          ) : <span />}

                          <div className="flex items-center gap-1">
                            {isEditing ? (
                              <>
                                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={cancelEdit} disabled={saving}>
                                  <X className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => saveEdit(submission.id)} disabled={saving}>
                                  <Save className="h-4 w-4" />
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit" onClick={() => startEdit(submission)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                {submission.status !== "sent" && (
                                  <Button variant="ghost" size="icon" className="h-8 w-8 text-green-600" title="Validate" onClick={() => validateSubmission(submission.id)}>
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                <DeleteDialog onConfirm={() => deleteSubmission(submission.id)} label="Delete this submission?" />
                              </>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              /* ── DESKTOP TABLE LAYOUT ── */
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="sticky left-0 z-10 bg-muted/90 backdrop-blur-xs w-[40px] text-center">
                        <Checkbox
                          checked={paginated.length > 0 && selectedIds.size === paginated.length}
                          onCheckedChange={toggleSelectAll}
                        />
                      </TableHead>
                      <TableHead className="min-w-[40px] text-center">S/N</TableHead>
                      <SortableHead sortKey="submitter_name" className="min-w-[130px]">Submitted By</SortableHead>
                      <SortableHead sortKey="submitted_at" className="min-w-[110px]">Date</SortableHead>
                      <SortableHead sortKey="status" className="min-w-[80px]">Status</SortableHead>
                      {dataColumns.map((key) => (
                        <SortableHead key={key} sortKey={key} className="min-w-[140px] max-w-[220px]">{getColumnLabel(key)}</SortableHead>
                      ))}
                      <TableHead className="min-w-[140px] text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginated.map((submission, idx) => {
                      const isEditing = editingId === submission.id;
                      return (
                        <TableRow key={submission.id} className={selectedIds.has(submission.id) ? "bg-primary/5" : ""}>
                          <TableCell className="sticky left-0 z-10 bg-background text-center">
                            <Checkbox
                              checked={selectedIds.has(submission.id)}
                              onCheckedChange={() => toggleSelect(submission.id)}
                            />
                          </TableCell>
                          <TableCell className="text-center text-xs text-muted-foreground font-mono">
                            {startIndex + idx + 1}
                          </TableCell>
                          <TableCell className="text-sm font-medium whitespace-nowrap">{submission.submitter_name || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{formatDate(submission.submitted_at)}</TableCell>
                          <TableCell>
                            <Badge
                              variant={submission.status === "sent" ? "default" : "secondary"}
                              className={submission.status === "sent" ? "bg-green-100 text-green-700 hover:bg-green-100" : "bg-yellow-100 text-yellow-700 hover:bg-yellow-100"}
                            >
                              {submission.status === "sent" ? "validated" : "pending"}
                            </Badge>
                          </TableCell>
                          {dataColumns.map((key) => {
                            const value = isEditing ? (editData[key] ?? submission.data?.[key]) : submission.data?.[key];
                            const originalValue = submission.data?.[key];

                            if (isEditing && isEditable(originalValue)) {
                              return (
                                <TableCell key={key} className="text-sm max-w-[220px]">
                                  <Input
                                    className="h-7 text-sm"
                                    value={value === null || value === undefined ? "" : String(value)}
                                    onChange={(e) => handleFieldChange(key, e.target.value, originalValue)}
                                  />
                                </TableCell>
                              );
                            }

                            return (
                              <TableCell key={key} className="text-sm max-w-[220px]">
                                {isMediaValue(value) ? (
                                  <MediaAttachment value={value} compact />
                                ) : isGPSValue(value) ? (
                                  <div className="flex items-center gap-1">
                                    <MapPin className="h-3 w-3 text-primary shrink-0" />
                                    <span className="font-mono text-xs truncate">{formatCellValue(value)}</span>
                                  </div>
                                ) : (
                                  <span className={`truncate block ${value === null || value === undefined ? "text-muted-foreground" : ""}`}>
                                    {formatCellValue(value)}
                                  </span>
                                )}
                              </TableCell>
                            );
                          })}
                          <TableCell className="text-center">
                            {isEditing ? (
                              <div className="flex items-center justify-center gap-1">
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={cancelEdit} disabled={saving}>
                                  <X className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-primary" onClick={() => saveEdit(submission.id)} disabled={saving}>
                                  <Save className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1">
                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Edit" onClick={() => startEdit(submission)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                {submission.status !== "sent" && (
                                  <Button
                                    variant="ghost" size="icon" className="h-7 w-7 text-green-600" title="Validate"
                                    onClick={() => validateSubmission(submission.id)}
                                  >
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" title="Delete">
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Delete this submission?</AlertDialogTitle>
                                      <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => deleteSubmission(submission.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            <TablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={sorted.length}
              startIndex={startIndex}
              pageSize={pageSize}
              hasPrev={currentPage > 1}
              hasNext={currentPage < totalPages}
              onPrev={() => setCurrentPage((p) => Math.max(1, p - 1))}
              onNext={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); }}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default SubmissionsTable;
