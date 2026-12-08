import { PDFDocument, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";
import { fitCertificateName, type CertificateLayout } from "./quizCertificates.ts";
import { serifFontBase64, sansFontBase64 } from "./quizCertificateFonts.ts";
const bytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
export async function renderQuizCertificate(artwork: Blob, template: { mime_type: string }, layout: CertificateLayout, recipients: { participant_name: string }[], quiz: { title: string; passing_score: number }, settings: { assessment_type: string }): Promise<Uint8Array> {
    const input = new Uint8Array(await artwork.arrayBuffer());
    const output = await PDFDocument.create();
    output.registerFontkit(fontkit);
    const font = await output.embedFont(bytes(layout.font === "serif" ? serifFontBase64 : sansFontBase64), { subset: true });
    const source = template.mime_type === "application/pdf" ? await PDFDocument.load(input) : null;
    if (source && source.getPageCount() !== 1) throw new Error("Upload a single-page certificate PDF");
    const image = source ? null : template.mime_type === "image/png" ? await output.embedPng(input) : template.mime_type === "image/jpeg" ? await output.embedJpg(input) : null;
    if (!source && !image) throw new Error("Upload a PDF, PNG or JPEG template");
    const colors = { ink: rgb(0.08, 0.13, 0.18), blue: rgb(0.06, 0.28, 0.5), green: rgb(0.02, 0.36, 0.3) };
    for (const recipient of recipients) {
      const name = String(recipient.participant_name).trim().normalize("NFC");
      if (name.length > 250 || [...name].some((c) => !font.getCharacterSet().includes(c.codePointAt(0) ?? 0))) throw new Error("A recipient name contains characters unsupported by this font.");
      const page = source ? (await output.copyPages(source, [0]))[0] : output.addPage([842, 842 * (image?.height ?? 595) / (image?.width ?? 842)]);
      if (source) output.addPage(page);
      else if (image) page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
      const width = page.getWidth(), height = page.getHeight();
      const size = fitCertificateName(name, layout.fontSize * width / 842, width * layout.width / 100, (text, s) => font.widthOfTextAtSize(text, s));
      page.drawText(name, { x: width * layout.x / 100 - font.widthOfTextAtSize(name, size) / 2, y: height * (1 - layout.y / 100) - font.heightAtSize(size, { descender: false }) / 2, size, font, color: colors[layout.ink] });
    }
    output.setTitle(`${quiz.title} — Certificates`);
    output.setSubject(`Awarded for ${settings.assessment_type}; minimum ${quiz.passing_score ?? 70}%`);
    const result = await output.save();
    return result;
}
