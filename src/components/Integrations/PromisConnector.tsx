import { useState } from "react";
import { Activity, ArrowLeft, ArrowRight, Building2, CheckCircle2, Database, ExternalLink, FileText, FolderTree, LayoutDashboard, ListChecks, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import PromisReadiness from "./PromisReadiness";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const entities = [
  { title: "Project sites & hierarchy", detail: "Project codes, titles, geography and partner relationships", icon: Building2 },
  { title: "Logframes & indicators", detail: "Outcomes, outputs, activities, targets and actuals", icon: Database },
  { title: "Tasks & milestones", detail: "Deliverables, due dates and completion status", icon: ListChecks },
  { title: "Document libraries", detail: "Folders, assessments and original supporting files", icon: FileText },
  { title: "Dashboards & reporting", detail: "Available reporting views and source configuration", icon: LayoutDashboard },
];

export default function PromisConnector() {
  const [workspace, setWorkspace] = useState(false);
  const [method, setMethod] = useState("microsoft");
  const [endpoint, setEndpoint] = useState("https://promis.cbm.org");
  const [tab, setTab] = useState("connection");

  return (
    <Card className="overflow-hidden rounded-2xl border-primary/20 shadow-card" aria-label="ProMIS integration">
      <div className="relative overflow-hidden border-b border-border bg-gradient-to-br from-primary/15 via-card to-accent/10 p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative grid grid-cols-[auto_1fr] items-start gap-4 sm:flex sm:flex-wrap">
          <div role="img" aria-label="Programme workspace icon, not the official ProMIS logo" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-lg"><FolderTree className="h-8 w-8" aria-hidden="true" /></div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold uppercase tracking-widest text-primary">CBM programme intelligence</span><Badge variant="outline" className="bg-card">Disconnected</Badge><Badge variant="secondary">Setup only · Not live</Badge></div>
            <h2 className="font-display text-2xl font-bold text-foreground">{workspace ? "ProMIS workspace" : "ProMIS Integration"}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Programme Management Information System · Prepare approved access before connecting project evidence to Amehnities.</p>
          </div>
          <Button variant="outline" className="col-span-2 gap-2 bg-card sm:w-auto" onClick={() => { setWorkspace(!workspace); setTab(workspace ? "connection" : "workspace"); }}>{workspace ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}{workspace ? "Back to connector" : "Open workspace"}</Button>
        </div>
        <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["Connected account", "Not connected"], ["Partner ID", "Not discovered"], ["Accessible sites", "Not discovered"], ["Last successful sync", "Never synced"]].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-card/80 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-semibold text-foreground">{value}</p></div>)}
        </div>
      </div>
      <CardContent className="p-4 sm:p-6">
        <PromisReadiness />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-6 grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-4">
            <TabsTrigger value="connection" className="gap-2 py-2.5"><LockKeyhole className="h-4 w-4" />Connection</TabsTrigger>
            <TabsTrigger value="schema" className="gap-2 py-2.5"><FolderTree className="h-4 w-4" />Schema explorer</TabsTrigger>
            <TabsTrigger value="workspace" className="gap-2 py-2.5"><LayoutDashboard className="h-4 w-4" />Workspace</TabsTrigger>
            <TabsTrigger value="sync" className="gap-2 py-2.5"><Activity className="h-4 w-4" />Sync activity</TabsTrigger>
          </TabsList>
          <TabsContent value="connection" className="space-y-5">
            <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
              <div className="space-y-5">
                <div><h3 className="text-lg font-semibold text-foreground">Connect your programme workspace</h3><p className="mt-1 text-sm text-muted-foreground">Authentication will be enabled after CBM’s approved connection method is verified.</p></div>
                <div className="space-y-2"><Label htmlFor="promis-endpoint">ProMIS endpoint URL</Label><Input id="promis-endpoint" type="url" value={endpoint} onChange={e => setEndpoint(e.target.value)} /><p className="text-xs text-muted-foreground">Not saved or contacted. Tenant and site discovery require an authorized connection.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">{[["microsoft", "Microsoft Entra ID", "Office 365 organizational sign-in"], ["direct", "Direct ProMIS access", "Token or credentials, if supported"]].map(([id, title, detail]) => <button type="button" key={id} aria-pressed={method === id} onClick={() => setMethod(id!)} className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring ${method === id ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/50"}`}><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-foreground">{title}</span>{method === id && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}</div><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{detail}</p></button>)}</div>
                <Button disabled aria-describedby="promis-connect-blocker" className="w-full gap-2 sm:w-auto"><LockKeyhole className="h-4 w-4" />{method === "microsoft" ? "Connect with Microsoft Entra ID" : "Connect with ProMIS"}</Button>
                <p id="promis-connect-blocker" className="text-xs leading-relaxed text-muted-foreground">Connection unavailable: approved documentation, application authorization and secure connection configuration are still required. Granting access alone will not enable this button.</p>
                {method === "direct" && <p className="text-sm text-muted-foreground">Do not enter your password or token here. Secure credential entry will be available once the approved interface is configured.</p>}
              </div>
              <div className="rounded-xl border border-primary/15 bg-muted/30 p-5">
                <ShieldCheck className="mb-3 h-6 w-6 text-primary" /><h3 className="font-semibold text-foreground">Connection prerequisites</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">CBM integration documentation and authorized access are needed before discovery, mirroring or synchronization can run.</p>
                <ol className="mt-4 space-y-3 text-sm text-foreground"><li>1. Confirm the supported sign-in and data interface.</li><li>2. Authorize access to the intended project sites.</li><li>3. Review schema, access boundaries and sync capabilities.</li></ol>
                <p className="mt-4 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">No external data is fetched and no existing sign-in or MDA Lens setting is changed by this setup view.</p>
                <Button asChild variant="link" className="mt-2 h-auto p-0"><a href="https://promis.cbm.org" target="_blank" rel="noopener noreferrer">Open ProMIS <ExternalLink className="ml-2 h-3 w-3" /></a></Button>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="schema" className="space-y-4">
            <div><h3 className="text-lg font-semibold text-foreground">Schema explorer</h3><p className="mt-1 text-sm text-muted-foreground">Planned discovery categories, not a discovered ProMIS schema. Fields, types, counts and mapping controls appear only after verified discovery.</p></div>
            {entities.map(entity => <div key={entity.title} className="flex items-start gap-3 rounded-xl border border-border p-4"><div className="rounded-lg bg-primary/10 p-2 text-primary"><entity.icon className="h-5 w-5" /></div><div className="min-w-0 flex-1"><h4 className="text-sm font-semibold text-foreground">{entity.title}</h4><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{entity.detail}</p></div><Badge variant="outline" className="shrink-0">Pending</Badge></div>)}
          </TabsContent>
          <TabsContent value="workspace" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold text-foreground">Your mirrored programme</h3><p className="mt-1 text-sm text-muted-foreground">Amehnities workspace shell · Original ProMIS layout has not yet been verified.</p></div><Button disabled className="gap-2"><Database className="h-4 w-4" />Mirror to Amehnities</Button></div>
            <div className="grid gap-4 md:grid-cols-2">{[["My sites", "Authorized project cards will appear after the initial mirror."], ["My tasks & milestones", "Source deliverables and due dates will appear here."], ["Documents · Favorites & recent", "Original files and folder relationships await discovery."], ["Logframe indicators", "Verified targets and actuals will populate these views."]].map(([title, detail]) => <div key={title} className="rounded-xl border border-border bg-muted/20 p-5"><h4 className="text-sm font-semibold text-foreground">{title}</h4><div className="mt-4 rounded-lg border border-dashed border-border p-5 text-center"><LockKeyhole className="mx-auto mb-2 h-5 w-5 text-muted-foreground" /><p className="text-sm text-muted-foreground">{detail}</p></div></div>)}</div>
          </TabsContent>
          <TabsContent value="sync" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold text-foreground">Synchronization & audit</h3><p className="mt-1 text-sm text-muted-foreground">No sync has run. Two-way updates depend on CBM’s supported write interface.</p></div><Button variant="outline" disabled className="gap-2"><RefreshCw className="h-4 w-4" />Force Full Sync Now</Button></div>
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-4"><div><Label htmlFor="promis-auto-sync" className="font-semibold">Automatic real-time sync</Label><p className="mt-1 text-xs text-muted-foreground">Unavailable until connection, scope and change detection are verified.</p></div><Switch id="promis-auto-sync" checked={false} disabled /></div>
            <div className="grid gap-3 sm:grid-cols-3">{["Real-time webhook", "Every 1 minute", "Every 5 minutes"].map(label => <div key={label} className="rounded-xl border border-border bg-muted/20 p-4"><p className="text-sm font-medium text-foreground">{label}</p><p className="mt-1 text-xs text-muted-foreground">Not configured · capability pending</p></div>)}</div>
            <div className="rounded-xl border border-dashed border-border px-5 py-8 text-center"><Activity className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><p className="font-medium text-foreground">No sync activity yet</p><p className="mt-2 text-sm text-muted-foreground">Verified sync results, schema changes and conflicts will appear here when connected.</p></div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}