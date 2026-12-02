"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Send,
  Download,
  ShieldCheck,
  Wifi,
  Lock,
  Cpu,
  Laptop,
  Smartphone,
  Monitor,
  CheckCircle2,
  ArrowRight,
  HardDrive,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { DropZone } from "@/components/common/drop-zone";
import { PeerDiagram } from "@/components/common/peer-diagram";
import { FaqSection } from "@/components/common/faq-section";
import { BrandLogo } from "@/components/common/brand-logo";
import { useSessionStore } from "@/stores/session-store";
import { useClientEnvironment } from "@/hooks/use-client-environment";
import type { PickedFileItem } from "@/lib/file-picker";

const STEPS = [
  {
    step: "01",
    title: "Select files locally",
    desc: "Pick any files or folders directly from your device. SwiftDrop keeps references to your local File objects without uploading a single byte.",
  },
  {
    step: "02",
    title: "Share code or scan QR",
    desc: "Send the short 8-character connection code, shareable URL, or QR code to the receiving device on the same Wi-Fi or across the internet.",
  },
  {
    step: "03",
    title: "Stream peer-to-peer",
    desc: "Once the receiver accepts, chunks stream directly over an encrypted WebRTC DataChannel with backpressure control and SHA-256 verification.",
  },
];

const DEVICES = [
  { name: "Windows", detail: "Chrome, Edge, Firefox · Direct disk streaming on Chromium", icon: Monitor },
  { name: "macOS", detail: "Chrome, Edge, Safari, Firefox · Folder & multi-file support", icon: Laptop },
  { name: "Linux", detail: "Chromium, Firefox · High-throughput LAN & WAN transfers", icon: Cpu },
  { name: "Android", detail: "Chrome & mobile browsers · Instant QR code pairing", icon: Smartphone },
  { name: "iOS / iPadOS", detail: "Safari & iOS browsers · Touch-friendly stream fallback", icon: Smartphone },
];

export default function LandingPage() {
  const router = useRouter();
  const addFiles = useSessionStore((s) => s.addFiles);
  const { capabilities } = useClientEnvironment();
  const supportsDirectory = capabilities.directoryUpload;

  const handleQuickPick = (picked: PickedFileItem[]) => {
    const added = addFiles(picked);
    if (added > 0) {
      toast.success(`Added ${added} ${added === 1 ? "file" : "files"} to your send queue`);
      router.push("/send");
    }
  };

  return (
    <div className="relative overflow-hidden">
      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-20 sm:pb-24">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo />
              <Badge variant="default">WebRTC DataChannels · Zero Cloud</Badge>
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
              Share Files{" "}
              <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-violet-400 bg-clip-text text-transparent">
                Without Limits.
              </span>
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-slate-300 leading-relaxed">
              Transfer files directly between devices. No cloud uploads. No storage restrictions.
              Built for multi-gigabyte speed across Wi-Fi or the open internet.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Button asChild size="lg" className="sm:px-7">
                <Link href="/send">
                  <Send className="h-4 w-4" />
                  Start Sending
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg" className="sm:px-7">
                <Link href="/receive">
                  <Download className="h-4 w-4" />
                  Receive Files
                </Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs sm:text-sm text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                No account required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                DTLS-SRTP end-to-end encrypted
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Direct P2P + TURN fallback
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <PeerDiagram />
            <DropZone
              onFilesPicked={handleQuickPick}
              supportsDirectory={supportsDirectory}
              compact
            />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-t border-slate-800/70 bg-slate-950/35 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 mb-10">
            <Badge variant="violet">How It Works</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Direct device-to-device delivery in three steps
            </h2>
            <p className="text-sm sm:text-base text-slate-400">
              Your browser acts as both the source and the destination — no middleman file server.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {STEPS.map((item) => (
              <Card key={item.step} className="glass-panel-hover">
                <CardHeader>
                  <span className="font-mono text-xs font-semibold text-blue-400">
                    STEP {item.step}
                  </span>
                  <CardTitle className="mt-1">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Direct Transfer & Security */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/25">
                <Wifi className="h-5 w-5" />
              </div>
              <CardTitle>Direct Transfer Architecture</CardTitle>
              <CardDescription>
                Optimized for local Wi-Fi speed and resilient across restrictive networks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-300">
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="font-medium text-white">1. Chunked Streaming &amp; Backpressure</p>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Reads files incrementally via <code className="text-blue-300">File.slice()</code> in
                  64 KB–256 KB chunks and monitors <code className="text-blue-300">bufferedAmount</code> so
                  browser memory stays flat during multi-gigabyte runs.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="font-medium text-white">2. Transparent Direct vs. TURN Relay Status</p>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Prefers direct LAN/WAN peer paths whenever NAT traversal succeeds. When corporate
                  firewalls block P2P, SwiftDrop falls back to Coturn TURN and flags the relay badge.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="font-medium text-white">3. Direct-to-Disk Writing</p>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Uses the File System Access API on supported desktop browsers to write straight to
                  storage, with clear memory-safe fallbacks elsewhere.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <CardTitle>Security &amp; Privacy by Design</CardTitle>
              <CardDescription>
                Built so neither SwiftDrop servers nor intermediaries can inspect or retain your files.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-300">
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <Lock className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-white">DTLS-SRTP DataChannel Encryption</p>
                  <p className="mt-1 text-xs text-slate-400">
                    All WebRTC DataChannel traffic is encrypted in transit. Even when forwarded through
                    a TURN relay, payload frames remain DTLS-encrypted.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <HardDrive className="h-4 w-4 text-blue-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-white">Explicit Receiver Confirmation</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Receivers inspect file names, paths, and sizes before accepting. Nothing is ever
                    auto-downloaded or auto-executed.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <ShieldCheck className="h-4 w-4 text-violet-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-white">Ephemeral Rooms &amp; Optional Passwords</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Cryptographically random room codes expire automatically and support optional
                    room password protection plus 2-peer room caps.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Supported Devices */}
      <section className="border-t border-slate-800/70 bg-slate-950/35 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="space-y-2">
              <Badge variant="default">Cross-Platform</Badge>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Works across desktop and mobile browsers
              </h2>
            </div>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300"
            >
              Inspect your browser capabilities
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {DEVICES.map(({ name, detail, icon: Icon }) => (
              <Card key={name} className="glass-panel-hover p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-blue-300 mb-3">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-white">{name}</h3>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{detail}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center space-y-2 mb-10">
            <Badge variant="neutral">FAQ</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-slate-400">
              Honest answers about P2P limits, browser APIs, and privacy.
            </p>
          </div>
          <FaqSection />
        </div>
      </section>
    </div>
  );
}
