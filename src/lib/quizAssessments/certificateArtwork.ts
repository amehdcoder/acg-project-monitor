import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { certificateLayoutValid, fitCertificateName, type CertificateLayout } from "../../../supabase/functions/_shared/quizCertificates";
GlobalWorkerOptions.workerSrc = workerUrl;
let fontReady: Promise<void> | undefined;
async function loadFonts() {
  fontReady ??= (async () => {
    const fonts = await import("../../../supabase/functions/_shared/quizCertificateFonts");
    for (const [name, encoded] of [["CertificateSerif", fonts.serifFontBase64], ["CertificateSans", fonts.sansFontBase64]]) {
      const font = new FontFace(name!, Uint8Array.from(atob(encoded!), (c) => c.charCodeAt(0)));
      document.fonts.add(await font.load());
    }
  })();
  await fontReady;
}
export async function certificateArtwork(file: Blob, mime: string): Promise<string> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Upload a template smaller than 10 MB.");
  if (mime === "application/pdf") {
    const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const pdf = await task.promise;
    try {
      if (pdf.numPages !== 1) throw new Error("Upload a single-page certificate PDF.");
      const page = await pdf.getPage(1), initial = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1200 / initial.width });
      const canvas = document.createElement("canvas"); canvas.width = viewport.width; canvas.height = viewport.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Certificate preview unavailable.");
      await page.render({ canvasContext: context, canvas, viewport }).promise;
      return canvas.toDataURL("image/png");
    } finally { await task.destroy(); }
  }
  if (!["image/png", "image/jpeg"].includes(mime)) throw new Error("Upload a PDF, PNG or JPEG certificate.");
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Could not read template.")); reader.readAsDataURL(file); });
}
export async function certificatePreview(artwork: string, name: string, layout: CertificateLayout): Promise<string> {
  if (!certificateLayoutValid(layout)) throw new Error("Keep the name area inside the certificate.");
  await loadFonts();
  const image = new Image(); image.src = artwork; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = 842; canvas.height = 842 * image.naturalHeight / image.naturalWidth;
  const context = canvas.getContext("2d"); if (!context) throw new Error("Preview unavailable.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const family = layout.font === "serif" ? "CertificateSerif" : "CertificateSans";
  const size = fitCertificateName(name, layout.fontSize, canvas.width * layout.width / 100, (text, s) => { context.font = `${s}px ${family}`; return context.measureText(text).width; });
  context.font = `${size}px ${family}`;
  context.fillStyle = { ink: "#14212e", blue: "#0f477f", green: "#055c4c" }[layout.ink];
  context.textAlign = "center"; context.textBaseline = "middle";
  context.fillText(name, canvas.width * layout.x / 100, canvas.height * layout.y / 100);
  return canvas.toDataURL("image/png");
}