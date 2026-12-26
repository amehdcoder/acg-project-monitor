import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import SectionErrorBoundary from "../MdaChecklist/SectionErrorBoundary";

/**
 * Mounts heavy dashboard panels only when they approach the viewport, loads
 * their code on demand and isolates failures so one panel cannot crash the
 * whole Checklist dashboard. Once shown, a panel stays mounted.
 */
export default function DeferredSection({
  label, minHeight = 320, children,
}: { label: string; minHeight?: number | undefined; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const io = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); } },
      { rootMargin: "240px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);
  const placeholder = (
    <div
      className="flex animate-pulse items-center justify-center rounded-xl border border-border bg-muted/40 text-xs text-muted-foreground"
      style={{ minHeight }}
      aria-busy="true"
    >
      Preparing {label}…
    </div>
  );
  return (
    <div
      ref={ref}
      data-section={label}
      className="[content-visibility:auto] [contain-intrinsic-size:auto_360px]"
    >
      {visible ? (
        <SectionErrorBoundary label={label}>
          <Suspense fallback={placeholder}>{children}</Suspense>
        </SectionErrorBoundary>
      ) : placeholder}
    </div>
  );
}
