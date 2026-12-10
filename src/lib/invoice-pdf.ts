import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

export async function downloadInvoicePdf(elementId: string, filename: string): Promise<void> {
  const source = document.getElementById(elementId);
  if (!source) throw new Error("Invoice preview element not found");

  const canvas = await html2canvas(source, {
    scale: 2,
    useCORS: true,
    allowTaint: true,
    backgroundColor: "#ffffff",
    logging: false,
    onclone: (clonedDoc) => {
      // Clear Next.js font classes on html/body so html2canvas uses clean system font metrics
      clonedDoc.documentElement.className = "";
      clonedDoc.body.className = "";
      clonedDoc.documentElement.style.colorScheme = "light";
      clonedDoc.body.style.margin = "0";
      clonedDoc.body.style.padding = "0";
      clonedDoc.body.style.backgroundColor = "#ffffff";

      // Match @media print A4 dimensions and margins
      const clonedEl = clonedDoc.getElementById(elementId);
      if (clonedEl) {
        clonedEl.style.width = "210mm";
        clonedEl.style.maxWidth = "210mm";
        clonedEl.style.minHeight = "296mm";
        clonedEl.style.margin = "0";
        clonedEl.style.padding = "8mm 10mm";
        clonedEl.style.border = "0";
        clonedEl.style.borderRadius = "0";
        clonedEl.style.boxShadow = "none";
        clonedEl.style.boxSizing = "border-box";
        clonedEl.style.backgroundColor = "#ffffff";
        clonedEl.style.display = "flex";
        clonedEl.style.flexDirection = "column";
      }

      // Fix html2canvas border-collapse row height bug that draws borders over text lines
      clonedDoc.querySelectorAll<HTMLTableElement>("table").forEach((tbl) => {
        tbl.style.borderCollapse = "separate";
        tbl.style.borderSpacing = "0";
      });

      clonedDoc.querySelectorAll<HTMLTableCellElement>("td, th").forEach((td) => {
        td.style.padding = "5px 6px";
        td.style.lineHeight = "1.45";
        td.style.boxSizing = "border-box";
      });

      // Enforce clean word spacing, normal wrapping, and RGB colors
      clonedDoc.querySelectorAll<HTMLElement>("*").forEach((el) => {
        el.style.fontFamily = "Tahoma, Verdana, Arial, sans-serif";
        el.style.letterSpacing = "0.2px";
        el.style.wordSpacing = "1.5px";
        el.style.fontVariantLigatures = "none";
        el.style.fontFeatureSettings = '"liga" 0';
        if (el.style.overflowWrap === "anywhere") {
          el.style.overflowWrap = "break-word";
        }

        const style = clonedDoc.defaultView?.getComputedStyle(el);
        if (!style) return;
        if (style.backgroundColor.includes("oklch") || style.backgroundColor.includes("lab")) {
          el.style.backgroundColor = "#ffffff";
        }
        if (style.color.includes("oklch") || style.color.includes("lab")) {
          el.style.color = "#111111";
        }
        if (style.borderColor.includes("oklch") || style.borderColor.includes("lab")) {
          el.style.borderColor = "#777777";
        }
      });
    },
  });

  const imgData = canvas.toDataURL("image/png");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const rawImgWidth = pageWidth;
  const rawImgHeight = (canvas.height * rawImgWidth) / canvas.width;

  if (rawImgHeight <= pageHeight + 15) {
    const scale = Math.min(1, pageHeight / rawImgHeight);
    const finalWidth = rawImgWidth * scale;
    const finalHeight = rawImgHeight * scale;
    const offsetX = (pageWidth - finalWidth) / 2;
    pdf.addImage(imgData, "PNG", offsetX, 0, finalWidth, finalHeight);
  } else {
    let heightLeft = rawImgHeight;
    let position = 0;

    pdf.addImage(imgData, "PNG", 0, position, rawImgWidth, rawImgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 5) {
      position = heightLeft - rawImgHeight;
      pdf.addPage();
      pdf.addImage(imgData, "PNG", 0, position, rawImgWidth, rawImgHeight);
      heightLeft -= pageHeight;
    }
  }

  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
