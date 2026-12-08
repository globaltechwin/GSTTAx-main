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
      // Strip Tailwind v4 oklch/lab functions on cloned root so html2canvas renders cleanly
      const root = clonedDoc.documentElement;
      root.style.colorScheme = "light";
      clonedDoc.querySelectorAll<HTMLElement>("*").forEach((el) => {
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
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
