import { useState } from "react";
import { Activity, ArrowRight, BookOpen, ChevronDown, ExternalLink, LockKeyhole, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const readiness = [
  { title: "Documentation", status: "Required", icon: BookOpen, detail: "CBM-approved API and integration guide not supplied." },
  { title: "Authorization", status: "Not granted", icon: ShieldCheck, detail: "No verified permission for Amehnities to access ProMIS." },
  { title: "Connection", status: "Not configured", icon: LockKeyhole, detail: "No authorized account, tenant or project sites connected." },
  { title: "Synchronization", status: "Inactive", icon: Activity, detail: "No records mirrored, no jobs running, no successful sync." },
];

export default function PromisReadiness() {
  const [open, setOpen] = useState(false);
  return <section aria-label="ProMIS setup readiness" className="mb-6 space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {readiness.map(({ title, status, icon: Icon, detail }, i) => <div key={title} className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" aria-hidden="true" /></span><span className="text-xs font-medium text-muted-foreground">0{i + 1}</span></div>
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-foreground">{title}</h3><Badge variant="outline" className="text-xs">{status}</Badge></div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{detail}</p>
      </div>)}
    </div>
    <div className="overflow-hidden rounded-xl border border-primary/20 bg-primary/5">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-0 flex-1"><h3 className="flex items-center gap-2 font-semibold text-foreground"><BookOpen className="h-5 w-5 shrink-0 text-primary" />Integration guide & authorization</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Preparation checklist only—not a CBM-approved guide. The actual approved document and access flow are pending.</p></div>
        <Button variant="outline" className="gap-2 bg-card" aria-expanded={open} aria-controls="promis-preparation-guide" onClick={() => setOpen(!open)}> {open ? "Hide preparation guide" : "View preparation guide"}<ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} /></Button>
      </div>
      {open && <div id="promis-preparation-guide" className="space-y-6 border-t border-primary/15 bg-card p-4 sm:p-5">
        <div className="grid gap-6 lg:grid-cols-2">
          <div><h4 className="font-semibold text-foreground">What to obtain from CBM</h4><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground"><li>The approved integration guide, its version and authorized API address.</li><li>Supported authentication and application registration requirements, including allowed return addresses.</li><li>Approved tenant, partner and project-site scope, with explicit read and write permissions.</li><li>Document access, pagination, change tracking, deletion handling, sync limits and conflict rules.</li></ul></div>
          <div><h4 className="font-semibold text-foreground">Secure authorization sequence</h4><ol className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground"><li><strong className="text-foreground">1. Review documentation.</strong> Confirm CBM supports the proposed connection.</li><li><strong className="text-foreground">2. Obtain application approval.</strong> CBM must authorize Amehnities for the intended sites and operations.</li><li><strong className="text-foreground">3. Configure secure sign-in.</strong> Use the documented provider consent flow or secure credential entry—not this page or chat.</li><li><strong className="text-foreground">4. Verify before mirroring.</strong> Check account identity and scope, test read-only discovery, then review an initial mirror before enabling supported sync.</li></ol></div>
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-4"><h4 className="text-sm font-semibold text-foreground">Request for your CBM ProMIS administrator</h4><p className="mt-2 select-text text-sm leading-relaxed text-muted-foreground">Please provide the CBM-approved ProMIS integration guide and confirm whether Amehnities may connect. Please specify the supported authentication, application approval requirements, permitted project sites, read/write permissions and documented synchronization interface. Do not send passwords or access tokens by email or chat.</p></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">Signing into the ProMIS website does not connect Amehnities or grant API access. No guide has been verified, no consent flow is configured and no synchronization is active.</p><Button asChild variant="outline" className="gap-2"><a href="https://promis.cbm.org" target="_blank" rel="noopener noreferrer">Visit ProMIS website<ExternalLink className="h-4 w-4" /></a></Button></div>
      </div>}
    </div>
    <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ArrowRight className="mt-0.5 h-3 w-3 shrink-0" />Documentation → authorization → connection → verified initial mirror → supported sync. Every step is pending; nothing is live.</p>
  </section>;
}