"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Sliders,
  Cpu,
  CheckCircle2,
  XCircle,
  Shield,
  HardDrive,
} from "lucide-react";
import {
  CHUNK_SIZE_OPTIONS,
  type BrowserCapabilities,
  type IceTransportPolicyMode,
} from "@swiftdrop/shared";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useClientEnvironment } from "@/hooks/use-client-environment";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const { settings, updateSettings } = usePreferencesStore();
  const { isClient, capabilities } = useClientEnvironment(settings.deviceName);
  const caps: BrowserCapabilities | null = isClient ? capabilities : null;

  const capabilityRows = caps
    ? [
        {
          label: "WebRTC PeerConnection",
          supported: caps.webRTC,
          note: "Required for direct browser-to-browser connections",
        },
        {
          label: "RTCDataChannel",
          supported: caps.dataChannel,
          note: "Streams binary file chunks over DTLS-SRTP",
        },
        {
          label: "File System Access API (showSaveFilePicker)",
          supported: caps.fileSystemAccess,
          note: "Enables direct-to-disk streaming for multi-GB transfers without RAM buildup",
        },
        {
          label: "Folder Selection (webkitdirectory)",
          supported: caps.directoryUpload,
          note: "Preserves relative folder hierarchy when picking directories",
        },
        {
          label: "Web Crypto SHA-256",
          supported: caps.webCryptoSha256,
          note: "Verifies end-to-end file integrity after transfer",
        },
        {
          label: "Camera QR Scanner Access",
          supported: caps.cameraQrScan,
          note: "Allows in-browser camera preview for QR pairing",
        },
      ]
    : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Settings &amp; Diagnostics</h1>
          <Badge variant="default">Client Preferences</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Tune WebRTC transport options, chunk sizing, and inspect your browser&apos;s storage capabilities.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-blue-400" />
                Transfer Engine Preferences
              </CardTitle>
              <CardDescription>
                Saved locally in your browser. Applies to future WebRTC sessions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="device-name"
                  className="text-xs font-medium uppercase tracking-wider text-slate-400"
                >
                  Device Display Name
                </label>
                <Input
                  id="device-name"
                  value={settings.deviceName}
                  onChange={(e) => updateSettings({ deviceName: e.target.value })}
                  placeholder="Auto-detected (e.g. Windows · Chrome)"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Chunk Size
                </span>
                <div className="grid gap-2">
                  {CHUNK_SIZE_OPTIONS.map((opt) => {
                    const active = settings.chunkSizeBytes === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          updateSettings({ chunkSizeBytes: opt.value });
                          toast.success(`Chunk size set to ${opt.label}`);
                        }}
                        className={cn(
                          "flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer",
                          active
                            ? "border-blue-500/50 bg-blue-500/15 text-white"
                            : "border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700"
                        )}
                      >
                        <span>{opt.label}</span>
                        {active && <Badge variant="default">Active</Badge>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Shield className="h-3.5 w-3.5" />
                  ICE Transport Policy
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        mode: "all",
                        title: "Direct + Relay (All)",
                        desc: "Fastest; prefers LAN/direct P2P",
                      },
                      {
                        mode: "relay",
                        title: "Relay Only (TURN)",
                        desc: "Hides peer IP behind TURN",
                      },
                    ] as const
                  ).map((item) => {
                    const active = settings.iceTransportPolicy === item.mode;
                    return (
                      <button
                        key={item.mode}
                        type="button"
                        onClick={() => {
                          updateSettings({
                            iceTransportPolicy: item.mode as IceTransportPolicyMode,
                          });
                          toast.success(`ICE policy set to ${item.title}`);
                        }}
                        className={cn(
                          "rounded-xl border p-3 text-left transition-colors cursor-pointer",
                          active
                            ? "border-violet-500/50 bg-violet-500/15 text-white"
                            : "border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700"
                        )}
                      >
                        <p className="text-sm font-medium">{item.title}</p>
                        <p className="mt-1 text-xs text-slate-400">{item.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <HardDrive className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-white">
                      Prefer File System Access API
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Write received chunks incrementally to disk when supported by the browser.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.preferFileSystemAccess}
                  onChange={(e) =>
                    updateSettings({ preferFileSystemAccess: e.target.checked })
                  }
                  className="h-4 w-4 accent-blue-500"
                />
              </label>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-violet-400" />
                Browser Capability Matrix
              </CardTitle>
              <CardDescription>
                Real-time feature detection for this browser session.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {capabilityRows.length === 0 ? (
                <p className="text-sm text-slate-400">Checking browser APIs...</p>
              ) : (
                capabilityRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">{row.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{row.note}</p>
                    </div>
                    {row.supported ? (
                      <Badge variant="success" className="shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Supported
                      </Badge>
                    ) : (
                      <Badge variant="warning" className="shrink-0">
                        <XCircle className="h-3.5 w-3.5" />
                        Unavailable
                      </Badge>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
