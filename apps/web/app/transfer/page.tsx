"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  Pause,
  Play,
  XCircle,
  RefreshCw,
  Link2,
  Laptop,
  ArrowRight,
  Send,
  Download,
  Gauge,
  Clock,
  HardDrive,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ConnectionBadge } from "@/components/common/connection-badge";
import { FileTypeIcon } from "@/components/common/file-icon";
import { useSessionStore } from "@/stores/session-store";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useClientEnvironment } from "@/hooks/use-client-environment";
import { useSignalingSession } from "@/hooks/use-signaling-session";
import {
  cancelActiveTransfer,
  pauseActiveTransfer,
  resumeActiveTransfer,
} from "@/lib/webrtc-manager";
import { formatBytes, formatDuration, formatSpeed } from "@/lib/utils";

export default function TransferPage() {
  const {
    role,
    files,
    offeredFiles,
    session,
    connectionStatus,
    connectionPath,
    dataChannelOpen,
    peerHandshakeConfirmed,
    iceStats,
    hasTurnConfigured,
    peerDevice,
    transfers,
  } = useSessionStore();
  const deviceName = usePreferencesStore((s) => s.settings.deviceName);
  const { deviceInfo } = useClientEnvironment(deviceName);
  const { retryConnection } = useSignalingSession();
  const localDeviceLabel = deviceInfo.label;

  const activeTransfer =
    transfers.find((t) => t.status === "transferring" || t.status === "paused") ??
    transfers[0] ??
    null;

  const displayDescriptors = React.useMemo(
    () => (role === "receiver" ? offeredFiles : files.map((f) => f.descriptor)),
    [role, offeredFiles, files]
  );

  const totalQueueBytes = React.useMemo(
    () => displayDescriptors.reduce((sum, item) => sum + item.size, 0),
    [displayDescriptors]
  );

  const transferById = React.useMemo(() => {
    const map = new Map<string, (typeof transfers)[number]>();
    for (const t of transfers) map.set(t.fileId, t);
    return map;
  }, [transfers]);

  const batchTransferredBytes = React.useMemo(() => {
    if (transfers.length === 0) return 0;
    return displayDescriptors.reduce(
      (sum, desc) => sum + (transferById.get(desc.id)?.transferredBytes ?? 0),
      0
    );
  }, [displayDescriptors, transferById, transfers.length]);

  const displayedTotalBytes = totalQueueBytes > 0 ? totalQueueBytes : activeTransfer?.totalBytes ?? 0;
  const displayedTransferred =
    totalQueueBytes > 0 ? batchTransferredBytes : activeTransfer?.transferredBytes ?? 0;
  const displayedRemaining = Math.max(0, displayedTotalBytes - displayedTransferred);
  const displayedPercent =
    displayedTotalBytes > 0
      ? Math.min(100, (displayedTransferred / displayedTotalBytes) * 100)
      : activeTransfer?.percentage ?? 0;
  const displayedSpeed = activeTransfer ? activeTransfer.speedBytesPerSec : 0;
  const displayedEta = activeTransfer ? activeTransfer.etaSeconds : null;

  const isTransferActive =
    activeTransfer?.status === "transferring" || activeTransfer?.status === "paused";
  const isPaused = activeTransfer?.status === "paused";

  const handleCopyShareLink = async () => {
    if (!session?.shareUrl) return;
    try {
      await navigator.clipboard.writeText(session.shareUrl);
      toast.success("Sharing link copied to clipboard");
    } catch {
      toast.error("Failed to copy sharing link");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Transfer Monitor</h1>
            <Badge variant="default">Real-Time Telemetry</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Live WebRTC DataChannel throughput, chunk progress, and connection path telemetry.
          </p>
        </div>
        <ConnectionBadge status={connectionStatus} path={connectionPath} />
      </div>

      {displayDescriptors.length === 0 && !session && !activeTransfer ? (
        <Card className="p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800/80 border border-slate-700 text-blue-400 mb-4">
            <Activity className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-semibold text-white">No active transfer session</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Select files to send or join an incoming session with a connection code to monitor
            real-time peer-to-peer transfer progress here.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href="/send">
                <Send className="h-4 w-4" />
                Start Sending
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/receive">
                <Download className="h-4 w-4" />
                Receive Files
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Peer Pair Overview */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 border border-blue-500/25">
                  <Laptop className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-400">Sender Device</p>
                  <p className="text-sm font-semibold text-white">
                    {role === "receiver"
                      ? peerDevice?.label ?? "Waiting for sender"
                      : localDeviceLabel}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/25">
                  <Laptop className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-400">Receiver Device</p>
                  <p className="text-sm font-semibold text-white">
                    {role === "receiver"
                      ? localDeviceLabel
                      : peerDevice?.label ?? "Waiting for peer connection"}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Real-Time Progress Card */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle>
                  {activeTransfer
                    ? activeTransfer.fileName
                    : displayDescriptors.length === 1
                    ? displayDescriptors[0]?.name
                    : `${displayDescriptors.length} files queued`}
                </CardTitle>
                <CardDescription className="mt-1">
                  Total payload: {formatBytes(displayedTotalBytes)}
                </CardDescription>
              </div>
              <div className="text-left sm:text-right">
                <span className="font-mono text-2xl font-bold text-white">
                  {displayedPercent.toFixed(1)}%
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              <Progress value={displayedPercent} />

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <HardDrive className="h-3.5 w-3.5 text-blue-400" />
                    Transferred
                  </div>
                  <p className="mt-1 font-mono text-base font-semibold text-white">
                    {formatBytes(displayedTransferred)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                    Remaining
                  </div>
                  <p className="mt-1 font-mono text-base font-semibold text-white">
                    {formatBytes(displayedRemaining)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                    Speed
                  </div>
                  <p className="mt-1 font-mono text-base font-semibold text-white">
                    {formatSpeed(displayedSpeed)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5 text-violet-400" />
                    Estimated Time
                  </div>
                  <p className="mt-1 font-mono text-base font-semibold text-white">
                    {formatDuration(displayedEta)}
                  </p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-800/80">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!isTransferActive || isPaused}
                  onClick={pauseActiveTransfer}
                >
                  <Pause className="h-4 w-4" />
                  Pause
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!isTransferActive || !isPaused}
                  onClick={resumeActiveTransfer}
                >
                  <Play className="h-4 w-4" />
                  Resume
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={!isTransferActive}
                  onClick={cancelActiveTransfer}
                >
                  <XCircle className="h-4 w-4" />
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!session}
                  onClick={retryConnection}
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Connection
                </Button>

                {session?.shareUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyShareLink}
                    className="sm:ml-auto"
                  >
                    <Link2 className="h-4 w-4" />
                    Copy Sharing Link
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* WebRTC DataChannel & ICE Diagnostics */}
          {session && (
            <Card>
              <CardHeader>
                <CardTitle>WebRTC Transport Telemetry</CardTitle>
                <CardDescription>
                  Live ICE candidate path, DataChannel state, and STUN/TURN status.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <p className="text-slate-400">DataChannel</p>
                  <p className="mt-1 font-semibold text-white">
                    {dataChannelOpen
                      ? peerHandshakeConfirmed
                        ? "Open (Handshake OK)"
                        : "Open"
                      : "Negotiating / Closed"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <p className="text-slate-400">ICE Candidate Pair</p>
                  <p className="mt-1 font-mono font-semibold text-white">
                    {iceStats?.localCandidateType || iceStats?.remoteCandidateType
                      ? `${iceStats.localCandidateType ?? "?"} ↔ ${
                          iceStats.remoteCandidateType ?? "?"
                        }`
                      : "Pending ICE"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <p className="text-slate-400">Round-Trip Time</p>
                  <p className="mt-1 font-mono font-semibold text-white">
                    {iceStats?.roundTripTimeMs !== undefined
                      ? `${iceStats.roundTripTimeMs} ms`
                      : "--"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                  <p className="text-slate-400">TURN Relay Fallback</p>
                  <p className="mt-1 font-semibold text-white">
                    {hasTurnConfigured ? "Configured (Ready)" : "STUN Only (No TURN env)"}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Queue list */}
          {displayDescriptors.length > 0 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Transfer Queue ({displayDescriptors.length})</CardTitle>
                  <CardDescription className="mt-1">
                    {role === "receiver"
                      ? "Offered files waiting for WebRTC DataChannel stream."
                      : "Files are held locally in browser memory as File references ready for chunked streaming."}
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href={role === "receiver" ? "/receive" : "/send"}>
                    {role === "receiver" ? "Receiver View" : "Edit Queue"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-slate-800/70">
                  {displayDescriptors.map((descriptor) => {
                    const snap = transferById.get(descriptor.id);
                    const status = snap?.status ?? "queued";
                    return (
                      <li
                        key={descriptor.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <FileTypeIcon
                            mimeType={descriptor.type}
                            fileName={descriptor.name}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {descriptor.relativePath}
                            </p>
                            <p className="text-xs text-slate-400">
                              {formatBytes(descriptor.size)}
                              {snap && snap.status === "transferring"
                                ? ` · ${snap.percentage.toFixed(0)}%`
                                : ""}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant={
                            status === "completed"
                              ? "success"
                              : status === "transferring"
                              ? "default"
                              : status === "paused"
                              ? "warning"
                              : status === "failed" || status === "cancelled"
                              ? "destructive"
                              : "neutral"
                          }
                        >
                          {status === "completed" && snap?.integrityVerified
                            ? "SHA-256 Verified"
                            : status}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
