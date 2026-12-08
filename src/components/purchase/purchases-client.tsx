"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type SortingState,
  type ColumnDef,
} from "@tanstack/react-table";
import type { Purchase } from "@/lib/data";
import type { PurchaseFormData } from "@/lib/validations";
import { cn } from "@/lib/utils";
import { PurchaseForm } from "@/components/purchase/purchase-form";
import { WorkspaceOwner } from "@/components/superadmin/workspace-owner";
import { useSession } from "@/components/auth/session-provider";
import { canPerform } from "@/lib/permissions";
import {
  ShoppingCart,
  Plus,
  Eye,
  Pencil,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  ChevronRight as BreadcrumbSep,
  Filter,
  RotateCcw,
  MoreHorizontal,
  RefreshCw,
  ChevronDown,
  Download,
  Printer,
} from "lucide-react";
import * as XLSX from "xlsx";

type DialogMode =
  | null
  | { type: "add" }
  | { type: "edit"; purchase: Purchase }
  | { type: "delete"; purchase: Purchase }
  | { type: "view"; purchase: Purchase };

export function PurchasesClient() {
  const pathname = usePathname();
  const portalBase = pathname.startsWith("/superadmin") ? "/superadmin" : "/dashboard";
  const { user } = useSession();
  const [data, setData] = useState<Purchase[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [dialog, setDialog] = useState<DialogMode>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuAnchorRef = useRef<{ top: number; right: number; bottom: number; left: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const sortField = sorting.length > 0 ? sorting[0].id : "createdAt";
      const sortOrder = sorting.length > 0 ? (sorting[0].desc ? "desc" : "asc") : "desc";
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search: globalFilter,
        sortBy: sortField,
        sortOrder,
      });
      const res = await fetch(`/api/purchases?${params}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load purchases");
      setData(json.data);
      setTotal(json.total);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load purchases");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sorting, globalFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    setPage(1);
  }, [globalFilter, pageSize]);

  useEffect(() => {
    const handleClick = () => setOpenMenuId(null);
    if (openMenuId !== null) {
      document.addEventListener("click", handleClick);
      return () => document.removeEventListener("click", handleClick);
    }
  }, [openMenuId]);

  useEffect(() => {
    if (openMenuId === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openMenuId]);

  useLayoutEffect(() => {
    if (openMenuId === null) return;
    const updatePosition = () => {
      const menu = menuRef.current;
      const trigger = menuTriggerRef.current;
      if (!menu || !trigger) return;
      const liveRect = trigger.isConnected ? trigger.getBoundingClientRect() : null;
      const triggerRect = liveRect && liveRect.width > 0 ? liveRect : menuAnchorRef.current;
      if (!triggerRect) return;
      const menuRect = menu.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const right = triggerRect.right + gap;
      const leftOfTrigger = triggerRect.left - menuRect.width - gap;
      const left = right + menuRect.width <= window.innerWidth - margin
        ? right
        : leftOfTrigger >= margin
          ? leftOfTrigger
          : Math.min(
              Math.max(margin, triggerRect.right - menuRect.width),
              Math.max(margin, window.innerWidth - menuRect.width - margin)
            );
      const below = triggerRect.bottom + gap;
      const above = triggerRect.top - menuRect.height - 4;
      const preferredTop = below + menuRect.height <= window.innerHeight - margin
        ? below
        : above >= margin
          ? above
          : below;
      const maxTop = Math.max(margin, window.innerHeight - menuRect.height - margin);
      const top = Math.min(maxTop, Math.max(margin, preferredTop));
      setMenuPos((current) => current !== null && current.top === top && current.left === left ? current : { top, left });
    };
    let frame = window.requestAnimationFrame(() => {
      updatePosition();
      frame = window.requestAnimationFrame(updatePosition);
    });
    const schedulePositionUpdate = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updatePosition);
    };
    window.addEventListener("resize", schedulePositionUpdate);
    document.addEventListener("scroll", schedulePositionUpdate, true);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePositionUpdate);
      document.removeEventListener("scroll", schedulePositionUpdate, true);
    };
  }, [openMenuId]);

  const handleView = async (purchase: Purchase) => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/purchases/${purchase.id}`, { cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to load purchased invoice details");
      const detail: Purchase = payload;
      setDialog({ type: "view", purchase: detail });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load purchased invoice details");
    }
  };

  const handleAdd = async (formData: PurchaseFormData) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setDialog(null);
        fetchData();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleEdit = async (formData: PurchaseFormData) => {
    if (dialog?.type !== "edit") return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/purchases/${dialog.purchase.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setDialog(null);
        fetchData();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (dialog?.type !== "delete") return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/purchases/${dialog.purchase.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDialog(null);
        fetchData();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDownload = (purchase?: Purchase) => {
    const rows = purchase ? [purchase] : data;
    if (rows.length === 0) return;

    const headers = ["S No", "Gst No", "Vendor Name", "Invoice No", "Invoice Date", "State", "Rate", "Taxable Value", "IGST", "CGST", "SGST", "Total Invoice Value"];

    const dataRows = rows.map((p, i) => [
      i + 1,
      p.gstNo || "",
      p.partyName,
      p.invoiceNo,
      new Date(p.invoiceDate).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" }),
      p.state || "",
      `${p.rate}%`,
      Number(p.taxableValue),
      Number(p.igst),
      Number(p.cgst),
      Number(p.sgst),
      Number(p.totalAmount),
    ]);

    const totalRow = [
      "", "", "", "", "", "", "TOTAL",
      rows.reduce((s, p) => s + Number(p.taxableValue), 0),
      rows.reduce((s, p) => s + Number(p.igst), 0),
      rows.reduce((s, p) => s + Number(p.cgst), 0),
      rows.reduce((s, p) => s + Number(p.sgst), 0),
      rows.reduce((s, p) => s + Number(p.totalAmount), 0),
    ];

    const allRows = [headers, ...dataRows, totalRow];

    const ws = XLSX.utils.aoa_to_sheet(allRows);

    ws["!cols"] = [
      { wch: 6 }, { wch: 18 }, { wch: 30 }, { wch: 22 }, { wch: 14 },
      { wch: 16 }, { wch: 8 }, { wch: 16 }, { wch: 12 }, { wch: 12 },
      { wch: 12 }, { wch: 20 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Purchase");
    XLSX.writeFile(wb, `purchase-report${purchase ? `-${purchase.invoiceNo || purchase.id}` : ""}.xlsx`);
  };



  const buildPurchaseDocumentHtml = (purchase: Purchase) => {
    const company = purchase.company;
    const headerCompany = {
      name: purchase.companyName ?? company?.name ?? "",
      address: purchase.companyAddress ?? company?.address ?? "",
      state: purchase.companyState ?? company?.state ?? "",
      stateCode: purchase.companyStateCode ?? company?.stateCode ?? "",
      gstNo: purchase.companyGstin ?? company?.gstNo ?? "",
      panNo: purchase.companyPanNo ?? company?.panNo ?? "",
      phone: purchase.companyPhone ?? company?.phone ?? "",
      email: purchase.companyEmail ?? company?.email ?? "",
    };
    const hasHeader = Boolean(headerCompany.name || company);
    const safe = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] || ch));
    const money = (value: unknown) => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const sealUrl = purchase.sealUrl || null;
    const sigUrl = purchase.signatureUrl || null;
    const sealW = Math.max(40, Math.min(240, Number(purchase.sealWidth || 90)));
    const sealH = Math.max(40, Math.min(240, Number(purchase.sealHeight || 90)));
    const width = Math.max(60, Math.min(320, Number(purchase.signatureWidth || 160)));
    const height = Math.max(25, Math.min(140, Number(purchase.signatureHeight || 60)));
    return `<!doctype html><html><head><title>Purchased Invoices ${safe(purchase.invoiceNo)}</title><style>
      *{box-sizing:border-box}
      @page{size:A4 portrait;margin:10mm}
      body{font:13px Arial,sans-serif;color:#222;margin:0;padding:0}
      .top{display:flex;gap:14px;align-items:center;border-bottom:2px solid #333;padding-bottom:10px}
      .logo{max-width:125px;max-height:85px;object-fit:contain}
      .brand{flex:1}.brand h1{font-size:20px;margin:0 0 7px}
      .muted{color:#555;line-height:1.55}
      .title{text-align:center;margin:12px 0;font-size:20px;letter-spacing:1px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;border:1px solid #bbb;padding:10px}
      .label{color:#666;font-size:11px;text-transform:uppercase;margin-bottom:4px}
      .value{font-weight:600}
      table{width:100%;border-collapse:collapse;margin-top:12px;table-layout:fixed}
      th,td{border:1px solid #888;padding:10px;text-align:left;overflow-wrap:anywhere}
      th{background:#f2f2f2}.num{text-align:right}
      .total{margin:12px 0 0 auto;width:300px;max-width:100%}.terms{margin-top:14px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
      .total div{display:flex;justify-content:space-between;padding:4px 0}
      .grand{font-size:16px;font-weight:bold;border-top:2px solid #333;margin-top:6px;padding-top:8px!important}
      .sign{margin-top:20px;text-align:right;break-inside:avoid;page-break-inside:avoid}
      .sig-row{display:inline-flex;align-items:center;justify-content:flex-end;margin:4px 0}
      .sig-row img{object-fit:contain}
      .footer{margin-top:10px;border-top:1px solid #ccc;padding-top:8px;color:#777;font-size:10px}
      thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}
      </style></head><body>
      <div class="sign">${headerCompany.name ? `<div><b>For ${safe(headerCompany.name)}</b></div>` : ""}${(sealUrl || sigUrl) ? `<div class="sig-row">${sealUrl ? `<img src="${safe(sealUrl)}" style="width:${sealW}px;height:${sealH}px;margin-right:${sigUrl ? "-14px" : "0px"};opacity:0.92" alt="Company seal">` : ""}${sigUrl ? `<img src="${safe(sigUrl)}" style="width:${width}px;height:${height}px;object-position:right bottom;position:relative;z-index:1" alt="Authorised signatory signature">` : ""}</div>` : ""}<div><b>Authorised Signatory</b></div></div><div class="footer">This document is generated from the Purchased Invoices records.</div>
      <h2 class="title">Purchased Invoices</h2><section class="grid"><div><div class="label">Vendor Name</div><div class="value">${safe(purchase.partyName)}</div><div class="muted">${purchase.gstNo ? `GSTIN: ${safe(purchase.gstNo)}` : ""}<br>${purchase.state ? `State: ${safe(purchase.state)}` : ""}</div></div><div><div class="label">Invoice Details</div><div class="value">Invoice No: ${safe(purchase.invoiceNo)}</div><div class="muted">Date: ${safe(new Date(purchase.invoiceDate).toLocaleDateString("en-IN"))}</div></div></section>
      <table><thead><tr><th>Product / Description</th><th>HSN</th><th class="num">Qty</th><th>Unit</th><th class="num">Rate</th><th class="num">GST %</th><th class="num">Taxable Value (₹)</th><th class="num">IGST (₹)</th><th class="num">CGST (₹)</th><th class="num">SGST (₹)</th><th class="num">Total (₹)</th></tr></thead><tbody>${(purchase.items?.length ? purchase.items : [{description:"Purchase of goods / services",hsn:"",quantity:1,unit:"—",unitPrice:purchase.taxableValue,gstRate:purchase.rate,taxableValue:purchase.taxableValue,igst:purchase.igst,cgst:purchase.cgst,sgst:purchase.sgst,totalAmount:purchase.totalAmount}]).map(item=>`<tr><td>${safe(item.description)}</td><td>${safe(item.hsn||"")}</td><td class="num">${safe(item.quantity)}</td><td>${safe(item.unit)}</td><td class="num">${money(item.unitPrice)}</td><td class="num">${money(item.gstRate)}%</td><td class="num">${money(item.taxableValue)}</td><td class="num">${money(item.igst)}</td><td class="num">${money(item.cgst)}</td><td class="num">${money(item.sgst)}</td><td class="num">${money(item.totalAmount)}</td></tr>`).join("")}</tbody></table>
      <div class="total"><div><span>Taxable Value</span><b>₹ ${money(purchase.taxableValue)}</b></div><div><span>IGST</span><b>₹ ${money(purchase.igst)}</b></div><div><span>CGST</span><b>₹ ${money(purchase.cgst)}</b></div><div><span>SGST</span><b>₹ ${money(purchase.sgst)}</b></div><div class="grand"><span>Total Invoice Value</span><span>₹ ${money(purchase.totalAmount)}</span></div></div>
      ${purchase.termsAndConditions?.trim() ? `<section class="terms"><b>Terms &amp; Conditions</b><div>${safe(purchase.termsAndConditions)}</div></section>` : ""}
      <div class="sign">${company?.name ? `<div><b>For ${safe(company.name)}</b></div>` : ""}${(sealUrl || sigUrl) ? `<div class="sig-row">${sealUrl ? `<img src="${safe(sealUrl)}" style="width:${sealW}px;height:${sealH}px;margin-right:${sigUrl ? "-14px" : "0px"};opacity:0.92" alt="Company seal">` : ""}${sigUrl ? `<img src="${safe(sigUrl)}" style="width:${width}px;height:${height}px;object-position:right bottom;position:relative;z-index:1" alt="Authorised signatory signature">` : ""}</div>` : ""}<div><b>Authorised Signatory</b></div></div><div class="footer">This document is generated from the Purchased Invoices records.</div>
      </body></html>`;
  };

  const handlePrint = (purchase: Purchase) => {
    void fetch(`/api/purchases/${purchase.id}`, { cache: "no-store" })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Unable to load purchased invoice details");
        const detail: Purchase = payload;
        setDialog({ type: "view", purchase: detail });
      })
      .catch((error) => {
        setLoadError(error instanceof Error ? error.message : "Unable to load the purchased invoice document.");
      });
  };

  const totalPages = Math.ceil(total / pageSize);

  const columns: ColumnDef<Purchase>[] = [
    {
      accessorKey: "gstNo",
      header: "GST No",
      cell: (info) => {
        const val = info.getValue() as string | null;
        return val ? (
          <span className="bg-muted/50 text-foreground rounded-md px-2 py-0.5 font-mono text-xs">
            {val}
          </span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        );
      },
      size: 160,
    },
    {
      accessorKey: "partyName",
      header: "Vendor Name",
      cell: (info) => (
        <div className="flex items-center gap-3">
          <div className="from-primary/10 to-primary/5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br">
            <ShoppingCart className="text-primary size-4" />
          </div>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => void handleView(info.row.original)}
              className="text-primary max-w-full truncate text-left font-semibold hover:underline"
            >
              {info.row.original.partyName}
            </button>
            <WorkspaceOwner workspace={info.row.original.workspace} />
          </div>
        </div>
      ),
      size: 200,
    },
    {
      accessorKey: "invoiceNo",
      header: "Invoice No",
      cell: (info) => (
        <span className="text-foreground text-sm">{info.getValue() as string}</span>
      ),
      size: 140,
    },
    {
      accessorKey: "invoiceDate",
      header: "Invoice Date",
      cell: (info) => {
        const val = info.getValue() as string;
        if (!val) return <span className="text-muted-foreground/40">—</span>;
        const d = new Date(val);
        return (
          <span className="text-muted-foreground text-sm">
            {d.toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </span>
        );
      },
      size: 120,
    },
    {
      accessorKey: "state",
      header: "State",
      cell: (info) => {
        const val = info.getValue() as string | null;
        return val ? (
          <span className="text-foreground text-sm">{val}</span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        );
      },
      size: 120,
    },
    {
      accessorKey: "rate",
      header: "Rate",
      cell: (info) => (
        <span className="text-foreground text-sm">{Number(info.getValue())}%</span>
      ),
      size: 80,
    },
    {
      accessorKey: "taxableValue",
      header: "Taxable Value",
      cell: (info) => (
        <span className="text-foreground text-sm font-medium">
          ₹{Number(info.getValue()).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      ),
      size: 130,
    },
    {
      accessorKey: "igst",
      header: "IGST",
      cell: (info) => (
        <span className="text-foreground text-sm">
          ₹{Number(info.getValue()).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      ),
      size: 100,
    },
    {
      accessorKey: "cgst",
      header: "CGST",
      cell: (info) => (
        <span className="text-foreground text-sm">
          ₹{Number(info.getValue()).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      ),
      size: 100,
    },
    {
      accessorKey: "sgst",
      header: "SGST",
      cell: (info) => (
        <span className="text-foreground text-sm">
          ₹{Number(info.getValue()).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      ),
      size: 100,
    },
    {
      accessorKey: "totalAmount",
      header: "Total Amount",
      cell: (info) => (
        <span className="text-foreground text-sm font-semibold">
          ₹{Number(info.getValue()).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      ),
      size: 140,
    },
    {
      id: "actions",
      header: "Option",
      cell: (info) => {
        const purchase = info.row.original;
        const canManage =
          user.role === "ADMIN" ||
          canPerform(user.actionPermissions, "purchases", "update") ||
          canPerform(user.actionPermissions, "purchases", "delete");
        return (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleView(purchase)}
              className="text-muted-foreground hover:bg-muted/80 hover:text-foreground inline-flex size-8 items-center justify-center rounded-lg transition-colors"
              title="View Details"
              aria-label={`View purchased invoice ${purchase.invoiceNo}`}
            >
              <Eye className="size-4" />
            </button>
            {canManage && (
              <div className="relative">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (openMenuId === purchase.id) {
                      setOpenMenuId(null);
                    } else {
                      menuTriggerRef.current = e.currentTarget;
                      menuAnchorRef.current = e.currentTarget.getBoundingClientRect();
                      setMenuPos(null);
                      setOpenMenuId(purchase.id);
                    }
                  }}
                  className="text-muted-foreground hover:bg-muted/80 hover:text-foreground inline-flex size-8 items-center justify-center rounded-lg transition-colors"
                  title="More actions"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </div>
            )}
          </div>
        );
      },
      enableSorting: false,
      size: 60,
    },
  ];

  const table = useReactTable({
    data,
    columns,
    state: { sorting, pagination: { pageIndex: page - 1, pageSize } },
    pageCount: totalPages,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      if (typeof updater === "function") {
        const newState = updater({ pageIndex: page - 1, pageSize });
        setPage(newState.pageIndex + 1);
        setPageSize(newState.pageSize);
      }
    },
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
  });

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="text-muted-foreground flex items-center gap-1.5 text-sm">
        <a href={portalBase} className="hover:text-foreground transition-colors">
          Home
        </a>
        <BreadcrumbSep className="size-3.5" />
        <span className="text-foreground font-medium">Purchased Invoices</span>
      </nav>
      {loadError && <p className="text-destructive rounded-lg border p-3 text-sm" role="alert">{loadError}</p>}

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 flex size-11 items-center justify-center rounded-xl">
            <ShoppingCart className="text-primary size-5" />
          </div>
          <div>
            <h1 className="text-foreground text-xl font-bold tracking-tight">Purchased Invoices</h1>
            <p className="text-muted-foreground mt-0.5 text-sm">
              Manage supplier invoices, GST values and printable purchase records
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all",
              showFilters
                ? "border-primary/30 bg-primary/5 text-primary"
                : "border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            )}
          >
            <Filter className="size-4" />
            Filters
          </button>
          {(user.role === "ADMIN" || canPerform(user.actionPermissions, "purchases", "export")) && (
            <button
              onClick={() => handleDownload()}
              disabled={data.length === 0}
              className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all disabled:opacity-40"
            >
              <Download className="size-4" />
              Download Excel
            </button>
          )}
          {(user.role === "ADMIN" || canPerform(user.actionPermissions, "purchases", "create")) && <button
            onClick={() => setDialog({ type: "add" })}
            className="btn-gradient text-primary-foreground inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-all"
          >
            <Plus className="size-4" />
            New Purchased Invoices
          </button>}
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="border-border/60 bg-card animate-fade-in rounded-2xl border p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <span className="text-muted-foreground text-sm font-medium">Search across all fields</span>
            {globalFilter && (
              <button
                onClick={() => setGlobalFilter("")}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Table Card */}
      <div className="border-border/60 bg-card rounded-2xl border shadow-sm">
        {/* Table Toolbar */}
        <div className="border-border/60 flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground text-sm">Show</span>
            <div className="relative">
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="border-border/60 bg-card focus:ring-primary/20 h-9 appearance-none rounded-lg border py-2 pr-8 pl-3 text-sm font-medium focus:ring-2 focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2" />
            </div>
            <span className="text-muted-foreground text-sm">entries</span>
          </div>
          <div className="relative">
            <Search className="text-muted-foreground/50 absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search purchases..."
              className="border-border/60 bg-card focus:ring-primary/20 input-premium h-9 w-full rounded-lg border py-2 pr-4 pl-9 text-sm transition-all focus:ring-2 focus:outline-none sm:w-64"
            />
            {globalFilter && (
              <button
                onClick={() => setGlobalFilter("")}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-border/60 bg-muted/30 border-b">
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      className="text-muted-foreground px-5 py-3 text-left text-xs font-semibold tracking-wider uppercase"
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          className={cn(
                            "flex items-center gap-1.5 transition-colors",
                            header.column.getCanSort() && "hover:text-foreground cursor-pointer"
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {header.column.getCanSort() && (
                            <span className="flex flex-col">
                              {header.column.getIsSorted() === "asc" ? (
                                <ArrowUp className="text-primary size-3" />
                              ) : header.column.getIsSorted() === "desc" ? (
                                <ArrowDown className="text-primary size-3" />
                              ) : (
                                <ArrowUpDown className="size-3 opacity-30" />
                              )}
                            </span>
                          )}
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: pageSize }).map((_, i) => (
                  <tr key={i} className="border-border/40 border-b last:border-0">
                    {columns.map((col, ci) => (
                      <td key={ci} className="px-5 py-3.5">
                        <div className="bg-muted h-4 animate-pulse rounded" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-5 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="bg-muted/50 flex size-14 items-center justify-center rounded-2xl">
                        <ShoppingCart className="text-muted-foreground/40 size-7" />
                      </div>
                      <div>
                        <p className="text-foreground font-medium">No purchases found</p>
                        <p className="text-muted-foreground mt-1 text-sm">
                          {globalFilter
                            ? "Try adjusting your search"
                            : "Get started by adding your first purchase"}
                        </p>
                      </div>
                      {user.role === "ADMIN" && !globalFilter && (
                        <button
                          onClick={() => setDialog({ type: "add" })}
                          className="btn-gradient text-primary-foreground mt-2 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-all"
                        >
                          <Plus className="size-4" />
                          New Purchased Invoices
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "border-border/40 border-b transition-colors last:border-0",
                      index % 2 === 0 ? "hover:bg-muted/30 bg-transparent" : "bg-muted/10 hover:bg-muted/30"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-5 py-3.5 text-sm">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="border-border/60 flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-sm">
            Showing{" "}
            <span className="text-foreground font-medium">
              {total === 0 ? 0 : (page - 1) * pageSize + 1}
            </span>{" "}
            to{" "}
            <span className="text-foreground font-medium">{Math.min(page * pageSize, total)}</span>{" "}
            of <span className="text-foreground font-medium">{total}</span> entries
            {globalFilter && (
              <span className="text-muted-foreground"> (filtered)</span>
            )}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              disabled={page <= 1}
              className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="size-3.5" />
              <ChevronLeft className="-ml-2 size-3.5" />
            </button>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
              Prev
            </button>
            {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
              let pageNum: number;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (page <= 3) {
                pageNum = i + 1;
              } else if (page >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = page - 2 + i;
              }
              return (
                <button
                  key={pageNum}
                  onClick={() => setPage(pageNum)}
                  className={cn(
                    "inline-flex size-9 items-center justify-center rounded-lg text-sm font-semibold transition-all",
                    page === pageNum
                      ? "bg-primary text-primary-foreground shadow-primary/20 shadow-sm"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  )}
                >
                  {pageNum}
                </button>
              );
            })}
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-30"
            >
              Next
              <ChevronRight className="size-4" />
            </button>
            <button
              onClick={() => setPage(totalPages)}
              disabled={page >= totalPages}
              className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="size-3.5" />
              <ChevronRight className="-ml-2 size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Floating Action Menu */}
      {openMenuId !== null && (() => {
        const purchase = data.find((p) => p.id === openMenuId);
        if (!purchase) return null;
        return typeof document !== "undefined" ? createPortal(
          <div
            ref={(node) => {
              menuRef.current = node;
              if (node && menuTriggerRef.current) {
                window.requestAnimationFrame(() => {
                  const menu = menuRef.current;
                  if (!menu) return;
                  const liveRect = menuTriggerRef.current?.isConnected ? menuTriggerRef.current.getBoundingClientRect() : null;
                  const triggerRect = liveRect && liveRect.width > 0 ? liveRect : menuAnchorRef.current;
                  if (!triggerRect) return;
                  const menuRect = menu.getBoundingClientRect();
                  const margin = 8;
                  const gap = 4;
                  const right = triggerRect.right + gap;
                  const leftOfTrigger = triggerRect.left - menuRect.width - gap;
                  const left = right + menuRect.width <= window.innerWidth - margin
                    ? right
                    : leftOfTrigger >= margin
                      ? leftOfTrigger
                      : Math.min(Math.max(margin, triggerRect.right - menuRect.width), Math.max(margin, window.innerWidth - menuRect.width - margin));
                  const below = triggerRect.bottom + gap;
                  const above = triggerRect.top - menuRect.height - gap;
                  const top = below + menuRect.height <= window.innerHeight - margin
                    ? below
                    : above >= margin
                      ? above
                      : Math.min(Math.max(margin, window.innerHeight - menuRect.height - margin), Math.max(margin, below));
                  setMenuPos((current) => current?.top === top && current.left === left ? current : { top, left });
                });
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="border-border/60 bg-popover animate-fade-in fixed z-[100] w-48 rounded-xl border p-1.5 shadow-xl"
            style={{
              top: menuPos?.top,
              left: menuPos?.left,
              visibility: menuPos ? "visible" : "hidden",
              maxHeight: "calc(100dvh - 16px)",
              overflowY: "auto",
            }}
          >
            <button onClick={(e) => { e.stopPropagation(); handlePrint(purchase); setOpenMenuId(null); }} className="text-foreground hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"><Printer className="text-muted-foreground size-4" />Print / PDF</button>
            {(user.role === "ADMIN" || canPerform(user.actionPermissions, "purchases", "update")) && <button
              onClick={(e) => {
                e.stopPropagation();
                setDialog({ type: "edit", purchase });
                setOpenMenuId(null);
              }}
              className="text-foreground hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
            >
              <Pencil className="text-muted-foreground size-4" />
              Edit Purchase
            </button>}
            {(user.role === "ADMIN" || canPerform(user.actionPermissions, "purchases", "export")) && <button
              onClick={(e) => {
                e.stopPropagation();
                handleDownload(purchase);
                setOpenMenuId(null);
              }}
              className="text-foreground hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
            >
              <Download className="text-muted-foreground size-4" />
              Download Excel
            </button>}
            {(user.role === "ADMIN" || canPerform(user.actionPermissions, "purchases", "delete")) && <><div className="bg-border/40 my-1 h-px" />
            <button
              onClick={(e) => {
                e.stopPropagation();
                setDialog({ type: "delete", purchase });
                setOpenMenuId(null);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              <Trash2 className="size-4" />
              Delete
            </button></>}
          </div>,
          document.body
        ) : null;
      })()}

      {/* Dialog Overlay */}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => !actionLoading && setDialog(null)}
          />
          <div
            className={cn(
              "border-border/60 bg-card relative flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl border p-4 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-6",
              dialog.type === "view" ? "max-w-4xl" : dialog.type === "delete" ? "max-w-md" : "max-w-5xl"
            )}
          >
            <div className="mb-4 flex shrink-0 items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl",
                    dialog.type === "add" && "bg-primary/10",
                    dialog.type === "edit" && "bg-blue-500/10",
                    dialog.type === "view" && "bg-primary/10",
                    dialog.type === "delete" && "bg-red-500/10"
                  )}
                >
                  {dialog.type === "add" && <Plus className="text-primary size-4.5" />}
                  {dialog.type === "edit" && <Pencil className="size-4.5 text-blue-600" />}
                  {dialog.type === "view" && <Eye className="text-primary size-4.5" />}
                  {dialog.type === "delete" && <Trash2 className="size-4.5 text-red-600" />}
                </div>
                <h2 className="text-foreground text-lg font-semibold">
                  {dialog.type === "add" && "Add Purchased Invoices"}
                  {dialog.type === "edit" && "Edit Purchase"}
                  {dialog.type === "view" && "Purchased Invoice Details"}
                  {dialog.type === "delete" && "Delete Purchase"}
                </h2>
              </div>
              {!actionLoading && (
                <button
                  onClick={() => setDialog(null)}
                  className="text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex size-8 items-center justify-center rounded-lg transition-colors"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {(dialog.type === "add" || dialog.type === "edit") && (
              <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                {dialog.type === "add" ? (
                  <PurchaseForm
                    onSubmit={handleAdd}
                    onCancel={() => setDialog(null)}
                    isLoading={actionLoading}
                  />
                ) : (
                  <PurchaseForm
                    purchase={dialog.purchase}
                    onSubmit={handleEdit}
                    onCancel={() => setDialog(null)}
                    isLoading={actionLoading}
                  />
                )}
              </div>
            )}
            {dialog.type === "view" && (
              <div className="space-y-3">
                <div className="flex justify-end gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => document.querySelector<HTMLIFrameElement>("#purchased-invoice-preview iframe")?.contentWindow?.print()}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                  >
                    <Printer className="size-4" />
                    Print / Save PDF
                  </button>
                </div>
                <div id="purchased-invoice-preview" className="overflow-y-auto rounded-lg border bg-white">
                  <iframe
                    title={`Purchased Invoice ${dialog.purchase.invoiceNo}`}
                    srcDoc={buildPurchaseDocumentHtml(dialog.purchase)}
                    className="block h-[calc(100vh-220px)] w-full border-0 bg-white"
                  />
                </div>
              </div>
            )}
            {dialog.type === "delete" && (
              <div className="space-y-5">
                <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                  <p className="text-muted-foreground text-sm">
                    Are you sure you want to delete the purchase from{" "}
                    <span className="text-foreground font-semibold">{dialog.purchase.partyName}</span>{" "}
                    (Invoice: {dialog.purchase.invoiceNo})? This action cannot be undone.
                  </p>
                </div>
                <div className="border-border/60 flex justify-end gap-3 border-t pt-5">
                  <button
                    onClick={() => setDialog(null)}
                    disabled={actionLoading}
                    className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDelete}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <RefreshCw className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                    Delete Purchase
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-foreground text-sm font-medium">{value || "—"}</dd>
    </div>
  );
}

function formatPurchaseAmount(value: number | string) {
  return `₹${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
