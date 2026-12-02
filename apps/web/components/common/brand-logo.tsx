import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  showTagline?: boolean;
}

export function BrandLogo({ className, showTagline = false }: BrandLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-blue-950/60 ring-1 ring-white/15">
        <Zap className="h-5 w-5 text-white" strokeWidth={2.2} />
      </div>
      <div className="flex flex-col">
        <span className="text-lg font-bold tracking-tight text-white leading-none">
          Swift<span className="text-blue-400">Drop</span>
        </span>
        {showTagline && (
          <span className="text-[11px] text-slate-400 mt-0.5">
            Direct P2P Transfer
          </span>
        )}
      </div>
    </div>
  );
}
