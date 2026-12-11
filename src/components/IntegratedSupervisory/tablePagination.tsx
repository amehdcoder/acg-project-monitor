import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const CHECKLIST_TABLE_PAGE_SIZE = 100;

export const tablePageCount = (rows: number, pageSize = CHECKLIST_TABLE_PAGE_SIZE) =>
  Math.max(1, Math.ceil(rows / pageSize));

export function tablePageSlice<T>(rows: T[], page: number, pageSize = CHECKLIST_TABLE_PAGE_SIZE): T[] {
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), tablePageCount(rows.length, pageSize));
  return rows.slice((safePage - 1) * pageSize, safePage * pageSize);
}

export function usePagedRows<T>(rows: T[], pageSize = CHECKLIST_TABLE_PAGE_SIZE) {
  const [requestedPage, setPage] = useState(1);
  useEffect(() => setPage(1), [rows, pageSize]);
  const page = Math.min(requestedPage, tablePageCount(rows.length, pageSize));
  const pageRows = useMemo(() => tablePageSlice(rows, page, pageSize), [rows, page, pageSize]);
  return { page, pageRows, setPage, pageSize };
}

export function TablePagination({
  page, pageSize, total, onPage,
}: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = tablePageCount(total, pageSize);
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px] text-muted-foreground">
      <span className="tabular-nums">Showing {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()}</span>
      <div className="flex items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous table page">
          <ChevronLeft className="mr-1 h-3.5 w-3.5" /> Previous
        </Button>
        <span className="px-1 tabular-nums">Page {page.toLocaleString()} of {pages.toLocaleString()}</span>
        <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next table page">
          Next <ChevronRight className="ml-1 h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
