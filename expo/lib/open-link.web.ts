// In a browser the link opens in a new tab, so the app stays where it is.
export function openLink(url: string): void {
  window.open(url, "_blank", "noopener,noreferrer");
}
