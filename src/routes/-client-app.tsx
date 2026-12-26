// The whole signed-in workspace mounts in the browser only (see __root.tsx):
// it is an offline-first field app whose providers read device storage.
import type { ReactNode } from "react";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLocation } from "@/lib/router-compat";
import { AuthProvider } from "@/hooks/useAuth";
import { DeviceSessionProvider } from "@/hooks/useDeviceSession";
import { initDeviceAutoSync } from "@/lib/deviceSync";
import { LanguageProvider } from "@/hooks/useLanguage";
import { ImpersonationProvider } from "@/hooks/useImpersonation";
import { ThemeProvider } from "next-themes";
import PublicFeedbackRoute from "@/components/PublicFeedbackRoute";
import { isPublicFeedbackLocation } from "@/lib/publicFeedback";
import DonorPortalRoute from "@/components/DonorPortal/DonorPortalRoute";
import BeneficiaryPortalRoute from "@/components/BeneficiaryPortal/BeneficiaryPortalRoute";
import InstallBanner from "@/components/InstallBanner";
import PWAUpdatePrompt from "@/components/PWAUpdatePrompt";
import StorageWarningBanner from "@/components/StorageWarningBanner";
import RootErrorBoundary from "@/components/RootErrorBoundary";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";
import AfterHoursGate from "@/components/afterHours/AfterHoursGate";
import AfterHoursApprovalCenter from "@/components/afterHours/AfterHoursApprovalCenter";
import MyAfterHoursRequests from "@/components/afterHours/MyAfterHoursRequests";
import AfterHoursDecisionOverlay from "@/components/afterHours/AfterHoursDecisionOverlay";
import { scrollToAppTop } from "@/lib/scrollToAppTop";
import { startGpsWarmer } from "@/lib/gps/gpsWarmer";

// Scroll to top on every route change so forms and pages always start at the beginning
const ScrollToTop = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    scrollToAppTop("auto");
  }, [pathname, search]);
  return null;
};

// Keep a single shared GPS watch warm across the whole app so location-critical
// pages (e.g. Coverage Evaluation 3D) lock onto an accurate, recent fix
// instantly instead of cold-starting the GNSS chip on arrival.
const GpsWarmer = () => {
  useEffect(() => {
    const stop = startGpsWarmer();
    initDeviceAutoSync();
    return stop;
  }, []);
  return null;
};

const WorkspaceApp = ({ children }: { children: ReactNode }) => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="amehnities-theme" disableTransitionOnChange
    // The page header restores the saved theme before first paint; a non-executable type
    // keeps the provider's own inline script from being flagged in the browser.
    scriptProps={{ type: "application/json" }}
  >
    <LanguageProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <StorageWarningBanner />
        <InstallBanner />
        <PWAUpdatePrompt />
        <AuthProvider>
          <DeviceSessionProvider>
            <ImpersonationProvider>
              <ScrollToTop />
              <GpsWarmer />
              <AfterHoursGate />
              <AfterHoursApprovalCenter />
              <MyAfterHoursRequests />
              <AfterHoursDecisionOverlay />

              <RouteErrorBoundary>{children}</RouteErrorBoundary>
            </ImpersonationProvider>
          </DeviceSessionProvider>
        </AuthProvider>
      </TooltipProvider>
    </LanguageProvider>
  </ThemeProvider>
);

const AppContent = ({ children }: { children: ReactNode }) => {
  const location = useLocation();
  if (isPublicFeedbackLocation(location)) return <PublicFeedbackRoute />;
  // Donor portal: standalone read-only shell with its own auth check — no
  // workspace providers, record navigation or editing affordances mount here.
  if (location.pathname.startsWith("/donor")) return <DonorPortalRoute />;
  if (location.pathname === "/beneficiary") return <BeneficiaryPortalRoute />;
  return <WorkspaceApp>{children}</WorkspaceApp>;
};

/** `children` is the matched page (the router outlet). */
export default function ClientApp({ children }: { children: ReactNode }) {
  return (
    <RootErrorBoundary>
      <AppContent>{children}</AppContent>
    </RootErrorBoundary>
  );
}
