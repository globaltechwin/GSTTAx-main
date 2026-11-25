import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess, workspaceWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireApiAccess(request, "vendors", "update");
  if (access instanceof NextResponse) return access;

  const id = Number((await params).id);
  const body = await request.json();
  const existing = await prisma.vendor.findFirst({ where: { id, ...workspaceWhere(access.user) } });
  if (!existing) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  if (!String(body.name || "").trim()) {
    return NextResponse.json({ error: "Vendor name is required" }, { status: 400 });
  }

  const hasProductIds = Object.prototype.hasOwnProperty.call(body, "productIds");
  let productIds: number[] = [];
  if (hasProductIds) {
    if (
      !Array.isArray(body.productIds) ||
      body.productIds.some((value: unknown) => typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    ) {
      return NextResponse.json({ error: "Selected products are invalid" }, { status: 400 });
    }
    productIds = [...new Set<number>(body.productIds)];
  }

  if (productIds.length) {
    const ownedCount = await prisma.product.count({
      where: { id: { in: productIds }, adminId: access.user.workspaceId },
    });
    if (ownedCount !== productIds.length) {
      return NextResponse.json(
        { error: "One or more selected products do not belong to this workspace" },
        { status: 400 },
      );
    }
  }

  try {
    const data = await prisma.vendor.update({
      where: { id },
      data: {
        name: String(body.name).trim(),
        industry: body.industry || null,
        email: body.email || null,
        website: body.website || null,
        landline: body.landline || null,
        mobile: body.mobile || null,
        addressLine1: body.addressLine1 || null,
        addressLine2: body.addressLine2 || null,
        gstnType: body.gstnType || "REGISTERED_REGULAR",
        gstin: String(body.gstin || "").trim().toUpperCase() || null,
        pan: body.pan || null,
        currency: body.currency || "INR",
        country: body.country || "India",
        state: body.state || null,
        pinCode: body.pinCode || null,
        tcsEnabled: Boolean(body.tcsEnabled),
        tcsRate: Number(body.tcsRate || 0),
        openingDate: body.openingDate ? new Date(body.openingDate) : null,
        openingType: body.openingType === "DEBIT" ? "DEBIT" : "CREDIT",
        openingAmount: Number(body.openingAmount || 0),
        portalEnabled: Boolean(body.portalEnabled),
        ...(hasProductIds ? { productIds: JSON.stringify(productIds) } : {}),
        status: body.status || existing.status,
      },
    });
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to update vendor" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireApiAccess(request, "vendors", "delete");
  if (access instanceof NextResponse) return access;

  const id = Number((await params).id);
  const row = await prisma.vendor.findFirst({ where: { id, ...workspaceWhere(access.user) } });
  if (!row) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

  try {
    await prisma.vendor.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Vendor has purchase orders and cannot be deleted. Deactivate it instead." },
      { status: 409 },
    );
  }
}
