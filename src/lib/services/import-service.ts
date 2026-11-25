import * as XLSX from "xlsx";
import { parse } from "csv-parse/sync";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type ImportModule =
  | "companies"
  | "to-companies"
  | "vendors"
  | "products"
  | "invoices"
  | "delivery-challans"
  | "purchase-orders"
  | "purchases"
  | "referrals";

export interface ImportResult {
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
}

function parseFileContent(buffer: Buffer, fileType: string): Record<string, unknown>[] {
  switch (fileType) {
    case "json": {
      const text = buffer.toString("utf-8");
      const data: unknown = JSON.parse(text);
      if (Array.isArray(data) && data.every((row) => row && typeof row === "object")) {
        return data as Record<string, unknown>[];
      }
      if (data && typeof data === "object") return [data as Record<string, unknown>];
      throw new Error("JSON import must contain an object or an array of objects");
    }
    case "csv": {
      const text = buffer.toString("utf-8");
      const records = parse(text, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
      return records as Record<string, unknown>[];
    }
    case "xlsx":
    case "xls": {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) return [];
      const sheet = workbook.Sheets[sheetName];
      return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
    }
    default:
      throw new Error(`Unsupported file type: ${fileType}`);
  }
}

function mapRowToModel(
  row: Record<string, unknown>,
  module: ImportModule,
  columnMapping?: Record<string, string>
): Record<string, unknown> | null {
  const normalized = { ...row };
  if (columnMapping) {
    for (const [sourceColumn, targetField] of Object.entries(columnMapping)) {
      if (targetField && sourceColumn in row) normalized[targetField] = row[sourceColumn];
    }
  }
  const v = (key: string, ...aliases: string[]) =>
    normalized[key] ?? aliases.map((alias) => normalized[alias]).find((value) => value !== undefined && value !== "");
  const text = (key: string, ...aliases: string[]) => String(v(key, ...aliases) ?? "").trim();
  if (module === "companies") {
    return {
      name: String(row.name || row.Name || row.company_name || "").trim(),
      gstNo: String(row.gstNo || row.gst_no || row.GST || "").trim(),
      email: String(row.email || row.Email || "").trim(),
      date: parseDate(row.date || row.Date),
      ssiNo: String(row.ssiNo || row.ssi_no || "").trim(),
      panNo: String(row.panNo || row.pan_no || row.PAN || "").trim(),
      phone: String(row.phone || row.Phone || "").trim(),
      esiNo: String(row.esiNo || row.esi_no || "").trim(),
      address: String(row.address || row.Address || "").trim(),
      epfNo: String(row.epfNo || row.epf_no || "").trim(),
      state: String(row.state || row.State || "").trim(),
      stateCode: String(row.stateCode || row.state_code || "").trim(),
      bankHolderName: String(row.bankHolderName || row.bank_holder_name || "").trim(),
      bankAccountNumber: String(row.bankAccountNumber || row.bank_account_number || "").trim(),
      bankIfscCode: String(row.bankIfscCode || row.bank_ifsc_code || "").trim(),
      bankName: String(row.bankName || row.bank_name || "").trim(),
      bankBranchName: String(row.bankBranchName || row.bank_branch_name || "").trim(),
      website: String(row.website || row.Website || "").trim(),
      status: String(row.status || "active").trim(),
    };
  }
  if (module === "to-companies") {
    return {
      name: String(row.name || row.Name || row.company_name || "").trim(),
      gstNo: String(row.gstNo || row.gst_no || row.GST || "").trim(),
      vendorCode: String(row.vendorCode || row.vendor_code || row.VendorCode || "").trim(),
      email: String(row.email || row.Email || "").trim(),
      address: String(row.address || row.Address || "").trim(),
      state: String(row.state || row.State || "").trim(),
      stateCode: String(row.stateCode || row.state_code || "").trim(),
      date: parseDate(row.date || row.Date),
    };
  }
  if (module === "referrals") {
    return {
      name: String(row.name || row.Name || "").trim(),
      email: String(row.email || row.Email || "").trim(),
      mobile: String(row.mobile || row.Mobile || row.phone || "").trim(),
      date: parseDate(row.date || row.Date),
    };
  }
  if (module === "vendors") {
    const name = text("name", "Name", "Vendor Name");
    if (!name) return null;
    return {
      name,
      gstin: text("gstin", "GST", "GSTIN") || null,
      email: text("email", "Email") || null,
      mobile: text("mobile", "Mobile", "Phone") || null,
      addressLine1: text("address", "Address", "Address Line 1") || null,
      state: text("state", "State") || null,
      pan: text("pan", "PAN") || null,
    };
  }
  if (module === "products") {
    const name = text("name", "Name", "Product Name");
    const sku = text("sku", "SKU", "Product SKU");
    if (!name || !sku) return null;
    const purchaseGstRate = Number(text("purchaseGstRate", "Purchase GST", "Purchase GST %") || 0);
    const salesGstRate = Number(text("salesGstRate", "Sales GST", "Sales GST %", "GST") || 0);
    if (!Number.isFinite(purchaseGstRate) || purchaseGstRate < 0 || purchaseGstRate > 100 ||
        !Number.isFinite(salesGstRate) || salesGstRate < 0 || salesGstRate > 100) {
      throw new Error("Purchase GST and Sales GST must be between 0 and 100");
    }
    return {
      name,
      sku,
      hsnCode: text("hsnCode", "HSN", "HSN Code") || null,
      description: text("description", "Description") || null,
      category: text("category", "Category") || null,
      unit: text("unit", "Unit") || "Nos",
      purchaseGstRate,
      salesGstRate,
      gstRate: salesGstRate,
      purchaseRate: Number(text("purchaseRate", "Purchase Rate", "Purchase Price") || 0),
      sellingRate: Number(text("sellingRate", "Sales Rate", "Sales Price", "Selling Rate") || 0),
      stock: 0,
      minStock: Number(text("minStock", "Minimum Stock") || 0),
      status: text("status", "Status") === "inactive" ? "inactive" : "active",
    };
  }
  if (module === "purchases") {
    const partyName = text("partyName", "Party Name", "Vendor Name");
    const invoiceNo = text("invoiceNo", "Invoice No", "Invoice Number");
    if (!partyName || !invoiceNo) return null;
    const invoiceDate = parseDate(v("invoiceDate", "Invoice Date", "Date"));
    const taxableValue = Number(text("taxableValue", "Taxable Value", "Amount") || 0);
    const rate = Number(text("gstRate", "GST", "GST Rate") || 0);
    return {
      partyName,
      invoiceNo,
      invoiceDate,
      gstNo: text("gstNo", "GST", "GSTIN") || null,
      state: text("state", "State") || null,
      rate,
      taxableValue,
      igst: Number(text("igst", "IGST") || 0),
      cgst: Number(text("cgst", "CGST") || 0),
      sgst: Number(text("sgst", "SGST") || 0),
      totalAmount: Number(text("totalAmount", "Total", "Total Amount") || taxableValue),
    };
  }
  if (module === "invoices") {
    const orderId = text("orderId", "Order ID");
    const invoiceNo = text("invoiceNo", "Invoice No", "Invoice Number");
    if (!invoiceNo && !orderId) return null;
    return {
      orderId: orderId || invoiceNo,
      invoiceNo,
      date: parseDate(v("date", "Date", "Invoice Date")),
      documentType: text("documentType", "Document Type") || "TAX_INVOICE",
      amount: Number(text("amount", "Amount", "Subtotal") || 0),
      total: Number(text("total", "Total", "Grand Total") || 0),
      taxType: text("taxType", "Tax Type") || "CGST_SGST",
    };
  }
  if (module === "delivery-challans") {
    const challanNumber = text("challanNumber", "Challan No", "Challan Number");
    if (!challanNumber) return null;
    return {
      challanNumber,
      challanDate: parseDate(v("challanDate", "Challan Date", "Date")),
      deliveryDate: v("deliveryDate", "Delivery Date") ? parseDate(v("deliveryDate", "Delivery Date")) : null,
      companyName: text("companyName", "Company", "Company Name") || "Company",
      recipientName: text("recipientName", "Recipient", "Customer Name") || "Customer",
      recipientAddress: text("recipientAddress", "Address") || null,
      recipientGstin: text("recipientGstin", "GSTIN", "GST") || null,
      status: text("status", "Status") || "DRAFT",
    };
  }
  if (module === "purchase-orders") {
    const poNumber = text("poNumber", "PO Number", "Purchase Order No");
    const vendorName = text("vendorName", "Vendor", "Vendor Name");
    if (!poNumber || !vendorName) return null;
    return {
      poNumber,
      vendorName,
      orderDate: parseDate(v("orderDate", "PO Date", "Date")),
      currency: text("currency", "Currency") || "INR",
      subtotal: Number(text("subtotal", "Subtotal") || 0),
      grandTotal: Number(text("grandTotal", "Total", "Grand Total") || 0),
      status: text("status", "Status") || "DRAFT",
    };
  }
  return null;
}

