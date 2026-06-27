import { ChatOllama } from "@langchain/ollama";

export interface OllamaConfig {
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export function getOllamaModel(config?: OllamaConfig) {
  const modelName = config?.model || process.env.OLLAMA_MODEL || "llama3.1";
  const temperature = config?.temperature !== undefined ? config.temperature : 0.7;
  const maxTokens = config?.maxTokens || undefined;

  return new ChatOllama({
    baseUrl: process.env.OLLAMA_HOST || "http://localhost:11434",
    model: modelName,
    temperature: temperature,
    maxRetries: 2,
  });
}
