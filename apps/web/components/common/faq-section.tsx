"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "Are my files ever uploaded to a SwiftDrop server?",
    a: "No. File bytes flow directly between the sender's browser and the receiver's browser over an encrypted WebRTC DataChannel. The signaling server only coordinates room membership, SDP offers/answers, and ICE candidates.",
  },
  {
    q: "How large can files be?",
    a: "On desktop browsers supporting the File System Access API (Chrome, Edge), SwiftDrop streams chunks directly to disk without buffering the entire file in RAM, enabling multi-gigabyte transfers subject to your available disk space and connection stability. Browsers without direct disk streaming have memory limits and will display a clear notice.",
  },
  {
    q: "What happens if devices are on different Wi-Fi or cellular networks?",
    a: "SwiftDrop uses STUN to discover direct peer paths and automatically falls back to a Coturn TURN relay when strict NATs or firewalls block direct connections. The UI explicitly tells you whether your connection is Direct P2P or Relayed via TURN.",
  },
  {
    q: "Can a transfer continue if the sender closes their browser?",
    a: "No. Because files are not stored in the cloud, the sender's browser must stay open with access to the source File objects. If the connection drops temporarily, the sender and receiver can reconnect and resume from the last confirmed chunk.",
  },
  {
    q: "Do I need an account to send or receive files?",
    a: "No account is required. Anyone can open SwiftDrop, select files, share a one-time room code or QR code, and start transferring immediately.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = React.useState<number | null>(0);

  return (
    <div className="space-y-3">
      {FAQS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={item.q}
            className="glass-panel rounded-2xl overflow-hidden transition-colors"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-medium text-white hover:bg-slate-800/30 transition-colors cursor-pointer"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
                  isOpen && "rotate-180 text-blue-400"
                )}
              />
            </button>
            {isOpen && (
              <div className="border-t border-slate-800/70 px-5 py-4 text-sm text-slate-300 leading-relaxed">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
