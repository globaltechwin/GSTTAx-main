import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canPerform, type ModuleKey, type PermissionAction } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/auth-security";
import { getSessionUser } from "@/lib/session";

const termsKey = "terms-and-conditions";
const maxTermsLength = 5000;
const documentModules: ModuleKey[] = [
  "invoices",
  "proforma-invoices",
  "delivery-challans",
  "purchase-orders",
  "purchases",
];
const readableActions: PermissionAction[] = ["view", "create", "update"];

const updateInput = z.object({
  content: z.string().max(maxTermsLength).optional(),
  clear: z.literal(true).optional(),
}).strict().superRefine((value, context) => {
  if (value.clear === true) {
    if (value.content !== undefined) {
      context.addIssue({ code: "custom", message: "Clear cannot be combined with content" });
    }
    return;
  }
  if (typeof value.content !== "string" || !value.content.trim()) {
    context.addIssue({ code: "custom", message: "Terms & Conditions cannot be empty" });
  }
});

function settingString(value: unknown, key: string): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" ? field : undefined;
}

async function getWorkspaceTerms(adminId: number) {
  const central = await prisma.workspaceSetting.findUnique({
    where: { adminId_key: { adminId, key: termsKey } },
    select: { value: true, updatedAt: true },
  });
  if (central) {
    const content = settingString(central.value, "content");
    if (content === undefined) throw new Error("Saved Terms & Conditions setting is invalid");
    return { content: content || null, updatedAt: central.updatedAt };
  }

  const legacy = await prisma.workspaceSetting.findUnique({
    where: { adminId_key: { adminId, key: "invoice" } },
    select: { value: true, updatedAt: true },
  });
  return {
    content: settingString(legacy?.value, "invoiceTerms")?.trim() || null,
    updatedAt: legacy?.updatedAt ?? null,
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "USER") {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }
  if (!user.workspaceId) {
    return NextResponse.json({ error: "Your account has not been assigned to a workspace" }, { status: 403 });
  }
  if (user.role === "USER") {
    const hasDocumentAccess = documentModules.some((module) =>
      user.sidebarAccess.includes(module) &&
      readableActions.some((action) => canPerform(user.actionPermissions, module, action))
    );
    if (!hasDocumentAccess) {
      return NextResponse.json({ error: "Document access is required to view Terms & Conditions" }, { status: 403 });
    }
  }

  try {
    const terms = await getWorkspaceTerms(user.workspaceId);
    return NextResponse.json(terms, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to load workspace Terms & Conditions", error);
    return NextResponse.json({ error: "Failed to load Terms & Conditions" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  }
  if (!user.workspaceId) {
    return NextResponse.json({ error: "Your account has not been assigned to a workspace" }, { status: 403 });
  }
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const parsed = updateInput.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid Terms & Conditions", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const content = parsed.data.clear ? "" : parsed.data.content!;
    const saved = await prisma.workspaceSetting.upsert({
      where: { adminId_key: { adminId: user.workspaceId, key: termsKey } },
      create: { adminId: user.workspaceId, key: termsKey, value: { content } },
      update: { value: { content } },
      select: { updatedAt: true },
    });
    return NextResponse.json({ content: content || null, updatedAt: saved.updatedAt });
  } catch (error) {
    console.error("Failed to save workspace Terms & Conditions", error);
    return NextResponse.json({ error: "Failed to save Terms & Conditions" }, { status: 500 });
  }
}
