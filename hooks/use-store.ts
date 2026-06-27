import { create } from "zustand";
import { persist } from "zustand/middleware";

interface RAGState {
  activeSessionId: string | null;
  selectedModel: string;
  embeddingProvider: string;
  chunkSize: number;
  chunkOverlap: number;
  temperature: number;
  topK: number;
  
  setActiveSessionId: (id: string | null) => void;
  setSelectedModel: (model: string) => void;
  setEmbeddingProvider: (provider: string) => void;
  setChunkSize: (size: number) => void;
  setChunkOverlap: (overlap: number) => void;
  setTemperature: (temp: number) => void;
  setTopK: (k: number) => void;
  resetSettings: () => void;
}

const DEFAULT_SETTINGS = {
  selectedModel: "llama3.1",
  embeddingProvider: "ollama",
  chunkSize: 1000,
  chunkOverlap: 100,
  temperature: 0.7,
  topK: 5,
};

export const useRAGStore = create<RAGState>()(
  persist(
    (set) => ({
      activeSessionId: null,
      ...DEFAULT_SETTINGS,

      setActiveSessionId: (id) => set({ activeSessionId: id }),
      setSelectedModel: (model) => set({ selectedModel: model }),
      setEmbeddingProvider: (provider) => set({ embeddingProvider: provider }),
      setChunkSize: (size) => set({ chunkSize: size }),
      setChunkOverlap: (overlap) => set({ chunkOverlap: overlap }),
      setTemperature: (temp) => set({ temperature: temp }),
      setTopK: (k) => set({ topK: k }),
      resetSettings: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: "aurarag-storage",
      partialize: (state) => ({
        selectedModel: state.selectedModel,
        embeddingProvider: state.embeddingProvider,
        chunkSize: state.chunkSize,
        chunkOverlap: state.chunkOverlap,
        temperature: state.temperature,
        topK: state.topK,
      }),
    }
  )
);