function parseDate(val: unknown): Date {
  if (!val) throw new Error("A valid date is required");
  if (val instanceof Date) return val;
  const str = String(val).trim();
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;
  throw new Error(`Invalid date: ${str}`);
}

async function checkDuplicate(
  module: ImportModule,
  data: Record<string, unknown>,
  adminId: number
): Promise<boolean> {
  if (module === "companies") {
    const existing = await prisma.company.findFirst({
      where: { adminId, name: data.name as string, date: data.date as Date },
      select: { id: true },
    });
    return !!existing;
  }
  if (module === "to-companies") {
    const existing = await prisma.toCompany.findFirst({
      where: { adminId, name: data.name as string, date: data.date as Date },
      select: { id: true },
    });
    return !!existing;
  }
  if (module === "referrals") {
    const existing = await prisma.referral.findFirst({
      where: { adminId, name: data.name as string, date: data.date as Date },
      select: { id: true },
    });
    return !!existing;
  }
  if (module === "vendors") {
    const gstin = data.gstin as string | null;
    const existing = gstin
      ? await prisma.vendor.findFirst({ where: { adminId, gstin }, select: { id: true } })
      : await prisma.vendor.findFirst({ where: { adminId, name: data.name as string }, select: { id: true } });
    return !!existing;
  }
  if (module === "products") {
    const existing = await prisma.product.findFirst({
      where: { adminId, sku: data.sku as string },
      select: { id: true },
    });
    return !!existing;
  }
  if (module === "purchases") {
    const existing = await prisma.purchase.findFirst({
      where: { adminId, partyName: data.partyName as string, invoiceNo: data.invoiceNo as string },
      select: { id: true },
    });
    return !!existing;
  }
  if (module === "invoices") {
    const invoiceNo = data.invoiceNo as string;
    const existing = invoiceNo
      ? await prisma.invoice.findFirst({ where: { adminId, invoiceNo }, select: { id: true } })
      : await prisma.invoice.findFirst({ where: { adminId, orderId: data.orderId as string }, select: { id: true } });
    return !!existing;
  }
  if (module === "delivery-challans") {
    const existing = await prisma.deliveryChallan.findFirst({
      where: { adminId, challanNumber: data.challanNumber as string },
      select: { id: true },
    });
    return !!existing;
  }
  if (module === "purchase-orders") {
    const existing = await prisma.purchaseOrder.findFirst({
      where: { adminId, poNumber: data.poNumber as string },
      select: { id: true },
    });
    return !!existing;
  }
  return false;
}

