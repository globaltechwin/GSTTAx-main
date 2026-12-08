import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess, workspaceWhere } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  const access = await requireApiAccess(request, "companies");
  if (access instanceof NextResponse) return access;
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const gstFilter = searchParams.get("gst") || "";
    const page = parseInt(searchParams.get("page") || "1", 10);
    const pageSize = parseInt(searchParams.get("pageSize") || "10", 10);
    const sortBy = searchParams.get("sortBy") || "createdAt";
    const sortOrder = searchParams.get("sortOrder") || "desc";
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = { ...workspaceWhere(access.user) };

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { gstNo: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ];
    }

    if (status && status !== "all") {
      where.status = status;
    }

    if (gstFilter === "registered") {
      where.gstNo = { not: "" };
    } else if (gstFilter === "unregistered") {
      where.OR = [{ gstNo: null }, { gstNo: "" }];
    }

    const allowedSortFields = ["name", "gstNo", "email", "phone", "date", "status", "createdAt"];
    const actualSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
    const orderBy = { [actualSortBy]: sortOrder === "asc" ? ("asc" as const) : ("desc" as const) };

    const [data, total] = await Promise.all([
      prisma.company.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          workspace: {
            select: { id: true, username: true, firstName: true, lastName: true },
          },
        },
      }),
      prisma.company.count({ where }),
    ]);

    return NextResponse.json({ data, total, page, pageSize });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch companies";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const access = await requireApiAccess(request, "companies", "create");
  if (access instanceof NextResponse) return access;
  try {
    const body = await request.json();
    const { name, gstNo, state, stateCode, bankName, bankHolderName, bankAccountNumber, bankIfscCode, bankBranchName, email, date, status, ssiNo, panNo, phone, esiNo, address, epfNo, logoUrl, signatureUrl, signatureWidth, signatureHeight, sealUrl, sealWidth, sealHeight } = body;

    if (!name || !date) {
      return NextResponse.json({ error: "Name and date are required" }, { status: 400 });
    }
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

    const company = await prisma.company.create({
      data: {
        adminId: access.user.workspaceId!,
        name,
        gstNo: gstNo || null,
        state: typeof state === "string" ? state.trim() || null : null,
        stateCode: typeof stateCode === "string" ? stateCode.trim() || null : null,
        email: email || null,
        date: new Date(date),
        status: status || "active",
        ssiNo: ssiNo || null,
        panNo: panNo || null,
        phone: phone || null,
        esiNo: esiNo || null,
        address: address || null,
        epfNo: epfNo || null,
        bankName: typeof bankName === "string" ? bankName.trim() || null : null,
        bankHolderName: typeof bankHolderName === "string" ? bankHolderName.trim() || null : null,
        bankAccountNumber: typeof bankAccountNumber === "string" ? bankAccountNumber.trim() || null : null,
        bankIfscCode: typeof bankIfscCode === "string" ? bankIfscCode.trim() || null : null,
        bankBranchName: typeof bankBranchName === "string" ? bankBranchName.trim() || null : null,
        logoUrl: typeof logoUrl === "string" ? logoUrl : null,
        signatureUrl: typeof signatureUrl === "string" ? signatureUrl : null,
        signatureWidth: Number.isInteger(Number(signatureWidth)) ? Math.min(600, Math.max(40, Number(signatureWidth))) : 160,
        signatureHeight: Number.isInteger(Number(signatureHeight)) ? Math.min(300, Math.max(20, Number(signatureHeight))) : 60,
        sealUrl: typeof sealUrl === "string" ? sealUrl : null,
        sealWidth: Number.isInteger(Number(sealWidth)) ? Math.min(300, Math.max(40, Number(sealWidth))) : 90,
        sealHeight: Number.isInteger(Number(sealHeight)) ? Math.min(300, Math.max(40, Number(sealHeight))) : 90,
      },
    });

    return NextResponse.json(company, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create company";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
