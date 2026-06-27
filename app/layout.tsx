import type { Metadata } from "next";
import { Providers } from "./providers";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "AuraRAG - Production-Grade Document AI & Chatbot",
  description: "Enterprise RAG system featuring LlamaIndex summaries, Qdrant similarity searches, Ollama streaming, and Opik evaluations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Providers>
          <div className="flex-1 flex flex-col min-h-screen">
            {children}
          </div>
          <Toaster position="bottom-right" richColors />
        </Providers>
      </body>
    </html>
  );
}
