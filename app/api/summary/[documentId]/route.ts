import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { getOrCreateDefaultUser } from "@/lib/database/user";
import { mockDb } from "@/lib/database/mock-db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ documentId: string }> }
) {
  const user = await getOrCreateDefaultUser();
  const { documentId } = await params;

  try {
    const document = await prisma.document.findFirst({
      where: { id: documentId, userId: user.id },
    });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const summary = await prisma.summary.findUnique({
      where: { documentId },
    });

    if (!summary) {
      return NextResponse.json({ error: "Summary not found" }, { status: 404 });
    }

    return NextResponse.json(summary);
  } catch (error: any) {
    console.warn(`Database connection failed. Loading summary for document ${documentId} from in-memory cache.`);

    const document = mockDb.documents.find((d) => d.id === documentId && d.userId === user.id);
    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const summary = mockDb.summaries.find((s) => s.documentId === documentId);
    if (!summary) {
      return NextResponse.json({ error: "Summary not found" }, { status: 404 });
    }

    return NextResponse.json(summary);
  }
}
