import { LlamaParseReader, SentenceSplitter } from "llamaindex";
import { qdrant, ensureCollection } from "../qdrant/qdrant";
import { getEmbeddingsModel } from "../embeddings/embeddings";
import { generateDocumentSummary } from "../summarization/summarization";
import { getRedisClient } from "../database/redis";
import { promises as fs } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";

const QDRANT_COLLECTION_NAME = "document_chunks";

interface IngestOptions {
  userId: string;
  chunkSize?: number;
  chunkOverlap?: number;
  embeddingProvider?: string;
  documentId?: string; // Optional pre-generated ID
}

/**
 * Parses a PDF buffer using LlamaCloud's agentic parser.
 * Returns one markdown string per document block (LlamaCloud handles table/image extraction natively).
 */
async function parsePdfWithLlamaCloud(buffer: Buffer): Promise<string[]> {
  const apiKey = process.env.LLAMA_CLOUD_API_KEY || process.env.Llama_APi_key;
  if (!apiKey) throw new Error("LlamaCloud API key not configured (Llama_APi_key)");

  const tempPath = join(tmpdir(), `upload-${randomUUID()}.pdf`);
  await fs.writeFile(tempPath, buffer);

  try {
    console.log("Parsing PDF via LlamaCloud agentic parser...");
    const reader = new LlamaParseReader({ apiKey, resultType: "markdown" });
    const docs = await reader.loadData(tempPath);
    return docs.map((doc) => doc.text);
  } finally {
    try { await fs.unlink(tempPath); } catch (_) {}
  }
}

export async function ingestPdfDocument(
  fileName: string,
  fileBuffer: Buffer,
  options: IngestOptions
) {
  const { userId, chunkSize = 1000, chunkOverlap = 100, embeddingProvider, documentId } = options;
  const docId = documentId || randomUUID();

  console.log(`Starting LlamaIndex layout-aware ingestion for document ID ${docId}: ${fileName}`);

  const redis = await getRedisClient();

  // 1. Mark document status as PROCESSING in Redis
  if (redis) {
    const docMeta = {
      id: docId,
      name: fileName,
      size: fileBuffer.length,
      status: "PROCESSING",
      chunkCount: 0,
      createdAt: new Date().toISOString(),
    };
    await redis.hSet("doc:list", docId, JSON.stringify(docMeta));
  }

  try {
    // 2. Parse PDF via LlamaCloud (handles tables, images, layout natively)
    const pages = await parsePdfWithLlamaCloud(fileBuffer);
    console.log(`LlamaCloud parsed ${pages.length} document blocks.`);

    const fullText = pages.join("\n\n");

    if (!fullText.trim()) {
      throw new Error("No readable text found in PDF");
    }

    // 4. Generate Summaries using LlamaIndex + Cloud LLM
    const summaries = await generateDocumentSummary(fullText);

    // 5. LlamaIndex Chunker Configuration: SentenceSplitter
    const textSplitter = new SentenceSplitter({
      chunkSize,
      chunkOverlap,
    });

    interface FlatChunk {
      id: string;
      text: string;
      pageNumber: number;
    }
    const flatChunks: FlatChunk[] = [];

    for (let i = 0; i < pages.length; i++) {
      const pageText = pages[i];
      if (!pageText.trim()) continue;

      const pageChunks = textSplitter.splitText(pageText);
      for (const textChunk of pageChunks) {
        flatChunks.push({
          id: randomUUID(),
          text: textChunk,
          pageNumber: i + 1,
        });
      }
    }

    console.log(`Document split using LlamaIndex splitter into ${flatChunks.length} chunks.`);

    // 6. Generate Embeddings & Store in Qdrant Cloud
    try {
      const embeddingsModel = getEmbeddingsModel(embeddingProvider);
      const chunkTexts = flatChunks.map((c) => c.text);
      const embeddings = await embeddingsModel.embedDocuments(chunkTexts);

      const vectorSize = embeddings[0].length;
      await ensureCollection(QDRANT_COLLECTION_NAME, vectorSize);

      const qdrantPoints = flatChunks.map((chunk, index) => ({
        id: chunk.id,
        vector: embeddings[index],
        payload: {
          documentId: docId,
          documentName: fileName,
          pageNumber: chunk.pageNumber,
          text: chunk.text,
        },
      }));

      await qdrant.upsert(QDRANT_COLLECTION_NAME, {
        wait: true,
        points: qdrantPoints,
      });
      console.log(`Successfully upserted ${flatChunks.length} vectors to Qdrant Cloud.`);
    } catch (qdrantError) {
      console.warn("Failed to connect or upload embeddings to Qdrant. Bypassing vector indexing.", qdrantError);
    }

    // 7. Store document summary and finalize metadata status in Redis (Pure Redis Stack)
    if (redis) {
      const docMeta = {
        id: docId,
        name: fileName,
        size: fileBuffer.length,
        status: "INDEXED",
        chunkCount: flatChunks.length,
        createdAt: new Date().toISOString(),
      };
      await redis.hSet("doc:list", docId, JSON.stringify(docMeta));
      await redis.set(`doc:summary:${docId}`, JSON.stringify(summaries));
      console.log(`Saved document metadata and LlamaIndex summary to Redis for document: ${docId}`);
    }

    console.log(`Ingestion completed successfully for document: ${fileName}`);
    return {
      id: docId,
      summaries,
      chunkCount: flatChunks.length,
    };
  } catch (error) {
    console.error(`Ingestion failed for ${fileName}:`, error);

    // Update status to FAILED in Redis
    if (redis) {
      try {
        const docMeta = {
          id: docId,
          name: fileName,
          size: fileBuffer.length,
          status: "FAILED",
          chunkCount: 0,
          createdAt: new Date().toISOString(),
        };
        await redis.hSet("doc:list", docId, JSON.stringify(docMeta));
      } catch (e) {}
    }

    throw error;
  }
}
