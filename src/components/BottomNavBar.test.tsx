import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ isOwner: false, isOwnerLevel: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ ...auth, user: null }) }));
vi.mock("@/hooks/useLanguage", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/hooks/useAudioCues", () => ({ useAudioCues: () => ({ playClick: vi.fn(), playNavigate: vi.fn(), playSwipe: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import BottomNavBar from "./BottomNavBar";

describe("mobile Dashboard visibility", () => {
  it.each([false, true])("hides Dashboard for a non-owner with isAdmin=%s", isAdmin => {
    auth.isOwner = false; auth.isOwnerLevel = false;
    render(<BottomNavBar activeTab="forms" onTabChange={vi.fn()} onMenuClick={vi.fn()} isAdmin={isAdmin} />);
    expect(screen.queryByRole("tab", { name: "nav.dashboard" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "nav.forms, current page" })).toBeInTheDocument();
  });
  it.each(["Owner", "Co-owner"])("removes Dashboard even for %s", role => {
    auth.isOwner = role === "Owner"; auth.isOwnerLevel = true;
    render(<BottomNavBar activeTab="forms" onTabChange={vi.fn()} onMenuClick={vi.fn()} isAdmin />);
    expect(screen.queryByRole("tab", { name: "nav.dashboard" })).not.toBeInTheDocument();
  });
});