export async function importData(
  buffer: Buffer,
  fileType: string,
  module: ImportModule,
  user: string,
  adminId: number,
  columnMapping?: Record<string, string>
): Promise<ImportResult & { historyId: number }> {
  const fileName = `import_${module}_${Date.now()}.${fileType}`;
  const fileSize = `${(buffer.length / 1024).toFixed(1)} KB`;

  const history = await prisma.importHistory.create({
    data: {
      module,
      fileName,
      fileType: fileType.toUpperCase(),
      fileSize,
      status: "processing",
      user,
      adminId,
    },
  });

  try {
    const records = parseFileContent(buffer, fileType);
    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const rawRow of records) {
      try {
        const mapped = mapRowToModel(rawRow, module, columnMapping);
        if (!mapped || !mapped.name) {
          skipped++;
          continue;
        }

        const isDuplicate = await checkDuplicate(module, mapped, adminId);
        if (isDuplicate) {
          skipped++;
          continue;
        }

        if (module === "companies") {
          await prisma.company.create({
            data: {
              ...mapped,
              adminId,
            } as Prisma.CompanyUncheckedCreateInput,
          });
        } else if (module === "to-companies") {
          await prisma.toCompany.create({
            data: {
              ...mapped,
              adminId,
            } as Prisma.ToCompanyUncheckedCreateInput,
          });
        } else if (module === "referrals") {
          await prisma.referral.create({
            data: {
              ...mapped,
              adminId,
            } as Prisma.ReferralUncheckedCreateInput,
          });
        } else if (module === "vendors") {
          await prisma.vendor.create({
            data: {
              ...mapped,
              adminId,
            } as Prisma.VendorUncheckedCreateInput,
          });
        } else if (module === "products") {
          const existingNumbers = await prisma.product.findMany({
            where: { adminId },
            select: { productNumber: true },
          });
          const used = new Set(existingNumbers.map((item) => item.productNumber));
          let productNumber = 1;
          while (used.has(productNumber)) productNumber++;
          await prisma.product.create({
            data: {
              ...mapped,
              productNumber,
              adminId,
            } as Prisma.ProductUncheckedCreateInput,
          });
        } else if (module === "purchases") {
          await prisma.purchase.create({
            data: {
              ...mapped,
              adminId,
            } as Prisma.PurchaseUncheckedCreateInput,
          });
        } else if (module === "invoices") {
          await prisma.invoice.create({
            data: {
              ...mapped,
              adminId,
              date: mapped.date as Date,
            } as Prisma.InvoiceUncheckedCreateInput,
          });
        } else if (module === "delivery-challans") {
          await prisma.deliveryChallan.create({
            data: {
              ...mapped,
              adminId,
            } as Prisma.DeliveryChallanUncheckedCreateInput,
          });
        } else if (module === "purchase-orders") {
          const vendor = await prisma.vendor.findFirst({
            where: { adminId, name: mapped.vendorName as string },
            select: { id: true, gstin: true },
          });
          if (!vendor) throw new Error(`Vendor not found: ${String(mapped.vendorName)}`);
          await prisma.purchaseOrder.create({
            data: {
              poNumber: mapped.poNumber as string,
              vendorId: vendor.id,
              vendorName: mapped.vendorName as string,
              gstin: vendor.gstin,
              orderDate: mapped.orderDate as Date,
              currency: mapped.currency as string,
              subtotal: mapped.subtotal as number,
              grandTotal: mapped.grandTotal as number,
              status: mapped.status as string,
              adminId,
            },
          });
        }
        imported++;
      } catch (err) {
        failed++;
        errors.push(`Row error: ${err instanceof Error ? err.message : "Unknown"}`);
      }
    }

    await prisma.importHistory.update({
      where: { id: history.id },
      data: {
        status: imported === 0 && failed > 0 ? "failed" : "success",
        imported,
        skipped,
        failed,
        errorMsg: errors.length ? errors.join("\n").slice(0, 10_000) : null,
      },
    });

    return { imported, skipped, failed, errors, historyId: history.id };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Unknown import error";
    await prisma.importHistory.update({
      where: { id: history.id },
      data: { status: "failed", errorMsg },
    });
    throw new Error(errorMsg);
  }
}
