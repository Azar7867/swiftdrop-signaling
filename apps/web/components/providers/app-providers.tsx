"use client";

import { Toaster } from "sonner";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster
        theme="dark"
        position="bottom-right"
        richColors
        toastOptions={{
          style: {
            background: "rgba(13, 19, 36, 0.92)",
            border: "1px solid rgba(148, 163, 184, 0.2)",
            backdropFilter: "blur(12px)",
          },
        }}
      />
    </>
  );
}
