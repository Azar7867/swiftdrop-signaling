import Link from "next/link";
import { ShieldCheck, Cpu } from "lucide-react";
import { BrandLogo } from "@/components/common/brand-logo";

export function Footer() {
  return (
    <footer className="border-t border-slate-800/70 bg-[#050811]/90 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <BrandLogo showTagline />
          <p className="max-w-sm text-xs text-slate-400 leading-relaxed">
            Direct browser-to-browser file transfer built on WebRTC DataChannels.
            Zero permanent cloud file storage.
          </p>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-slate-400">
          <Link href="/send" className="hover:text-white transition-colors">
            Send Files
          </Link>
          <Link href="/receive" className="hover:text-white transition-colors">
            Receive Files
          </Link>
          <Link href="/transfer" className="hover:text-white transition-colors">
            Transfer Monitor
          </Link>
          <Link href="/history" className="hover:text-white transition-colors">
            History
          </Link>
          <Link href="/settings" className="hover:text-white transition-colors">
            Settings
          </Link>
        </div>

        <div className="flex flex-col gap-1.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            DTLS-SRTP Encrypted Transport
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-blue-400" />
            Phase 1 · UI &amp; Foundation
          </span>
        </div>
      </div>
    </footer>
  );
}
