import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess, workspaceWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculatePurchaseOrder } from "@/lib/purchase-order-tax";
import { allocateDocumentNumber, getDocumentNumberingConfig, isDocumentCreationEnabled } from "@/lib/document-numbering";

export async function GET(request: NextRequest) {
  const access = await requireApiAccess(request, "purchase-orders");
  if (access instanceof NextResponse) return access;
  try {
    const params = request.nextUrl.searchParams;
    const search = params.get("search") || "";
    const status = params.get("status") || "all";
    const vendorId = Number(params.get("vendorId") || 0);
    const page = Math.max(1, Number(params.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(params.get("pageSize") || 15)));
    const where: Record<string, unknown> = { ...workspaceWhere(access.user) };
    if (search) where.OR = [{ poNumber: { contains: search } }, { vendorName: { contains: search } }, { quoteNo: { contains: search } }];
    if (status !== "all") where.status = status;
    if (vendorId) where.vendorId = vendorId;
    const [data, total] = await Promise.all([
      prisma.purchaseOrder.findMany({ where, include: { items: true }, orderBy: { orderDate: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.purchaseOrder.count({ where }),
    ]);
    return NextResponse.json({ data, total, page, pageSize });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load purchase orders" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const access = await requireApiAccess(request, "purchase-orders", "create");
  if (access instanceof NextResponse) return access;
  try {
    const body = await request.json();
    const adminId = access.user.workspaceId!;
    const [settings, centralTermsSetting] = await Promise.all([
      prisma.workspaceSetting.findUnique({ where: { adminId_key: { adminId, key: "invoice" } }, select: { value: true } }),
      prisma.workspaceSetting.findUnique({ where: { adminId_key: { adminId, key: "terms-and-conditions" } }, select: { value: true } }),
    ]);
    const centralTermsValue = centralTermsSetting?.value;
    const centralTerms = centralTermsValue && typeof centralTermsValue === "object" && !Array.isArray(centralTermsValue)
      ? (centralTermsValue as Record<string, unknown>).content
      : undefined;
    if (centralTermsSetting && typeof centralTerms !== "string") {
      return NextResponse.json({ error: "Saved Terms & Conditions setting is invalid" }, { status: 500 });
    }
    const legacyInvoiceSettings = settings?.value;
    const legacyTerms = legacyInvoiceSettings && typeof legacyInvoiceSettings === "object" && !Array.isArray(legacyInvoiceSettings)
      ? (legacyInvoiceSettings as Record<string, unknown>).invoiceTerms
      : undefined;
    const termsAndConditionsSnapshot = centralTermsSetting
      ? (centralTerms as string || null)
      : (typeof legacyTerms === "string" ? legacyTerms.trim() || null : null);
    if (!isDocumentCreationEnabled(settings?.value, "PURCHASE_ORDER")) {
      return NextResponse.json({ error: "Purchase Order creation is disabled by the Admin" }, { status: 403 });
    }
    const numbering = getDocumentNumberingConfig(settings?.value, "PURCHASE_ORDER");
    const requestedNumber = typeof body.poNumber === "string" ? body.poNumber.trim() : "";
    if (!numbering.enabled && !requestedNumber) return NextResponse.json({ error: "Enter a Purchase Order number because automatic numbering is disabled by your Admin." }, { status: 400 });
    const vendorId = Number(body.vendorId);
    const vendor = await prisma.vendor.findFirst({ where: { id: vendorId, ...workspaceWhere(access.user) } });
    if (!vendor) return NextResponse.json({ error: "Select a valid vendor from your workspace" }, { status: 400 });
    const companyId = Number(body.companyId);
    const company = Number.isInteger(companyId) && companyId > 0
      ? await prisma.company.findFirst({ where: { id: companyId, ...workspaceWhere(access.user) }, select: { id: true, name: true, address: true, gstNo: true, panNo: true, phone: true, email: true, state: true, stateCode: true, logoUrl: true, signatureUrl: true, signatureWidth: true, signatureHeight: true, sealUrl: true, sealWidth: true, sealHeight: true, bankName: true, bankHolderName: true, bankAccountNumber: true, bankIfscCode: true, bankBranchName: true } })
      : null;
    if (!company) return NextResponse.json({ error: "Select a valid company from your workspace" }, { status: 400 });
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const linkedItems = await Promise.all(rawItems.map(async (item: Record<string, unknown>) => {
      const sku = String(item.productSku || "").trim();
      if (!sku) return { ...item, productId: null };
      const product = await prisma.product.findFirst({ where: { sku, adminId: access.user.workspaceId, status: "active" }, select: { id: true } });
      if (!product) throw new Error(`Inventory SKU "${sku}" was not found in your active Product Management list`);
      if (item.itemType && String(item.itemType).toUpperCase() !== "GOODS") throw new Error("Inventory SKU can only be linked to Goods items");
      return { ...item, productId: product.id, itemType: "GOODS" };
    }));
    const totals = calculatePurchaseOrder(linkedItems, company.state, vendor.state, body.cessAmount);
    const productIds = [...new Set(totals.items.map((item) => item.productId).filter((id): id is number => id !== null))];
    if (productIds.length) {
      const owned = await prisma.product.count({ where: { id: { in: productIds }, adminId: access.user.workspaceId } });
      if (owned !== productIds.length) return NextResponse.json({ error: "One or more selected products do not belong to this workspace" }, { status: 400 });
    }
    const orderDate = new Date(body.orderDate || new Date());
    const createPurchaseOrder = () => prisma.$transaction(async (tx) => {
      const poNumber = (!numbering.enabled || (numbering.allowManualOverride && body.manualNumberOverride === true && requestedNumber))
        ? requestedNumber
        : await allocateDocumentNumber(tx, adminId, "PURCHASE_ORDER", orderDate, settings?.value);
      if (!poNumber) throw new Error("Enter a Purchase Order number because automatic numbering is disabled by your Admin.");
      const duplicate = await tx.purchaseOrder.findFirst({ where: { adminId, poNumber }, select: { id: true } });
      if (duplicate) throw new Error("DOCUMENT_NUMBER_ALREADY_EXISTS");
      return tx.purchaseOrder.create({
        data: {
          adminId, poNumber,
          vendorId, vendorName: vendor.name, gstin: vendor.gstin, contactName: body.contactName || null,
          orderDate, quoteNo: body.quoteNo || null,
          quoteDate: body.quoteDate ? new Date(body.quoteDate) : null, currency: body.currency || vendor.currency,
          shippingAddress: body.shippingAddress || null, senderDetails: body.senderDetails || null, companyId: company.id,
          companyName: company.name ?? null,
          companyAddress: company.address ?? null,
          companyGstin: company.gstNo ?? null,
          companyPanNo: company.panNo ?? null,
          companyPhone: company.phone ?? null,
          companyEmail: company.email ?? null,
          companyState: company.state ?? null,
          companyStateCode: company.stateCode ?? null,
          logoUrl: company.logoUrl ?? null,
          signatureUrl: company.signatureUrl ?? null, signatureWidth: company.signatureWidth ?? null, signatureHeight: company.signatureHeight ?? null,
          sealUrl: company.sealUrl ?? null, sealWidth: company.sealWidth ?? null, sealHeight: company.sealHeight ?? null,
          termsAndConditions: termsAndConditionsSnapshot,
          bankName: company.bankName ?? null, bankHolderName: company.bankHolderName ?? null,
          bankAccountNumber: company.bankAccountNumber ?? null, bankIfscCode: company.bankIfscCode ?? null,
          bankBranchName: company.bankBranchName ?? null,
          subtotal: totals.subtotal, discountAmount: totals.discountAmount, igstAmount: totals.igstAmount,
          cgstAmount: totals.cgstAmount, sgstAmount: totals.sgstAmount, cessAmount: totals.cessAmount,
          grandTotal: totals.grandTotal, items: { create: totals.items },
        },
        include: { items: true },
      });
    }, { isolationLevel: "Serializable" });
    const result = await createPurchaseOrder().catch((error: unknown) => {
      if (error && typeof error === "object" && "code" in error && (error.code === "P2034" || error.code === "P2002") && numbering.enabled && !(numbering.allowManualOverride && body.manualNumberOverride === true && requestedNumber)) return createPurchaseOrder();
      throw error;
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "DOCUMENT_NUMBER_ALREADY_EXISTS") return NextResponse.json({ error: "This Purchase Order number already exists in your workspace." }, { status: 409 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ error: "This Purchase Order number already exists in your workspace." }, { status: 409 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create purchase order" }, { status: 400 });
  }
}
