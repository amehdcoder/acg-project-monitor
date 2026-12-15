// Mandatory page visibility rules outrank administrator and per-user grants.
export const OWNER_ONLY_PAGE_IDS = [
  "ml", "geocoding", "location-sharing",
  "statistics", "spatial-analysis", "iteration-analysis", "field-intelligence",
  "surveillance", "lqas", "coverage-eval", "sign-language", "accessibility",
  "version-history", "security-audit", "version-audit", "image-recognition",
  "sign-avatar", "a11y-tools",
] as const;

export const REMOVED_PAGE_IDS = ["dashboard", "supervisor"] as const;

export function isRemovedPage(pageId: string): boolean {
  return (REMOVED_PAGE_IDS as readonly string[]).includes(pageId);
}

export function isOwnerOnlyPage(pageId: string): boolean {
  return (OWNER_ONLY_PAGE_IDS as readonly string[]).includes(pageId);
}

export function ownerOnlyPageAllowed(pageId: string, isOwner: boolean, isOwnerLevel: boolean): boolean {
  return !isRemovedPage(pageId) && (!isOwnerOnlyPage(pageId) || isOwner === true || isOwnerLevel === true);
}