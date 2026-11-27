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
import type { Company } from "@/lib/data";
import type { CompanyFormData } from "@/lib/validations";
import { cn } from "@/lib/utils";
import { CompanyForm } from "@/components/company/company-form";
import { CompanyView } from "@/components/company/company-view";
import { WorkspaceOwner } from "@/components/superadmin/workspace-owner";
import { useSession } from "@/components/auth/session-provider";
import { canPerform } from "@/lib/permissions";
import { downloadRowsAsCsv } from "@/lib/client-export";
import {
  Building2,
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
  ShieldCheck,
  ShieldOff,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
} from "lucide-react";

interface CompanyStats {
  totalCompanies: number;
  activeCount: number;
  inactiveCount: number;
  gstUpdatedCount: number;
  pendingCount: number;
  suspendedCount: number;
}

type DialogMode =
  | null
  | { type: "add" }
  | { type: "edit"; company: Company }
  | { type: "view"; company: Company }
  | { type: "delete"; company: Company };

export function CompaniesClient() {
  const pathname = usePathname();
  const portalBase = pathname.startsWith("/superadmin") ? "/superadmin" : "/dashboard";
  const { user } = useSession();
  const [data, setData] = useState<Company[]>([]);
  const [stats, setStats] = useState<CompanyStats>({
    totalCompanies: 0,
    activeCount: 0,
    inactiveCount: 0,
    gstUpdatedCount: 0,
    pendingCount: 0,
    suspendedCount: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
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
        status: statusFilter,
        gst: gstFilter,
        sortBy: sortField,
        sortOrder,
      });
      const res = await fetch(`/api/companies?${params}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load companies");
      setData(json.data);
      setTotal(json.total);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load companies");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sorting, globalFilter, statusFilter, gstFilter]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch("/api/companies/stats");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load company statistics");
      setStats(json);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load company statistics");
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
  }, [globalFilter, statusFilter, gstFilter, pageSize]);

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

  const positionMenu = useCallback((trigger: HTMLButtonElement, menu: HTMLDivElement) => {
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
    const above = triggerRect.top - menuRect.height - gap;
    const preferredTop = below + menuRect.height <= window.innerHeight - margin
      ? below
      : above >= margin
        ? above
        : below;
    const maxTop = Math.max(margin, window.innerHeight - menuRect.height - margin);
    const top = Math.min(maxTop, Math.max(margin, preferredTop));
    setMenuPos((current) => current !== null && current.top === top && current.left === left ? current : { top, left });
  }, []);

  useLayoutEffect(() => {
    if (openMenuId === null) return;
    const updatePosition = () => {
      const menu = menuRef.current;
      const trigger = menuTriggerRef.current;
      if (menu && trigger) positionMenu(trigger, menu);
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
  }, [openMenuId, positionMenu]);

  const handleAdd = async (formData: CompanyFormData) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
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

  const handleEdit = async (formData: CompanyFormData) => {
    if (dialog?.type !== "edit") return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/companies/${dialog.company.id}`, {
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
      const res = await fetch(`/api/companies/${dialog.company.id}`, {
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

  const handleToggleStatus = async (company: Company) => {
    setActionLoading(true);
    try {
      const newStatus = company.status === "active" ? "inactive" : "active";
      const res = await fetch(`/api/companies/${company.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: company.name,
          gstNo: company.gstNo,
          email: company.email,
          date: company.date,
          status: newStatus,
          ssiNo: company.ssiNo,
          panNo: company.panNo,
          phone: company.phone,
          esiNo: company.esiNo,
          address: company.address,
          epfNo: company.epfNo,
        }),
      });
      if (res.ok) {
        fetchData();
        fetchStats();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleExport = () => downloadRowsAsCsv("companies.csv", data as unknown as Array<Record<string, unknown>>);

  const totalPages = Math.ceil(total / pageSize);

  const columns: ColumnDef<Company>[] = [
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
    
          </div>
        </div>
      ),
      size: 240,
    },
    {
      accessorKey: "gstNo",
      header: "GSTIN",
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
      accessorKey: "phone",
      header: "Phone",
      cell: (info) => {
        const val = info.getValue() as string;
        return val ? (
          <span className="text-foreground text-sm">{val}</span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        );
      },
      size: 130,
    },
    {
      accessorKey: "email",
      header: "Email",
      cell: (info) => {
        const val = info.getValue() as string;
        return val ? (
          <span className="text-foreground text-sm">{val}</span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        );
      },
      size: 200,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: (info) => {
        const val = (info.getValue() as string) || "active";
        const statusConfig: Record<string, { label: string; className: string }> = {
          active: {
            label: "Active",
            className:
              "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20",
          },
          inactive: {
            label: "Inactive",
            className:
              "bg-slate-50 text-slate-700 ring-slate-600/20 dark:bg-slate-500/10 dark:text-slate-400 dark:ring-slate-400/20",
          },
          pending: {
            label: "Pending",
            className:
              "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-400/20",
          },
          suspended: {
            label: "Suspended",
            className:
              "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-400 dark:ring-red-400/20",
          },
        };
        const config = statusConfig[val] || statusConfig.active;
        return (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
              config.className
            )}
          >
            {config.label}
          </span>
        );
      },
      size: 110,
    },
    {
      accessorKey: "date",
      header: "Date Added",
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
        if (user.role !== "ADMIN" && !canPerform(user.actionPermissions, "companies", "update") && !canPerform(user.actionPermissions, "companies", "delete")) return null;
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
                    window.requestAnimationFrame(() => positionMenu(menuTriggerRef.current!, node));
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
                {(user.role === "ADMIN" || canPerform(user.actionPermissions, "companies", "update")) && <button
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
                {(user.role === "ADMIN" || canPerform(user.actionPermissions, "companies", "update")) && <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleStatus(company);
                    setOpenMenuId(null);
                  }}
                  disabled={actionLoading}
                  className="text-foreground hover:bg-muted/60 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {company.status === "active" ? (
                    <ShieldOff className="text-muted-foreground size-4" />
                  ) : (
                    <ShieldCheck className="text-muted-foreground size-4" />
                  )}
                  {company.status === "active" ? "Deactivate" : "Activate"}
                </button>}
                {(user.role === "ADMIN" || canPerform(user.actionPermissions, "companies", "delete")) && <><div className="bg-border/40 my-1 h-px" />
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
        <span className="text-foreground font-medium">Company</span>
      </nav>
      {loadError && <p className="text-destructive rounded-lg border p-3 text-sm" role="alert">{loadError}</p>}

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 flex size-11 items-center justify-center rounded-xl">
            <Building2 className="text-primary size-5" />
          </div>
          <div>
            <h1 className="text-foreground text-xl font-bold tracking-tight">Company</h1>
            <p className="text-muted-foreground mt-0.5 text-sm">
              Manage your registered companies and their details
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
          {(user.role === "ADMIN" || canPerform(user.actionPermissions, "companies", "export")) && (
            <button onClick={handleExport} disabled={data.length === 0} className="border-border/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all disabled:opacity-40">
              <Download className="size-4" />
              Export
            </button>
          )}
          {(user.role === "ADMIN" || canPerform(user.actionPermissions, "companies", "create")) && <button
            onClick={() => setDialog({ type: "add" })}
            className="btn-gradient text-primary-foreground inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-all"
          >
            <Plus className="size-4" />
            New Company
          </button>}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Companies",
            value: stats.totalCompanies,
            icon: Building2,
            color: "text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-500/10",
            iconColor: "text-blue-600 dark:text-blue-400",
          },
          {
            label: "Active",
            value: stats.activeCount,
            icon: CheckCircle2,
            color: "text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-500/10",
            iconColor: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "GSTIN Updated",
            value: stats.gstUpdatedCount,
            icon: ShieldCheck,
            color: "text-violet-600 bg-violet-50 dark:text-violet-400 dark:bg-violet-500/10",
            iconColor: "text-violet-600 dark:text-violet-400",
          },
          {
            label: "Inactive",
            value: stats.inactiveCount,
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
              <span className="text-muted-foreground text-sm font-medium">Status:</span>
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="border-border/60 bg-card focus:ring-primary/20 h-9 appearance-none rounded-lg border py-2 pr-8 pl-3 text-sm focus:ring-2 focus:outline-none"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Suspended</option>
                </select>
                <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2" />
              </div>
            </div>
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
            {(statusFilter !== "all" || gstFilter !== "all") && (
              <button
                onClick={() => {
                  setStatusFilter("all");
                  setGstFilter("all");
                }}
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
              placeholder="Search companies..."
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
                        <Building2 className="text-muted-foreground/40 size-7" />
                      </div>
                      <div>
                        <p className="text-foreground font-medium">No companies found</p>
                        <p className="text-muted-foreground mt-1 text-sm">
                          {globalFilter || statusFilter !== "all"
                            ? "Try adjusting your search or filters"
                            : "Get started by adding your first company"}
                        </p>
                      </div>
                      {user.role === "ADMIN" && !globalFilter && statusFilter === "all" && (
                        <button
                          onClick={() => setDialog({ type: "add" })}
                          className="btn-gradient text-primary-foreground mt-2 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-all"
                        >
                          <Plus className="size-4" />
                          New Company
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
            {(globalFilter || statusFilter !== "all") && (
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

      {/* Dialog Overlay */}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-2 sm:p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => !actionLoading && setDialog(null)}
          />
          <div
            className={cn(
              "relative mx-4 flex w-full flex-col overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl",
              dialog.type === "add" || dialog.type === "edit"
                ? "my-2 h-[calc(100dvh-32px)] max-h-[calc(100dvh-32px)] sm:my-4 sm:h-[calc(100dvh-64px)] sm:max-h-[calc(100dvh-64px)] max-w-5xl"
                : "max-h-[90vh] max-w-2xl border-border/60 p-6"
            )}
          >
            <div
              className={cn(
                "flex shrink-0 items-center justify-between px-5 py-4 sm:px-6",
                (dialog.type === "add" || dialog.type === "edit") &&
                  "bg-gradient-to-r from-blue-800 via-blue-900 to-indigo-950 text-white",
                dialog.type !== "add" && dialog.type !== "edit" && "border-b border-border/60 bg-card"
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    (dialog.type === "add" || dialog.type === "edit") && "bg-blue-500/30 text-white ring-1 ring-white/20",
                    dialog.type === "view" && "bg-amber-500/10",
                    dialog.type === "delete" && "bg-red-500/10"
                  )}
                >
                  {dialog.type === "add" && <Building2 className="size-5" />}
                  {dialog.type === "edit" && <Pencil className="size-5" />}
                  {dialog.type === "view" && <Eye className="size-4.5 text-amber-600" />}
                  {dialog.type === "delete" && <Trash2 className="size-4.5 text-red-600" />}
                </div>
                <div className="min-w-0">
                  <h2 className={cn("truncate text-lg font-bold", (dialog.type === "add" || dialog.type === "edit") ? "text-white" : "text-foreground")}>
                    {dialog.type === "add" && "Add New Company"}
                    {dialog.type === "edit" && "Edit Company"}
                    {dialog.type === "view" && "Company Details"}
                    {dialog.type === "delete" && "Delete Company"}
                  </h2>
                  {(dialog.type === "add" || dialog.type === "edit") && (
                    <p className="mt-0.5 text-xs text-blue-100 sm:text-sm">
                      {dialog.type === "add"
                        ? "Create a new company with business, tax and contact details"
                        : "Update your company profile and registration details"}
                    </p>
                  )}
                </div>
              </div>
              {!actionLoading && (
                <button
                  onClick={() => setDialog(null)}
                  aria-label="Close dialog"
                  className={cn(
                    "inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
                    (dialog.type === "add" || dialog.type === "edit")
                      ? "bg-white/15 text-white hover:bg-white/25"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  )}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {dialog.type === "add" && (
              <CompanyForm
                onSubmit={handleAdd}
                onCancel={() => setDialog(null)}
                isLoading={actionLoading}
              />
            )}
            {dialog.type === "edit" && (
              <CompanyForm
                company={dialog.company}
                onSubmit={handleEdit}
                onCancel={() => setDialog(null)}
                isLoading={actionLoading}
              />
            )}
            {dialog.type === "view" && (
              <CompanyView company={dialog.company} onClose={() => setDialog(null)} />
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
