import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess, workspaceWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireApiAccess(request, "companies");
  if (access instanceof NextResponse) return access;
  try {
    const { id } = await params;
    const company = await prisma.company.findFirst({
      where: { id: parseInt(id), ...workspaceWhere(access.user) },
      include: {
        invoices: true,
        workspace: { select: { id: true, username: true, firstName: true, lastName: true } },
      },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    return NextResponse.json(company);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch company";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireApiAccess(request, "companies", "update");
  if (access instanceof NextResponse) return access;
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, gstNo, state, stateCode, bankName, bankHolderName, bankAccountNumber, bankIfscCode, bankBranchName, email, date, status, ssiNo, panNo, phone, esiNo, address, epfNo, logoUrl, signatureUrl, signatureWidth, signatureHeight, sealUrl, sealWidth, sealHeight } = body;
    const isValidBankField = (value: unknown, maxLength: number) =>
      value === undefined || value === null || (typeof value === "string" && value.length <= maxLength);
    if (
      !isValidBankField(bankName, 100) ||
      !isValidBankField(bankHolderName, 100) ||
      !isValidBankField(bankAccountNumber, 30) ||
      !isValidBankField(bankIfscCode, 100) ||
      !isValidBankField(bankBranchName, 100)
    ) {
      return NextResponse.json({ error: "One or more bank details exceed the allowed length" }, { status: 400 });
    }

    const result = await prisma.company.updateMany({
      where: { id: parseInt(id), adminId: access.user.workspaceId },
      data: {
        name,
        gstNo: gstNo || null,
        state: typeof state === "string" ? state.trim() || null : null,
        stateCode: typeof stateCode === "string" ? stateCode.trim() || null : null,
        email: email || null,
        date: new Date(date),
        status,
        ssiNo: ssiNo || null,
        panNo: panNo || null,
        phone: phone || null,
        esiNo: esiNo || null,
        address: address || null,
        epfNo: epfNo || null,
        bankName: bankName === undefined ? undefined : typeof bankName === "string" ? bankName.trim() || null : null,
        bankHolderName: bankHolderName === undefined ? undefined : typeof bankHolderName === "string" ? bankHolderName.trim() || null : null,
        bankAccountNumber: bankAccountNumber === undefined ? undefined : typeof bankAccountNumber === "string" ? bankAccountNumber.trim() || null : null,
        bankIfscCode: bankIfscCode === undefined ? undefined : typeof bankIfscCode === "string" ? bankIfscCode.trim() || null : null,
        bankBranchName: bankBranchName === undefined ? undefined : typeof bankBranchName === "string" ? bankBranchName.trim() || null : null,
        logoUrl: typeof logoUrl === "string" ? logoUrl : null,
        signatureUrl: typeof signatureUrl === "string" ? signatureUrl : null,
        signatureWidth: Number.isInteger(Number(signatureWidth)) ? Math.min(600, Math.max(40, Number(signatureWidth))) : 160,
        signatureHeight: Number.isInteger(Number(signatureHeight)) ? Math.min(300, Math.max(20, Number(signatureHeight))) : 60,
        sealUrl: typeof sealUrl === "string" ? sealUrl : null,
        sealWidth: Number.isInteger(Number(sealWidth)) ? Math.min(300, Math.max(40, Number(sealWidth))) : 90,
        sealHeight: Number.isInteger(Number(sealHeight)) ? Math.min(300, Math.max(40, Number(sealHeight))) : 90,
      },
    });
    if (!result.count) return NextResponse.json({ error: "Company not found" }, { status: 404 });
    const company = await prisma.company.findFirst({
      where: { id: parseInt(id), adminId: access.user.workspaceId },
    });

    return NextResponse.json(company);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update company";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireApiAccess(request, "companies", "delete");
  if (access instanceof NextResponse) return access;
  try {
    const { id } = await params;
    const result = await prisma.company.deleteMany({
      where: { id: parseInt(id), adminId: access.user.workspaceId },
    });
    if (!result.count) return NextResponse.json({ error: "Company not found" }, { status: 404 });

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete company";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
