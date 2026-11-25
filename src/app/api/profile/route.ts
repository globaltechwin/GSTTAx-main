import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { prisma } from "@/lib/db";

function normalizeOptional(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        username: true,
        email: true,
        phone: true,
        profileImage: true,
        role: true,
        status: true,
        sidebarAccess: true,
        createdAt: true,
        admin: { select: { id: true, firstName: true, lastName: true, username: true } },
      },
    });
    if (!user) return NextResponse.json({ error: "Account not found" }, { status: 404 });

    let company: Awaited<ReturnType<typeof prisma.company.findFirst>> | null = null;
    if (sessionUser.role === "ADMIN" && sessionUser.workspaceId) {
      company = await prisma.company.findFirst({
        where: { adminId: sessionUser.workspaceId },
        orderBy: { id: "asc" },
      });
    }

    let ownModules: string[] = [];
    try {
      const parsed: unknown = JSON.parse(user.sidebarAccess || "[]");
      if (Array.isArray(parsed)) ownModules = parsed.filter((item): item is string => typeof item === "string");
    } catch {
      ownModules = [];
    }

    const effectiveModules =
      sessionUser.role === "SUPERADMIN"
        ? ["dashboard", "superadmin-admins", "companies", "products", "to-companies", "invoices", "proforma-invoices", "delivery-challans", "vendors", "purchase-orders", "purchases", "turnover-report", "referrals", "import-export", "users", "settings"]
        : sessionUser.role === "ADMIN"
          ? ownModules
          : sessionUser.sidebarAccess;

    return NextResponse.json({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      email: user.email,
      phone: user.phone,
      profileImage: user.profileImage,
      role: user.role.toUpperCase(),
      status: user.status,
      createdAt: user.createdAt,
      workspace: user.role.toLowerCase() === "user" && user.admin
        ? `${user.admin.firstName} ${user.admin.lastName}`.trim() || user.admin.username
        : user.role.toLowerCase() === "admin"
          ? `${user.firstName} ${user.lastName}`.trim() || user.username
          : "GSTTax Platform",
      modules: effectiveModules,
      company: sessionUser.role === "ADMIN" && company ? {
        id: company.id,
        name: company.name,
        address: company.address,
        gstNo: company.gstNo,
        panNo: company.panNo,
        state: company.state,
        stateCode: company.stateCode,
        phone: company.phone,
        email: company.email,
        logoUrl: company.logoUrl,
        bankName: company.bankName,
        bankHolderName: company.bankHolderName,
        bankAccountNumber: company.bankAccountNumber,
        bankIfscCode: company.bankIfscCode,
        bankBranchName: company.bankBranchName,
        signatureUrl: company.signatureUrl,
        signatureWidth: company.signatureWidth,
        signatureHeight: company.signatureHeight,
      } : null,
    });
  } catch (error) {
    console.error("Failed to load profile", error);
    return NextResponse.json({ error: "Unable to load profile" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const values = body as Record<string, unknown>;
    const firstName = values.firstName;
    const lastName = values.lastName;
    const email = normalizeOptional(values.email, 100);
    const phone = normalizeOptional(values.phone, 20);

    if (typeof firstName !== "string" || !firstName.trim() || firstName.trim().length > 50) {
      return NextResponse.json({ error: "First name is required (maximum 50 characters)" }, { status: 400 });
    }
    if (typeof lastName !== "string" || !lastName.trim() || lastName.trim().length > 50) {
      return NextResponse.json({ error: "Last name is required (maximum 50 characters)" }, { status: 400 });
    }
    if (values.email !== undefined && email === undefined) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
    }
    if (values.phone !== undefined && phone === undefined) {
      return NextResponse.json({ error: "Invalid phone number" }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: sessionUser.id },
      data: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        ...(values.email !== undefined ? { email } : {}),
        ...(values.phone !== undefined ? { phone } : {}),
      },
      select: { id: true, firstName: true, lastName: true, email: true, phone: true },
    });

    let company = null;
    if (sessionUser.role === "ADMIN" && sessionUser.workspaceId && values.company && typeof values.company === "object") {
      const c = values.company as Record<string, unknown>;
      const name = typeof c.name === "string" ? c.name.trim() : "";
      if (!name || name.length > 100) {
        return NextResponse.json({ error: "Company name is required (maximum 100 characters)" }, { status: 400 });
      }
      const optional = (key: string, max: number) => {
        if (c[key] === undefined) return undefined;
        return typeof c[key] === "string" ? c[key].trim().slice(0, max) || null : null;
      };
      const signatureWidth = c.signatureWidth === undefined ? undefined : Number(c.signatureWidth);
      const signatureHeight = c.signatureHeight === undefined ? undefined : Number(c.signatureHeight);
      if (
        (signatureWidth !== undefined && (!Number.isInteger(signatureWidth) || signatureWidth < 60 || signatureWidth > 320)) ||
        (signatureHeight !== undefined && (!Number.isInteger(signatureHeight) || signatureHeight < 25 || signatureHeight > 140))
      ) {
        return NextResponse.json({ error: "Signature dimensions must be between 60–320 px wide and 25–140 px high" }, { status: 400 });
      }
      const existing = await prisma.company.findFirst({
        where: { adminId: sessionUser.workspaceId },
        orderBy: { id: "asc" },
      });
      const companyData = {
        name,
        address: optional("address", 500),
        gstNo: optional("gstNo", 50),
        panNo: optional("panNo", 20),
        state: optional("state", 50),
        stateCode: optional("stateCode", 5),
        phone: optional("phone", 20),
        email: optional("email", 100),
        logoUrl: optional("logoUrl", 1_000_000),
        bankName: optional("bankName", 100),
        bankHolderName: optional("bankHolderName", 100),
        bankAccountNumber: optional("bankAccountNumber", 30),
        bankIfscCode: optional("bankIfscCode", 20),
        bankBranchName: optional("bankBranchName", 100),
        signatureUrl: optional("signatureUrl", 1_000_000),
        ...(signatureWidth !== undefined ? { signatureWidth } : {}),
        ...(signatureHeight !== undefined ? { signatureHeight } : {}),
      };
      if (companyData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyData.email)) {
        return NextResponse.json({ error: "Enter a valid company email address" }, { status: 400 });
      }
      company = existing
        ? await prisma.company.update({ where: { id: existing.id }, data: companyData })
        : await prisma.company.create({
            data: {
              ...companyData,
              date: new Date(),
              adminId: sessionUser.workspaceId,
            },
          });
    }

    return NextResponse.json({ success: true, user: updated, company });
  } catch (error) {
    console.error("Failed to update profile", error);
    return NextResponse.json({ error: "Unable to save profile changes" }, { status: 500 });
  }
}
