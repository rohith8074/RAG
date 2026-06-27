import { qdrant } from "../qdrant/qdrant";
import { getEmbeddingsModel } from "../embeddings/embeddings";
import { getRedisClient } from "../database/redis";

const QDRANT_COLLECTION_NAME = "document_chunks";

export interface RetrievedSource {
  documentId: string;
  documentName: string;
  pageNumber: number;
  text: string;
  score: number;
}

export interface RetrievalResult {
  sources: RetrievedSource[];
  contextText: string;
}

interface RetrieveOptions {
  topK?: number;
  embeddingProvider?: string;
  documentIds?: string[]; // Optional filter to restrict search to specific documents
}

/**
 * Executes a vector similarity search.
 * First checks Redis Cache. On cache miss, queries Qdrant Cloud and optionally reranks with Cohere.
 * Prisma is entirely bypassed in this retrieval path.
 */
export async function retrieveRelevantChunks(
  query: string,
  options: RetrieveOptions = {}
): Promise<RetrievalResult> {
  const { topK = 5, embeddingProvider, documentIds } = options;

  // 1. Try to fetch search context from Redis cache first
  const redis = await getRedisClient();
  const cacheKeyInput = `${query.trim().toLowerCase()}|${(documentIds || []).sort().join(",")}`;
  const cacheKey = `rag:cache:query:${Buffer.from(cacheKeyInput).toString("base64")}`;

  if (redis) {
    try {
      const cachedResultStr = await redis.get(cacheKey);
      if (cachedResultStr) {
        console.log(`Retrieval CACHE HIT in Redis for query: "${query}"`);
        const cachedResult: RetrievalResult = JSON.parse(cachedResultStr);
        return cachedResult;
      }
      console.log(`Retrieval CACHE MISS in Redis for query: "${query}". Contacting Qdrant...`);
    } catch (cacheErr) {
      console.warn("Failed to read from Redis cache, proceeding to Qdrant lookup:", cacheErr);
    }
  }

  console.log(`Executing Qdrant similarity search for query: "${query}"`);

  // 2. Generate Query Embedding
  const embeddingsModel = getEmbeddingsModel(embeddingProvider);
  const queryEmbedding = await embeddingsModel.embedQuery(query);

  // 3. Build Qdrant Metadata Filter if document list is provided
  let filter: any = undefined;
  if (documentIds && documentIds.length > 0) {
    filter = {
      must: [
        {
          key: "documentId",
          match: {
            any: documentIds,
          },
        },
      ],
    };
  }

  // 4. Search Qdrant Cloud (retrieve extra candidates if Rerank is available)
  const cohereApiKey = process.env.cohere_api || process.env.COHERE_API_KEY;
  const qdrantLimit = cohereApiKey ? Math.max(topK * 3, 15) : topK;

  const searchResults = await qdrant.search(QDRANT_COLLECTION_NAME, {
    vector: queryEmbedding,
    limit: qdrantLimit,
    filter: filter,
    with_payload: true,
  });

  // 5. Map results to initial sources list
  let sources: RetrievedSource[] = searchResults.map((match) => {
    const payload = match.payload as any;
    return {
      documentId: payload.documentId || "",
      documentName: payload.documentName || "Unknown Document",
      pageNumber: payload.pageNumber || 0,
      text: payload.text || "",
      score: match.score,
    };
  });

  // 6. Cohere Rerank (if API key is present and candidates were retrieved)
  if (cohereApiKey && sources.length > 0) {
    try {
      console.log(`Running Cohere Rerank on ${sources.length} candidate chunks (top_n: ${topK})`);
      const rerankResponse = await fetch("https://api.cohere.com/v1/rerank", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${cohereApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "rerank-v3.5",
          query: query,
          documents: sources.map((s) => s.text),
          top_n: topK,
        }),
      });

      if (rerankResponse.ok) {
        const rerankData = await rerankResponse.json();
        
        // Re-map sources based on rerank indices and scores
        const rerankedSources: RetrievedSource[] = rerankData.results.map((item: any) => {
          const originalSource = sources[item.index];
          return {
            ...originalSource,
            score: item.relevance_score, // use the reranker's computed relevance score
          };
        });

        sources = rerankedSources;
        console.log(`Cohere Rerank completed successfully.`);
      } else {
        console.warn(`Cohere Rerank API returned status ${rerankResponse.status}:`, await rerankResponse.text());
        // Fall back to original Qdrant top-k search results
        sources = sources.slice(0, topK);
      }
    } catch (rerankError) {
      console.error("Failed to execute Cohere Rerank fallback to original ranking:", rerankError);
      sources = sources.slice(0, topK);
    }
  }

  // 7. Build combined context string
  const contextText = sources
    .map(
      (source, index) =>
        `[Source ${index + 1}] Document: ${source.documentName} | Page: ${source.pageNumber} (Relevance Score: ${(source.score * 100).toFixed(1)}%)\nContent: ${source.text}`
    )
    .join("\n\n---\n\n");

  const result: RetrievalResult = {
    sources,
    contextText,
  };

  // 8. Store compiled RetrievalResult in Redis cache (TTL: 24 hours)
  if (redis) {
    try {
      await redis.set(cacheKey, JSON.stringify(result), {
        EX: 86400, // 24 hours in seconds
      });
      console.log(`Stored retrieval results in Redis cache for query: "${query}"`);
    } catch (cacheStoreErr) {
      console.warn("Failed to store retrieval results in Redis cache:", cacheStoreErr);
    }
  }

  return result;
}
