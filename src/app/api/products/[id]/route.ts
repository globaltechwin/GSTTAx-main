import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
const num = (v: unknown, d = 0) => { const n = Number(v ?? d); return Number.isFinite(n) ? n : d; };
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
 const access = await requireApiAccess(request, "products", "view"); if (access instanceof NextResponse) return access;
 try {
  const { id } = await params; const productId = Number(id);
  if (!Number.isSafeInteger(productId) || productId < 1) return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  const product = await prisma.product.findFirst({ where: { id: productId, adminId: access.user.workspaceId, status: "active" } });
  if (!product) return NextResponse.json({ error: "Active product not found" }, { status: 404 });
  return NextResponse.json({ ...product, productCode: `PRD-${String(product.productNumber).padStart(4, "0")}` });
 } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to load product" }, { status: 500 }); }
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
 const access = await requireApiAccess(request, "products", "update"); if (access instanceof NextResponse) return access;
 try {
  const { id } = await params; const productId = Number(id);
  if (!Number.isInteger(productId)) return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  const body = await request.json(); const name = String(body.name ?? "").trim(); const sku = String(body.sku ?? "").trim();
  if (!name || !sku) return NextResponse.json({ error: "Product name and SKU are required" }, { status: 400 });
  const legacyGst = num(body.gstRate);
  const purchaseGstRate = num(body.purchaseGstRate, legacyGst);
  const salesGstRate = num(body.salesGstRate, legacyGst);
  const stock = num(body.stock);
  if (purchaseGstRate < 0 || purchaseGstRate > 100 || salesGstRate < 0 || salesGstRate > 100 || stock < 0) return NextResponse.json({ error: "Purchase and Sales GST must be 0–100 and stock cannot be negative" }, { status: 400 });
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 100) || null : null;
  const result = await prisma.product.updateMany({ where: { id: productId, adminId: access.user.workspaceId }, data: { name, sku, hsnCode: body.hsnCode || null, description: body.description || null, unit: body.unit || "Nos", gstRate: salesGstRate, purchaseGstRate, salesGstRate, category, purchaseRate: num(body.purchaseRate), sellingRate: num(body.sellingRate), stock, minStock: num(body.minStock), status: body.status === "inactive" ? "inactive" : "active" } });
  if (!result.count) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  const updated = await prisma.product.findFirst({ where: { id: productId, adminId: access.user.workspaceId } });
  return NextResponse.json(updated ? { ...updated, productCode: `PRD-${String(updated.productNumber).padStart(4, "0")}` } : null);
 } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to update product" }, { status: 400 }); }
}
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) { const access = await requireApiAccess(request, "products", "delete"); if (access instanceof NextResponse) return access; try { const { id } = await params; const result = await prisma.product.deleteMany({ where: { id: Number(id), adminId: access.user.workspaceId } }); if (!result.count) return NextResponse.json({ error: "Product not found" }, { status: 404 }); return NextResponse.json({ success: true }); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to delete product" }, { status: 400 }); } }
