"use client";

import { useState } from "react";
import { FileText, X } from "lucide-react";

interface TermsAndConditionsViewerProps {
  snapshot?: string | null;
}

export function TermsAndConditionsViewer({ snapshot }: TermsAndConditionsViewerProps) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState(snapshot ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openViewer = async () => {
    setOpen(true);
    setError(null);
    if (snapshot !== undefined) {
      setContent(snapshot ?? "");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/terms-and-conditions", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(result && typeof result === "object" && "error" in result
          ? String(result.error)
          : "Unable to load Terms & Conditions");
      }
      const savedContent = result && typeof result === "object" && "content" in result
        ? result.content
        : null;
      if (savedContent !== null && typeof savedContent !== "string") {
        throw new Error("The saved Terms & Conditions response is invalid");
      }
      setContent(typeof savedContent === "string" ? savedContent : "");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load Terms & Conditions");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void openViewer()}
        className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/50"
      >
        <FileText className="size-4" />
        View Terms &amp; Conditions
      </button>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="terms-viewer-title"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-2xl"
          >
            <header className="flex shrink-0 items-center justify-between border-b border-border/60 px-5 py-4">
              <h2 id="terms-viewer-title" className="text-lg font-semibold">Terms &amp; Conditions</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close Terms & Conditions" className="rounded-lg p-2 text-muted-foreground hover:bg-muted/50 hover:text-foreground">
                <X className="size-4" />
              </button>
            </header>
            <div className="min-h-24 overflow-y-auto px-5 py-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading Terms &amp; Conditions...</p>
              ) : error ? (
                <p role="alert" className="text-sm text-destructive">{error}</p>
              ) : content.trim() ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{content}</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {snapshot === undefined
                    ? "No central Terms & Conditions have been saved."
                    : "No Terms & Conditions were saved with this document."}
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
