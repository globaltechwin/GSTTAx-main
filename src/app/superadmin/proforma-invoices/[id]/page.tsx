"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { type InvoicePrintData } from "@/components/invoice/invoice-template";
import { YoInvoiceTemplate } from "@/components/invoice/yo-invoice-template";
import { downloadInvoicePdf } from "@/lib/invoice-pdf";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Printer, FileDown, Send, RefreshCw, AlertCircle } from "lucide-react";
import Link from "next/link";
import { useSession } from "@/components/auth/session-provider";

function InvoicePreviewContent() {
  const params = useParams();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode");
  const isProforma = pathname.includes("proforma-invoices");
  const id = params.id as string;
  const { user } = useSession();
  const invoicePath =
    user.role === "SUPERADMIN"
      ? isProforma
        ? "/superadmin/proforma-invoices"
        : "/superadmin/invoices"
      : isProforma
        ? "/dashboard/proforma-invoices"
        : "/dashboard/invoices";
  const homePath = user.role === "SUPERADMIN" ? "/superadmin" : "/dashboard";

  const [invoice, setInvoice] = useState<InvoicePrintData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hideAuthMarks, setHideAuthMarks] = useState(initialMode === "print");
  const [pdfBusy, setPdfBusy] = useState(false);
  const autoTriggeredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/invoices/${id}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setInvoice(data);
        } else if (!cancelled) {
          setError("Invoice not found");
        }
      } catch {
        if (!cancelled) setError("Failed to load invoice");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handlePrintWithoutMarks = () => {
    setHideAuthMarks(true);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const handleDownloadPdf = async (openGmailAfter = false) => {
    if (!invoice) return;
    setHideAuthMarks(false);
    setPdfBusy(true);
    await new Promise((resolve) => setTimeout(resolve, 120));
    try {
      const docNo = (invoice.invoiceNo || invoice.orderId || `Invoice-${invoice.id}`).replace(
        /[/\\?%*:|"<>]/g,
        "-"
      );
      await downloadInvoicePdf("invoice-print", `${docNo}.pdf`);

      if (openGmailAfter) {
        const buyerEmail =
          invoice.billToEmail ||
          invoice.email ||
          invoice.billToCompany?.email ||
          invoice.toCompany?.email ||
          "";
        const companyEmail = invoice.companyEmail || invoice.company?.email || "";
        const recipients = Array.from(
          new Set([buyerEmail.trim(), companyEmail.trim()].filter(Boolean))
        ).join(",");
        const companyName = invoice.companyName || invoice.company?.name || "";
        const subject = encodeURIComponent(
          `${isProforma ? "Proforma Invoice" : "Tax Invoice"} #${invoice.invoiceNo || invoice.orderId} - ${companyName}`
        );
        const body = encodeURIComponent(
          `Dear ${invoice.billToName || invoice.toCompany?.name || "Customer"},\n\nPlease find attached ${isProforma ? "Proforma Invoice" : "Tax Invoice"} #${invoice.invoiceNo || invoice.orderId} (${docNo}.pdf) from ${companyName}.\n\n(Note: ${docNo}.pdf has been downloaded to your computer — please attach it to this email before sending.)\n\nRegards,\n${companyName}`
        );
        window.open(
          `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipients)}&su=${subject}&body=${body}`,
          "_blank",
          "noopener,noreferrer"
        );
      }
    } finally {
      setPdfBusy(false);
    }
  };

  useEffect(() => {
    if (!invoice || autoTriggeredRef.current) return;
    if (initialMode === "print") {
      autoTriggeredRef.current = true;
      handlePrintWithoutMarks();
    } else if (initialMode === "pdf") {
      autoTriggeredRef.current = true;
      void handleDownloadPdf(false);
    } else if (initialMode === "send") {
      autoTriggeredRef.current = true;
      void handleDownloadPdf(true);
    }
  }, [invoice, initialMode]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="text-primary size-8 animate-spin" />
          <p className="text-muted-foreground text-sm">Loading document...</p>
        </div>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <AlertCircle className="size-8 text-red-500" />
          <p className="text-foreground font-medium">{error || "Invoice not found"}</p>
          <Link href={invoicePath}>
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-2 size-4" />
              Back to Documents
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <nav className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <Link href={homePath} className="hover:text-foreground transition-colors">
            Home
          </Link>
          <span className="size-3.5">/</span>
          <Link href={invoicePath} className="hover:text-foreground transition-colors">
            Invoices
          </Link>
          <span className="size-3.5">/</span>
          <span className="text-foreground font-medium">
            {isProforma ? "Proforma" : "Invoice"} #{invoice.invoiceNo || invoice.orderId}
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={invoicePath}
              className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-all"
            >
              <ArrowLeft className="size-4" />
              Back
            </Link>
            <div>
              <h1 className="text-foreground text-xl font-bold tracking-tight">
                {isProforma ? "Proforma Invoice Preview" : "Tax Invoice Preview"}
              </h1>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {isProforma ? "Proforma" : "Invoice"} #{invoice.invoiceNo || invoice.orderId}
              </p>
              {user.role === "SUPERADMIN" && invoice.workspace && (
                <p className="text-muted-foreground mt-1 text-xs">
                  Workspace: {invoice.workspace.username}
                  {invoice.workspace.firstName || invoice.workspace.lastName
                    ? ` (${[invoice.workspace.firstName, invoice.workspace.lastName].filter(Boolean).join(" ")})`
                    : ""}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={handlePrintWithoutMarks} className="gap-2">
              <Printer className="size-4" />
              Print
            </Button>
            <Button onClick={() => void handleDownloadPdf(false)} disabled={pdfBusy} className="gap-2">
              <FileDown className="size-4" />
              {pdfBusy ? "Generating PDF..." : "PDF"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void handleDownloadPdf(true)}
              disabled={pdfBusy}
              className="gap-2"
            >
              <Send className="size-4" />
              Send Invoice
            </Button>
          </div>
        </div>
      </div>

      <div className="no-print-none border-border/60 bg-card mx-auto max-w-[900px] overflow-x-auto rounded-2xl border p-4 shadow-sm print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <YoInvoiceTemplate invoice={invoice} hideAuthMarks={hideAuthMarks} />
      </div>
    </div>
  );
}

export default function InvoicePreviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <RefreshCw className="text-primary size-8 animate-spin" />
        </div>
      }
    >
      <InvoicePreviewContent />
    </Suspense>
  );
}
