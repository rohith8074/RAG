import { QdrantClient } from "@qdrant/js-client-rest";

const qdrantUrl = process.env.Qdrant_Url || process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.Qdrant_Api_key || process.env.QDRANT_API_KEY;

export const qdrant = new QdrantClient({
  url: qdrantUrl,
  apiKey: qdrantApiKey || undefined,
  checkCompatibility: false, // Prevents version checks from failing on sandbox/different API endpoints
});

/**
 * Ensures a collection exists in Qdrant. If it doesn't, creates it.
 */
export async function ensureCollection(collectionName: string, vectorSize: number) {
  try {
    const collections = await qdrant.getCollections();
    const exists = collections.collections.some(
      (c) => c.name === collectionName
    );

    if (!exists) {
      await qdrant.createCollection(collectionName, {
        vectors: {
          size: vectorSize,
          distance: "Cosine",
        },
      });
      console.log(`Created Qdrant collection: ${collectionName}`);
    }
  } catch (error) {
    console.error(`Failed to ensure Qdrant collection ${collectionName}:`, error);
    throw error;
  }
}
