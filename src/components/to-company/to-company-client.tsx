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
import type { ToCompany } from "@/lib/data";
import type { ToCompanyFormData } from "@/lib/validations";
import { cn } from "@/lib/utils";
import { ToCompanyForm } from "@/components/to-company/to-company-form";
import { ToCompanyView } from "@/components/to-company/to-company-view";
import { WorkspaceOwner } from "@/components/superadmin/workspace-owner";
import { useSession } from "@/components/auth/session-provider";
import { canPerform } from "@/lib/permissions";
import { downloadRowsAsCsv } from "@/lib/client-export";
import {
  Send,
  Plus,
  Pencil,
  Eye,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  ChevronRight as BreadcrumbSep,
  Download,
  Filter,
  RotateCcw,
  MoreHorizontal,
  Building2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
} from "lucide-react";

interface ToCompanyStats {
  totalToCompanies: number;
  gstUpdatedCount: number;
  unregisteredCount: number;
}

type DialogMode =
  | null
  | { type: "add" }
  | { type: "edit"; company: ToCompany }
  | { type: "view"; company: ToCompany }
  | { type: "delete"; company: ToCompany };

export function ToCompanyClient() {
  const pathname = usePathname();
  const portalBase = pathname.startsWith("/superadmin") ? "/superadmin" : "/dashboard";
  const { user } = useSession();
  const [data, setData] = useState<ToCompany[]>([]);
  const [stats, setStats] = useState<ToCompanyStats>({
    totalToCompanies: 0,
    gstUpdatedCount: 0,
    unregisteredCount: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [gstFilter, setGstFilter] = useState("all");
  const [dialog, setDialog] = useState<DialogMode>(null);
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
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
        gst: gstFilter,
        sortBy: sortField,
        sortOrder,
      });
      const res = await fetch(`/api/to-companies?${params}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load to companies");
      setData(json.data);
      setTotal(json.total);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load to companies");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sorting, globalFilter, gstFilter]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch("/api/to-companies/stats");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load to-company statistics");
      setStats(json);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load to-company statistics");
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    setPage(1);
  }, [globalFilter, gstFilter, pageSize]);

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

  const handleAdd = async (formData: ToCompanyFormData) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/to-companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setDialog(null);
        fetchData();
        fetchStats();
      }
      return res.ok;
    } finally {
      setActionLoading(false);
    }
  };

  const handleEdit = async (formData: ToCompanyFormData) => {
    if (dialog?.type !== "edit") return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/to-companies/${dialog.company.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setDialog(null);
        fetchData();
        fetchStats();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (dialog?.type !== "delete") return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/to-companies/${dialog.company.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDialog(null);
        fetchData();
        fetchStats();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleExport = () => downloadRowsAsCsv("to-companies.csv", data as unknown as Array<Record<string, unknown>>);

  const totalPages = Math.ceil(total / pageSize);

  const columns: ColumnDef<ToCompany>[] = [
    {
      id: "srNo",
      header: "#",
      cell: (info) => (
        <span className="text-muted-foreground font-medium">
          {(page - 1) * pageSize + info.row.index + 1}
        </span>
      ),
      size: 50,
    },
    {
      accessorKey: "name",
      header: "Company Name",
      cell: (info) => (
        <div className="flex items-center gap-3">
          <div className="from-primary/10 to-primary/5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br">
            <Building2 className="text-primary size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-foreground truncate font-semibold">{info.row.original.name}</p>
            <WorkspaceOwner workspace={info.row.original.workspace} />
            {info.row.original.vendorCode && (
              <p className="text-muted-foreground truncate text-xs">
                Vendor: {info.row.original.vendorCode}
              </p>
            )}
          </div>
        </div>
      ),
      size: 260,
    },
    {
      accessorKey: "gstNo",
      header: "GST No",
      cell: (info) => {
        const val = info.getValue() as string;
        return val ? (
          <span className="bg-muted/50 text-foreground rounded-md px-2 py-0.5 font-mono text-xs">
            {val}
          </span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        );
      },
      size: 180,
    },
    {
      accessorKey: "vendorCode",
      header: "Vendor Code",
      cell: (info) => {
        const val = info.getValue() as string;
        return val ? (
          <span className="bg-primary/10 text-primary rounded-md px-2 py-0.5 text-xs font-semibold">
            {val}
          </span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        );
      },
      size: 140,
    },
    {
      accessorKey: "date",
      header: "Date",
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
      id: "actions",
      header: "Option",
      cell: (info) => {
        if (user.role !== "ADMIN" && !canPerform(user.actionPermissions, "to-companies", "update") && !canPerform(user.actionPermissions, "to-companies", "delete")) return null;
        const company = info.row.original;
        return (
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (openMenuId === company.id) {
                  setOpenMenuId(null);
                } else {
                  menuTriggerRef.current = e.currentTarget;
                  menuAnchorRef.current = e.currentTarget.getBoundingClientRect();
                  setMenuPos(null);
                  setOpenMenuId(company.id);
                }
              }}
              className="text-muted-foreground hover:bg-muted/80 hover:text-foreground inline-flex size-8 items-center justify-center rounded-lg transition-colors"
              title="More actions"
            >
              <MoreHorizontal className="size-4" />
            </button>
            {openMenuId === company.id && (
              typeof document !== "undefined" && createPortal(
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
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDialog({ type: "view", company });
                    setOpenMenuId(null);
                  }}
                  className="text-foreground hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                >
                  <Eye className="text-muted-foreground size-4" />
                  View Details
                </button>
                {(user.role === "ADMIN" || canPerform(user.actionPermissions, "to-companies", "update")) && <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDialog({ type: "edit", company });
                    setOpenMenuId(null);
                  }}
                  className="text-foreground hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                >
                  <Pencil className="text-muted-foreground size-4" />
                  Edit Company
                </button>}
                {(user.role === "ADMIN" || canPerform(user.actionPermissions, "to-companies", "delete")) && <><div className="bg-border/40 my-1 h-px" />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDialog({ type: "delete", company });
                    setOpenMenuId(null);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  <Trash2 className="size-4" />
                  Delete
                </button></>}
              </div>,
              document.body
              )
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
    state: { sorting, pagination: { pageIndex: page - 1, pageSize }, rowSelection },
    pageCount: totalPages,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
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
        <span className="text-foreground font-medium">To Company (Sales)</span>
      </nav>
      {loadError && <p className="text-destructive rounded-lg border p-3 text-sm" role="alert">{loadError}</p>}

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 flex size-11 items-center justify-center rounded-xl">
            <Send className="text-primary size-5" />
          </div>
          <div>
            <h1 className="text-foreground text-xl font-bold tracking-tight">To Company (Sales)</h1>
            <p className="text-muted-foreground mt-0.5 text-sm">
              Manage your vendor companies and their details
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
          {(user.role === "ADMIN" || canPerform(user.actionPermissions, "to-companies", "export")) && (
            <button onClick={handleExport} disabled={data.length === 0} className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all disabled:opacity-40">
              <Download className="size-4" />
              Export
            </button>
          )}
          {(user.role === "ADMIN" || canPerform(user.actionPermissions, "to-companies", "create")) && <button
            onClick={() => setDialog({ type: "add" })}
            className="btn-gradient text-primary-foreground inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-all"
          >
            <Plus className="size-4" />
            New To Company (Sales)
          </button>}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Total To Companies",
            value: stats.totalToCompanies,
            icon: Send,
            color: "text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-500/10",
            iconColor: "text-blue-600 dark:text-blue-400",
          },
          {
            label: "GST Updated",
            value: stats.gstUpdatedCount,
            icon: CheckCircle2,
            color: "text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-500/10",
            iconColor: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Unregistered",
            value: stats.unregisteredCount,
            icon: AlertTriangle,
            color: "text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-500/10",
            iconColor: "text-amber-600 dark:text-amber-400",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="border-border/60 bg-card group rounded-2xl border p-5 transition-all duration-200 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium">{card.label}</p>
                <p className="text-foreground mt-1.5 text-2xl font-bold tracking-tight">
                  {loading ? (
                    <span className="bg-muted inline-block h-7 w-12 animate-pulse rounded" />
                  ) : (
                    card.value
                  )}
                </p>
              </div>
              <div
                className={cn(
                  "flex size-11 items-center justify-center rounded-xl transition-transform group-hover:scale-110",
                  card.color
                )}
              >
                <card.icon className={cn("size-5", card.iconColor)} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="border-border/60 bg-card animate-fade-in rounded-2xl border p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-sm font-medium">GST:</span>
              <div className="relative">
                <select
                  value={gstFilter}
                  onChange={(e) => setGstFilter(e.target.value)}
                  className="border-border/60 bg-card focus:ring-primary/20 h-9 appearance-none rounded-lg border py-2 pr-8 pl-3 text-sm focus:ring-2 focus:outline-none"
                >
                  <option value="all">All</option>
                  <option value="registered">Registered</option>
                  <option value="unregistered">Unregistered</option>
                </select>
                <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2" />
              </div>
            </div>
            {gstFilter !== "all" && (
              <button
                onClick={() => setGstFilter("all")}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
              >
                <RotateCcw className="size-3.5" />
                Reset filters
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
            {Object.keys(rowSelection).length > 0 && (
              <span className="bg-primary/10 text-primary animate-fade-in inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold">
                {Object.keys(rowSelection).length} selected
              </span>
            )}
          </div>
          <div className="relative">
            <Search className="text-muted-foreground/50 absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search to companies..."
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
                    {columns.map((_, ci) => (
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
                        <Send className="text-muted-foreground/40 size-7" />
                      </div>
                      <div>
                        <p className="text-foreground font-medium">No to companies found</p>
                        <p className="text-muted-foreground mt-1 text-sm">
                          {globalFilter
                            ? "Try adjusting your search terms"
                            : "Get started by adding your first vendor company"}
                        </p>
                      </div>
                      {user.role === "ADMIN" && !globalFilter && (
                        <button
                          onClick={() => setDialog({ type: "add" })}
                          className="btn-gradient text-primary-foreground mt-2 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-all"
                        >
                          <Plus className="size-4" />
                          New To Company (Sales)
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row, index) => (
                  <tr
                    key={row.id}
                    onClick={() => setDialog({ type: "view", company: row.original })}
                    className={cn(
                      "border-border/40 cursor-pointer border-b transition-colors last:border-0",
                      row.getIsSelected()
                        ? "bg-primary/5"
                        : index % 2 === 0
                          ? "hover:bg-muted/30 bg-transparent"
                          : "bg-muted/10 hover:bg-muted/30"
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
            {globalFilter && <span className="text-muted-foreground"> (filtered)</span>}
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
              dialog.type === "delete" ? "max-w-md" : "max-w-3xl"
            )}
          >
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl",
                    dialog.type === "add" && "bg-primary/10",
                    dialog.type === "edit" && "bg-blue-500/10",
                    dialog.type === "view" && "bg-amber-500/10",
                    dialog.type === "delete" && "bg-red-500/10"
                  )}
                >
                  {dialog.type === "add" && <Plus className="text-primary size-4.5" />}
                  {dialog.type === "edit" && <Pencil className="size-4.5 text-blue-600" />}
                  {dialog.type === "view" && <Eye className="size-4.5 text-amber-600" />}
                  {dialog.type === "delete" && <Trash2 className="size-4.5 text-red-600" />}
                </div>
                <h2 className="text-foreground text-lg font-semibold">
                  {dialog.type === "add" && "Add New To Company (Sales)"}
                  {dialog.type === "edit" && "Edit To Company (Sales)"}
                  {dialog.type === "view" && "To Company (Sales) Details"}
                  {dialog.type === "delete" && "Delete To Company (Sales)"}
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

            {dialog.type === "add" && (
              <ToCompanyForm
                onSubmit={handleAdd}
                onCancel={() => setDialog(null)}
                isLoading={actionLoading}
              />
            )}
            {dialog.type === "edit" && (
              <ToCompanyForm
                company={dialog.company}
                onSubmit={handleEdit}
                onCancel={() => setDialog(null)}
                isLoading={actionLoading}
              />
            )}
            {dialog.type === "view" && (
              <ToCompanyView company={dialog.company} onClose={() => setDialog(null)} />
            )}
            {dialog.type === "delete" && (
              <div className="space-y-5">
                <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                  <p className="text-muted-foreground text-sm">
                    Are you sure you want to delete{" "}
                    <span className="text-foreground font-semibold">{dialog.company.name}</span>?
                    This action cannot be undone and all associated data will be permanently
                    removed.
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
                    Delete Company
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
