"use client";

import { motion } from "framer-motion";
import { Laptop, Smartphone, ShieldCheck, ArrowLeftRight } from "lucide-react";

export function PeerDiagram() {
  return (
    <div className="glass-panel relative overflow-hidden rounded-2xl p-6">
      <div className="absolute inset-0 bg-grid-pattern opacity-35 pointer-events-none" />
      <div className="relative flex flex-col gap-5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            WebRTC DTLS-SRTP Channel
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
            Zero Cloud Storage
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 py-2">
          {/* Sender Device */}
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/80 px-4 py-3.5 w-32">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 border border-blue-500/25">
              <Laptop className="h-5 w-5" />
            </div>
            <div className="text-center">
              <p className="text-xs font-semibold text-white">Sender</p>
              <p className="text-[11px] text-slate-400">File.slice()</p>
            </div>
          </div>

          {/* Animated P2P stream bridge */}
          <div className="relative flex-1 flex flex-col items-center justify-center px-2">
            <div className="relative h-1 w-full rounded-full bg-slate-800 overflow-hidden">
              <motion.div
                className="absolute inset-y-0 w-12 rounded-full bg-gradient-to-r from-transparent via-blue-400 to-violet-400"
                animate={{ x: ["-48px", "220px"] }}
                transition={{
                  repeat: Infinity,
                  duration: 2.2,
                  ease: "easeInOut",
                }}
              />
            </div>
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-200">
              <ArrowLeftRight className="h-3 w-3" />
              Direct DataChannel
            </div>
          </div>

          {/* Receiver Device */}
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/80 px-4 py-3.5 w-32">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/25">
              <Smartphone className="h-5 w-5" />
            </div>
            <div className="text-center">
              <p className="text-xs font-semibold text-white">Receiver</p>
              <p className="text-[11px] text-slate-400">Disk Stream</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
            <p className="text-[11px] text-slate-400">Transfer Path</p>
            <p className="text-xs font-semibold text-white mt-0.5">LAN / WAN / TURN</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
            <p className="text-[11px] text-slate-400">Verification</p>
            <p className="text-xs font-semibold text-white mt-0.5">SHA-256 Digest</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
            <p className="text-[11px] text-slate-400">Signaling</p>
            <p className="text-xs font-semibold text-white mt-0.5">Metadata Only</p>
          </div>
        </div>
      </div>
    </div>
  );
}
