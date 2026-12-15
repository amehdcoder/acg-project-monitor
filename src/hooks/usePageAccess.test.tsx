import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OWNER_ONLY_PAGE_IDS, REMOVED_PAGE_IDS } from "@/lib/ownerOnlyPages";

const state = vi.hoisted(() => ({ auth: { user: null, isOwner: false, isOwnerLevel: false, isSuperAdmin: false, isAdmin: false, profile: null, loading: false } as any }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => state.auth }));
vi.mock("@/hooks/useUserAccess", () => ({ useUserAccess: () => ({ canAccessUserPage: () => true, loadingUserAccess: false }) }));
vi.mock("@/hooks/useMdaLens", () => ({ useMdaLens: () => ({ lensEnabled: true }) }));
vi.mock("@/hooks/useMicroplanProjectAccess", () => ({ useMicroplanProjectAccess: () => ({ projects: [], loading: false, refetch: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { usePageAccess, GRANTABLE_RESTRICTED_PAGES } from "./usePageAccess";

describe("owner-only pages override all other page grants", () => {
  it.each(["regular user", "systems administrator", "super administrator"])("denies every selected page to %s even with a user grant and MDA Lens", role => {
    state.auth = { ...state.auth, isOwner: false, isOwnerLevel: false, isAdmin: role !== "regular user", isSuperAdmin: role === "super administrator" };
    const { result } = renderHook(() => usePageAccess());
    for (const page of [...OWNER_ONLY_PAGE_IDS, ...REMOVED_PAGE_IDS]) expect(result.current.canAccessPage(page), page).toBe(false);
    expect(result.current.canAccessPage("integrations")).toBe(true);
    expect(result.current.canAccessPage("microplanning")).toBe(true);
    expect(result.current.canAccessPage("integrated-supervisory")).toBe(true);
  });
  it.each(["Owner", "Co-owner"])("retains all selected pages for the %s", role => {
    state.auth = { ...state.auth, isOwner: role === "Owner", isOwnerLevel: true, isAdmin: true };
    const { result } = renderHook(() => usePageAccess());
    for (const page of OWNER_ONLY_PAGE_IDS) expect(result.current.canAccessPage(page), page).toBe(true);
    for (const page of REMOVED_PAGE_IDS) expect(result.current.canAccessPage(page), page).toBe(false);
  });
  it("does not offer mandatory owner-only pages as grantable exceptions", () => {
    expect(GRANTABLE_RESTRICTED_PAGES.some(page => (OWNER_ONLY_PAGE_IDS as readonly string[]).includes(page.id))).toBe(false);
    expect(GRANTABLE_RESTRICTED_PAGES.some(page => page.id === "integrations")).toBe(true);
  });
});