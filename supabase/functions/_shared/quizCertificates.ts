export interface CertificateLayout { x: number; y: number; width: number; fontSize: number; font: "serif" | "sans"; ink: "ink" | "blue" | "green" }
export const defaultCertificateLayout: CertificateLayout = { x: 50, y: 48, width: 72, fontSize: 30, font: "serif", ink: "ink" };
export function certificateLayoutValid(layout: CertificateLayout): boolean {
  return [layout.x, layout.y, layout.width, layout.fontSize].every(Number.isFinite)
    && layout.width >= 10 && layout.width <= 100 && layout.x >= layout.width / 2 && layout.x <= 100 - layout.width / 2
    && layout.y >= 5 && layout.y <= 95 && layout.fontSize >= 8 && layout.fontSize <= 72
    && ["serif", "sans"].includes(layout.font) && ["ink", "blue", "green"].includes(layout.ink);
}
export function certificatePasses(percentage: number, passMark: number, completed: boolean): boolean {
  return completed && Number.isFinite(percentage) && Number.isFinite(passMark)
    && percentage >= 0 && percentage <= 100 && passMark >= 0 && passMark <= 100 && percentage >= passMark;
}
export function fitCertificateName(text: string, requestedSize: number, maxWidth: number, measure: (text: string, size: number) => number): number {
  const width = measure(text, requestedSize);
  return width > maxWidth ? requestedSize * maxWidth / width : requestedSize;
}