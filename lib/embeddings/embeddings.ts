import { OllamaEmbeddings } from "@langchain/ollama";

const NOMIC_API_URL = "https://api-atlas.nomic.ai/v1/embedding/text";
const NOMIC_MODEL = "nomic-embed-text-v1.5";

class NomicEmbeddings {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async embed(texts: string[], taskType: "search_document" | "search_query"): Promise<number[][]> {
    const res = await fetch(NOMIC_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: NOMIC_MODEL, texts, task_type: taskType }),
    });

    if (!res.ok) {
      throw new Error(`Nomic Embeddings API error ${res.status}: ${await res.text()}`);
    }

    const data = await res.json();
    return data.embeddings as number[][];
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    return this.embed(texts, "search_document");
  }

  async embedQuery(text: string): Promise<number[]> {
    const results = await this.embed([text], "search_query");
    return results[0];
  }
}

export function getEmbeddingsModel(_provider?: string) {
  const nomicApiKey = process.env.NOMIC_API_KEY || process.env.Nomic_Embeddings;

  if (nomicApiKey) {
    return new NomicEmbeddings(nomicApiKey);
  }

  // Fallback to local Ollama nomic-embed-text
  return new OllamaEmbeddings({
    baseUrl: process.env.OLLAMA_HOST || "http://localhost:11434",
    model: process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text",
  });
}
