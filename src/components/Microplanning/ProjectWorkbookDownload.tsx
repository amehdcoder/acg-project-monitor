import { MdaExportGate } from "@/components/IntegratedSupervisory/MdaLensBoundary";
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, FileSpreadsheet, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import type { ProjectDataMeta, ProjectDataRow } from '@/lib/microplanning/projectDataExcel';
import { deliverProjectWorkbook, projectWorkbookSnapshot, PROJECT_WORKBOOK_MIME, type PreparedProjectWorkbook } from '@/lib/microplanning/projectWorkbookDelivery';

export default function ProjectWorkbookDownload({ entries, meta }: { entries: ProjectDataRow[]; meta: ProjectDataMeta }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [stage, setStage] = useState('Preparing records');
  const [error, setError] = useState('');
  const [prepared, setPrepared] = useState<(PreparedProjectWorkbook & { snapshot: string }) | null>(null);
  const [fileUrl, setFileUrl] = useState('');
  const snapshot = useMemo(() => projectWorkbookSnapshot(user?.id || '', entries, meta), [user?.id, entries, meta]);
  const latest = useRef({ entries, meta });
  latest.current = { entries, meta };
  const ready = prepared?.snapshot === snapshot ? prepared : null;

  useEffect(() => {
    if (!open || !user?.id) return;
    let live = true;
    let worker: Worker | undefined;
    setError(''); setPrepared(null); setStage('Preparing records');
    const fail = (message: string) => {
      if (!live) return;
      setError(message); worker?.terminate();
    };
    try {
      worker = new Worker(new URL('../../lib/microplanning/projectDataExcel.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (!live) return;
        if (data.kind === 'progress') setStage(data.stage);
        if (data.kind === 'error') fail(data.message);
        if (data.kind === 'workbook') {
          const blob = new Blob([data.buffer], { type: PROJECT_WORKBOOK_MIME });
          if (!blob.size) { fail('The Excel file is empty. Please try again.'); return; }
          setPrepared({ blob, fileName: data.fileName, snapshot });
          worker?.terminate();
        }
      };
      worker.onerror = () => fail('Excel could not be prepared. Please retry, or export a smaller selected area.');
      worker.onmessageerror = () => fail('Excel could not be received. Please try again.');
      worker.postMessage(latest.current);
    } catch (e) { fail(e instanceof Error ? e.message : 'Please try preparing Excel again.'); }
    return () => { live = false; worker?.terminate(); };
  }, [open, user?.id, snapshot, retry]);

  useEffect(() => {
    setFileUrl('');
    if (!open || !ready) return;
    const url = URL.createObjectURL(ready.blob);
    setFileUrl(url);
    return () => { setTimeout(() => URL.revokeObjectURL(url), 30_000); };
  }, [open, ready]);

  const download = () => {
    if (!ready) return;
    setError('');
    // No asynchronous generation or network request before the file delivery call.
    void deliverProjectWorkbook(ready).then(result => {
      if (result === 'download') toast.success('Excel download started.');
    }).catch(e => setError(e instanceof Error ? e.message : 'Use Open Excel to save the file.'));
  };

  return <>
    <MdaExportGate><Button size="sm" variant="secondary" onClick={() => setOpen(true)} disabled={!entries.length || !user?.id} className="h-auto min-h-9 gap-1.5 whitespace-normal">
      <Download className="h-4 w-4 shrink-0" />Export complete data (Excel)
    </Button></MdaExportGate>
    <Dialog open={open} onOpenChange={value => { setOpen(value); if (!value) { setPrepared(null); setError(''); } }}>
      <DialogContent className="max-w-[min(32rem,calc(100vw-2rem))] rounded-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6"><FileSpreadsheet className="h-5 w-5 text-primary" />{ready ? 'Excel ready to save' : error ? 'Excel export needs attention' : 'Preparing Excel'}</DialogTitle>
          <DialogDescription className="break-words">{meta.project} · {entries.length.toLocaleString()} records</DialogDescription>
        </DialogHeader>
        {ready ? <div className="flex items-start gap-3 py-2">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
          <div className="min-w-0"><p className="break-all text-sm font-medium">{ready.fileName}</p><p className="mt-1 text-xs text-muted-foreground">{(ready.blob.size / 1024 / 1024).toFixed(1)} MB · 10 worksheets</p></div>
        </div> : !error ? <div role="status" className="flex items-center gap-3 py-5 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />{stage}…</div> : null}
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>{ready ? 'Close' : 'Cancel'}</Button>
          {!ready && error && <Button onClick={() => setRetry(n => n + 1)}><RotateCcw className="mr-2 h-4 w-4" />Retry</Button>}
          {ready && <>
            {fileUrl && <MdaExportGate><Button variant="outline" asChild><a href={fileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Open Excel</a></Button></MdaExportGate>}
            <MdaExportGate><Button onClick={download}><Download className="mr-2 h-4 w-4" />Download Excel</Button></MdaExportGate>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}