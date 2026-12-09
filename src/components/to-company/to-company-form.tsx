"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toCompanySchema, type ToCompanyFormData } from "@/lib/validations";
import type { ToCompany } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Building2,
  CalendarDays,
  FileText,
  Hash,
  Mail,
  MapPin,
  MapPinned,
  Save,
  X,
  Loader2,
  AlertCircle,
  type LucideIcon,
} from "lucide-react";

interface ToCompanyFormProps {
  company?: ToCompany;
  onSubmit: (data: ToCompanyFormData) => void | Promise<boolean | void>;
  onCancel: () => void;
  isLoading?: boolean;
}

const fieldClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 hover:border-slate-300 focus-visible:border-blue-500 focus-visible:ring-4 focus-visible:ring-blue-500/10";

function normalizeDateInput(value?: string | Date | null): string {
  if (!value) return new Date().toISOString().split("T")[0];
  const raw = typeof value === "string" ? value : value.toISOString();
  return raw.includes("T") ? raw.split("T")[0] : raw.slice(0, 10);
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-4 flex items-center gap-3 border-b border-blue-100 pb-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-bold tracking-tight text-slate-900">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
    </div>
  );
}

export function ToCompanyForm({ company, onSubmit, onCancel, isLoading }: ToCompanyFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ToCompanyFormData>({
    resolver: zodResolver(toCompanySchema),
    defaultValues: {
      name: company?.name ?? "",
      gstNo: company?.gstNo ?? "",
      vendorCode: company?.vendorCode ?? "",
      email: company?.email ?? "",
      address: company?.address ?? "",
      state: company?.state ?? "",
      stateCode: company?.stateCode ?? "",
      date: normalizeDateInput(company?.date),
    },
  });

  useEffect(() => {
    if (!company) return;
    reset({
      name: company.name ?? "",
      gstNo: company.gstNo ?? "",
      vendorCode: company.vendorCode ?? "",
      email: company.email ?? "",
      address: company.address ?? "",
      state: company.state ?? "",
      stateCode: company.stateCode ?? "",
      date: normalizeDateInput(company.date),
    });
  }, [company, reset]);

  const handleSubmitForm = async (data: ToCompanyFormData) => {
    setServerError(null);
    const result = await onSubmit(data);
    if (result === false) {
      setServerError("A To Company (Sales) record with this name already exists");
    }
  };

  return (
    <form onSubmit={handleSubmit(handleSubmitForm)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain rounded-xl bg-slate-50/70 p-3 sm:p-5">
        {serverError && (
          <div
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading
            icon={Building2}
            title="Customer / Sales Company Identity"
            description="Buyer name, registration date, vendor code, and billing email"
          />

          <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="name" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Building2 className="size-3.5 text-blue-700" />
                Company Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="name"
                placeholder="Enter buyer / company name"
                className={fieldClass}
                {...register("name")}
                aria-invalid={!!errors.name}
              />
              {errors.name && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="date" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <CalendarDays className="size-3.5 text-blue-700" />
                Date <span className="text-red-500">*</span>
              </Label>
              <Input
                id="date"
                type="date"
                className={fieldClass}
                {...register("date")}
                aria-invalid={!!errors.date}
              />
              {errors.date && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.date.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vendorCode" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Hash className="size-3.5 text-blue-700" />
                Vendor Code
              </Label>
              <Input
                id="vendorCode"
                placeholder="Enter vendor / customer code"
                className={fieldClass}
                {...register("vendorCode")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Mail className="size-3.5 text-blue-700" />
                Email
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter email address"
                className={fieldClass}
                {...register("email")}
                aria-invalid={!!errors.email}
              />
              {errors.email && (
                <p className="text-xs text-red-600" role="alert">
                  {errors.email.message}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading
            icon={MapPinned}
            title="GST & Billing Location"
            description="Tax registration and state code used for CGST/SGST vs IGST calculation"
          />

          <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="gstNo" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <FileText className="size-3.5 text-blue-700" />
                GST No
              </Label>
              <Input
                id="gstNo"
                placeholder="Enter 15-character GSTIN"
                className={`${fieldClass} font-mono uppercase`}
                {...register("gstNo")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="state" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <MapPinned className="size-3.5 text-blue-700" />
                State
              </Label>
              <Input
                id="state"
                placeholder="e.g. Tamil Nadu"
                className={fieldClass}
                {...register("state")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="stateCode" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Hash className="size-3.5 text-blue-700" />
                State Code
              </Label>
              <Input
                id="stateCode"
                placeholder="e.g. 33"
                maxLength={5}
                className={fieldClass}
                {...register("stateCode")}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="address" className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <MapPin className="size-3.5 text-blue-700" />
                Address
              </Label>
              <textarea
                id="address"
                rows={3}
                placeholder="Enter full billing / shipping address"
                {...register("address")}
                className={`${fieldClass} h-auto min-h-[84px] resize-y py-2.5`}
              />
            </div>
          </div>
        </section>
      </div>

      <div className="mt-4 flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white pt-4 sm:flex-row sm:items-center sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isLoading}
          className="h-10 w-full rounded-xl border-slate-200 px-4 text-slate-700 hover:bg-slate-50 sm:w-auto"
        >
          <X className="size-4" />
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isLoading}
          className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 px-5 font-semibold text-white shadow-md shadow-blue-600/20 hover:from-blue-700 hover:to-indigo-800 sm:w-auto"
        >
          {isLoading ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {company ? "Update Company" : "Add Company"}
        </Button>
      </div>
    </form>
  );
}
