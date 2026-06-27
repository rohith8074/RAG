"use client";

import { LayoutShell } from "@/components/common/layout-shell";
import { useRAGStore } from "@/hooks/use-store";
import { toast } from "sonner";
import { 
  Sliders, 
  Cpu, 
  Binary, 
  Bookmark, 
  RefreshCw, 
  Settings as SettingsIcon,
  Compass
} from "lucide-react";

export default function SettingsPage() {
  const {
    selectedModel,
    embeddingProvider,
    chunkSize,
    chunkOverlap,
    temperature,
    topK,
    setSelectedModel,
    setEmbeddingProvider,
    setChunkSize,
    setChunkOverlap,
    setTemperature,
    setTopK,
    resetSettings,
  } = useRAGStore();

  const handleReset = () => {
    resetSettings();
    toast.success("Settings restored to defaults");
  };

  const models = [
    { id: "llama3.1", name: "Llama 3.1 (8B)" },
    { id: "qwen3", name: "Qwen 3 (7B)" },
    { id: "gemma3", name: "Gemma 3 (9B)" },
    { id: "mistral", name: "Mistral (7B)" },
  ];

  const embeddingProviders = [
    { id: "ollama", name: "Ollama (Nomic Embed Text - Local)" },
    { id: "cohere", name: "Cohere Embed (Cloud API)" },
  ];

  return (
    <LayoutShell>
      <div className="flex flex-col space-y-8 max-w-4xl">
        {/* Header Title */}
        <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white font-display">
              RAG Configurations
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Configure parameters for the vectorizer, parsing splitters, and generation models.
            </p>
          </div>
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-350 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs transition-all shadow-sm cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Card 1: Model Selection */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold">
              <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-500">
                <Cpu className="w-4 h-4" />
              </div>
              <h2 className="font-display">Language Model Selection</h2>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                  Active LLM (Ollama API)
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:border-indigo-500 outline-none transition-all text-slate-800 dark:text-slate-200"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
                  Make sure you have downloaded the selected model locally using the Ollama CLI: e.g. <code className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded text-[10px] font-mono">ollama pull {selectedModel}</code>.
                </p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Model Temperature: {temperature}
                  </label>
                  <span className="text-xs text-slate-450 dark:text-slate-500 font-mono">
                    {temperature === 0 ? "Strict" : temperature > 0.8 ? "Creative" : "Balanced"}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1.2"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-100 dark:bg-slate-950 rounded-lg appearance-none"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Vector Embeddings */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold">
              <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-500">
                <Binary className="w-4 h-4" />
              </div>
              <h2 className="font-display">Embedding Provider</h2>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                  Vector Model Provider
                </label>
                <select
                  value={embeddingProvider}
                  onChange={(e) => setEmbeddingProvider(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:border-indigo-500 outline-none transition-all text-slate-800 dark:text-slate-200"
                >
                  {embeddingProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
                  Cohere Embed v4 requires a valid <code className="font-mono text-[10px]">COHERE_API_KEY</code> set in your environment file.
                </p>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Retrieve Top-K Chunks: {topK}
                  </label>
                </div>
                <input
                  type="range"
                  min="2"
                  max="15"
                  step="1"
                  value={topK}
                  onChange={(e) => setTopK(parseInt(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-100 dark:bg-slate-950 rounded-lg appearance-none"
                />
              </div>
            </div>
          </div>

          {/* Card 3: Chunking parameters */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5 md:col-span-2">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold">
              <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-500">
                <Sliders className="w-4 h-4" />
              </div>
              <h2 className="font-display">Recursive Text Splitter Configuration</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Chunk Size (characters)
                  </label>
                  <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded">
                    {chunkSize} chars
                  </span>
                </div>
                <input
                  type="range"
                  min="200"
                  max="3000"
                  step="100"
                  value={chunkSize}
                  onChange={(e) => setChunkSize(parseInt(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-100 dark:bg-slate-950 rounded-lg appearance-none"
                />
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Larger chunks preserve broader document context but dilute query embedding search precision.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Chunk Overlap (characters)
                  </label>
                  <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded">
                    {chunkOverlap} chars
                  </span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="600"
                  step="20"
                  value={chunkOverlap}
                  onChange={(e) => setChunkOverlap(parseInt(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-100 dark:bg-slate-950 rounded-lg appearance-none"
                />
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Overlap guarantees information is not missed at split boundaries. Typically 10-20% of chunk size.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </LayoutShell>
  );
}
