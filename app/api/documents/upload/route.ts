import { NextRequest, NextResponse } from "next/server";
import { ingestPdfDocument } from "@/lib/ingestion/ingest";
import { getOrCreateDefaultUser } from "@/lib/database/user";
import { getRedisClient } from "@/lib/database/redis";
import { randomUUID } from "crypto";

export async function POST(req: NextRequest) {
  const user = await getOrCreateDefaultUser();

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const chunkSizeStr = formData.get("chunkSize") as string;
    const chunkOverlapStr = formData.get("chunkOverlap") as string;
    const embeddingProvider = formData.get("embeddingProvider") as string;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const chunkSize = chunkSizeStr ? parseInt(chunkSizeStr, 10) : 1000;
    const chunkOverlap = chunkOverlapStr ? parseInt(chunkOverlapStr, 10) : 100;

    const documentId = randomUUID();
    const redis = await getRedisClient();

    // 1. Instantly register document metadata in Redis as PROCESSING to keep UI fast
    if (redis) {
      const initialMeta = {
        id: documentId,
        name: file.name,
        size: file.size,
        status: "PROCESSING",
        chunkCount: 0,
        createdAt: new Date().toISOString(),
      };
      await redis.hSet("doc:list", documentId, JSON.stringify(initialMeta));
      console.log(`Registered initial metadata in Redis for upload document: ${file.name}`);
    }

    // 2. Fire the actual layout-aware LlamaIndex ingestion asynchronously in the background
    void ingestPdfDocument(file.name, buffer, {
      userId: user.id,
      chunkSize,
      chunkOverlap,
      embeddingProvider,
      documentId,
    })
      .then((res) => {
        console.log(`Background document ingestion finished successfully for ${file.name}:`, res);
      })
      .catch((err) => {
        console.error(`Background document ingestion failed for ${file.name}:`, err);
      });

    // 3. Respond immediately to prevent the UI from freezing
    return NextResponse.json({
      success: true,
      message: "Document upload received. Ingestion started in the background.",
      document: {
        id: documentId,
        name: file.name,
        size: file.size,
        status: "PROCESSING",
        chunkCount: 0,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error("Document upload API error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process document upload" },
      { status: 500 }
    );
  }
}
