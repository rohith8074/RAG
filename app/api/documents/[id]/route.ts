import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/database/prisma";
import { qdrant } from "@/lib/qdrant/qdrant";
import { getOrCreateDefaultUser } from "@/lib/database/user";
import { mockDb } from "@/lib/database/mock-db";

const QDRANT_COLLECTION_NAME = "document_chunks";

// GET specific document summary
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getOrCreateDefaultUser();
  const { id } = await params;

  try {
    const document = await prisma.document.findFirst({
      where: { id, userId: user.id },
      include: {
        summary: true,
      },
    });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json(document);
  } catch (error: any) {
    console.warn(`Database connection failed. Loading summary for document ${id} from in-memory cache.`);
    
    const document = mockDb.documents.find((d) => d.id === id && d.userId === user.id);
    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const summary = mockDb.summaries.find((s) => s.documentId === id);

    return NextResponse.json({
      ...document,
      summary: summary || null,
    });
  }
}

// DELETE document and its vectors
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getOrCreateDefaultUser();
  const { id } = await params;

  try {
    const document = await prisma.document.findFirst({
      where: { id, userId: user.id },
    });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    // Delete vectors
    try {
      await qdrant.delete(QDRANT_COLLECTION_NAME, {
        filter: {
          must: [
            {
              key: "documentId",
              match: {
                value: id,
              },
            },
          ],
        },
      });
    } catch (e) {}

    await prisma.document.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Document deleted successfully" });
  } catch (error: any) {
    console.warn(`Database connection failed. Deleting document ${id} from in-memory cache.`);

    const docIndex = mockDb.documents.findIndex((d) => d.id === id && d.userId === user.id);
    if (docIndex === -1) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    // Delete from mock arrays
    mockDb.documents.splice(docIndex, 1);
    const sumIndex = mockDb.summaries.findIndex((s) => s.documentId === id);
    if (sumIndex !== -1) {
      mockDb.summaries.splice(sumIndex, 1);
    }

    return NextResponse.json({ success: true, message: "Document deleted from memory cache" });
  }
}
