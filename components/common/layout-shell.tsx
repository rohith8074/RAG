import { ReactNode } from "react";
import { Sidebar } from "./sidebar";

export function LayoutShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Sidebar Navigation */}
      <Sidebar />

      {/* Main Panel Area */}
      <main className="flex-1 pl-64 min-h-screen flex flex-col relative">
        <div className="flex-1 p-8 md:p-10 max-w-7xl w-full mx-auto flex flex-col">
          {children}
        </div>
      </main>
    </div>
  );
}
