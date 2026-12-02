"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Copy,
  Check,
  Trash2,
  Lock,
  QrCode,
  Link2,
  Radio,
  AlertCircle,
  ArrowRight,
  FolderTree,
  X,
  Loader2,
  UserCheck,
} from "lucide-react";
import { formatShareCode } from "@swiftdrop/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DropZone } from "@/components/common/drop-zone";
import { FileTypeIcon } from "@/components/common/file-icon";
import { ConnectionBadge } from "@/components/common/connection-badge";
import { useSessionStore } from "@/stores/session-store";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useClientEnvironment } from "@/hooks/use-client-environment";
import { useSignalingSession } from "@/hooks/use-signaling-session";
import { renderQrCodeDataUrl } from "@/lib/room-crypto";
import { formatBytes } from "@/lib/utils";
import type { PickedFileItem } from "@/lib/file-picker";

export default function SendPage() {
  const {
    files,
    session,
    roomPassword,
    signalingError,
    connectionStatus,
    connectionPath,
    dataChannelOpen,
    peerHandshakeConfirmed,
    iceStats,
    peerDevice,
    transferDecision,
    transfers,
    addFiles,
    removeFile,
    clearFiles,
    setRoomPassword,
  } = useSessionStore();

  const deviceName = usePreferencesStore((s) => s.settings.deviceName);
  const { capabilities, deviceInfo } = useClientEnvironment(deviceName);
  const { busy, createRoomSession, leaveCurrentRoom } = useSignalingSession();
  const supportsDirectory = capabilities.directoryUpload;
  const deviceLabel = deviceInfo.label;

  const [qrDataUrl, setQrDataUrl] = React.useState<string>("");
  const [copiedField, setCopiedField] = React.useState<"code" | "link" | null>(null);
  const [usePassword, setUsePassword] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    if (!session?.shareUrl) return;
    renderQrCodeDataUrl(session.shareUrl)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [session?.shareUrl]);

  const activeQrUrl = session?.shareUrl ? qrDataUrl : "";

  const totalBytes = React.useMemo(
    () => files.reduce((acc, item) => acc + item.descriptor.size, 0),
    [files]
  );

  const handleFilesPicked = (picked: PickedFileItem[]) => {
    const added = addFiles(picked);
    if (added > 0) {
      toast.success(`Added ${added} ${added === 1 ? "file" : "files"}`);
    } else {
      toast.info("Selected files are already in the queue");
    }
  };

  const handleCreateSession = async () => {
    if (files.length === 0) {
      toast.error("Select at least one file before creating a sharing session");
      return;
    }
    if (usePassword && roomPassword.trim().length < 4) {
      toast.error("Room password must be at least 4 characters");
      return;
    }

    await createRoomSession({
      files: files.map((f) => f.descriptor),
      device: deviceInfo,
      password: usePassword ? roomPassword : undefined,
    });
  };

  const handleCopy = async (text: string, field: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      toast.success(field === "code" ? "Connection code copied" : "Share link copied");
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.error("Unable to copy to clipboard");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Send Files</h1>
            <Badge variant="default">Sender</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Keep this tab open so your browser retains direct access to your selected files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{deviceLabel}</Badge>
          <ConnectionBadge status={connectionStatus} path={connectionPath} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: File selection & queue */}
        <div className="lg:col-span-7 space-y-6">
          <DropZone
            onFilesPicked={handleFilesPicked}
            supportsDirectory={supportsDirectory}
          />

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div>
                <CardTitle>Selected Files ({files.length})</CardTitle>
                <CardDescription className="mt-1">
                  Total size:{" "}
                  <span className="text-slate-200 font-medium">
                    {formatBytes(totalBytes)}
                  </span>
                </CardDescription>
              </div>
              {files.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    leaveCurrentRoom();
                    clearFiles();
                    toast.info("Cleared selected files");
                  }}
                  className="text-slate-400 hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear All
                </Button>
              )}
            </CardHeader>

            <CardContent>
              {files.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/35 py-10 text-center">
                  <p className="text-sm text-slate-400">No files selected yet.</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Drag &amp; drop files or folders above to prepare a transfer.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-800/80 max-h-[420px] overflow-y-auto pr-1">
                  {files.map(({ descriptor }) => {
                    const isNested = descriptor.relativePath !== descriptor.name;
                    return (
                      <li
                        key={descriptor.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800/80 border border-slate-700/60">
                            <FileTypeIcon
                              mimeType={descriptor.type}
                              fileName={descriptor.name}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {descriptor.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                              <span>{formatBytes(descriptor.size)}</span>
                              {isNested && (
                                <span className="inline-flex items-center gap-1 truncate text-slate-500">
                                  <FolderTree className="h-3 w-3 shrink-0" />
                                  {descriptor.relativePath}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFile(descriptor.id)}
                          disabled={Boolean(session)}
                          aria-label={`Remove ${descriptor.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-red-300 disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column: Session creation & share panel */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Sharing Session</CardTitle>
              <CardDescription>
                Register an ephemeral room on the signaling server and share the code or QR with your receiver.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {!session && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="flex items-center gap-2 text-sm font-medium text-white">
                      <Lock className="h-4 w-4 text-blue-400" />
                      Require Room Password
                    </span>
                    <input
                      type="checkbox"
                      checked={usePassword}
                      onChange={(e) => {
                        setUsePassword(e.target.checked);
                        if (!e.target.checked) setRoomPassword("");
                      }}
                      className="h-4 w-4 rounded border-slate-700 bg-slate-800 accent-blue-500"
                    />
                  </label>

                  {usePassword && (
                    <Input
                      type="password"
                      value={roomPassword}
                      onChange={(e) => setRoomPassword(e.target.value)}
                      placeholder="Enter optional session password (min 4 chars)"
                      aria-label="Room password"
                    />
                  )}
                </div>
              )}

              {signalingError && !session && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200 leading-relaxed">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                  <div>
                    <p className="font-semibold">Signaling Connection Failed</p>
                    <p className="mt-0.5 text-red-200/80">{signalingError}</p>
                    <p className="mt-1 text-red-200/70">
                      Make sure the signaling service is running locally with{" "}
                      <code className="text-red-100">pnpm dev:signaling</code>.
                    </p>
                  </div>
                </div>
              )}

              {!session ? (
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={files.length === 0 || busy}
                  onClick={handleCreateSession}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Radio className="h-4 w-4" />
                  )}
                  {busy ? "Connecting to Signaling..." : "Create Sharing Session"}
                </Button>
              ) : (
                <div className="space-y-4">
                  {/* Connection Code */}
                  <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-4 text-center">
                    <p className="text-xs uppercase tracking-wider text-blue-300 font-medium">
                      Connection Code
                    </p>
                    <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold tracking-[0.18em] text-white">
                      {formatShareCode(session.shareCode)}
                    </p>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleCopy(formatShareCode(session.shareCode), "code")
                        }
                      >
                        {copiedField === "code" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy Code
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCopy(session.shareUrl, "link")}
                      >
                        {copiedField === "link" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                        Copy Link
                      </Button>
                    </div>
                  </div>

                  {/* Peer Status */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                        Receiver Peer
                      </span>
                      {peerDevice ? (
                        <Badge variant="success">
                          <UserCheck className="h-3.5 w-3.5" />
                          Connected
                        </Badge>
                      ) : (
                        <Badge variant="default">Waiting</Badge>
                      )}
                    </div>
                    <p className="text-sm font-medium text-white">
                      {peerDevice
                        ? peerDevice.label
                        : "Waiting for receiver to enter code or scan QR..."}
                    </p>
                    {peerDevice && (
                      <p className="text-xs text-slate-400">
                        {transfers.some((t) => t.status === "completed") &&
                        transfers.every((t) => t.status === "completed")
                          ? "All files transferred and SHA-256 verified."
                          : dataChannelOpen
                          ? peerHandshakeConfirmed
                            ? `Streaming over WebRTC DataChannel (${
                                iceStats?.path === "relay"
                                  ? "TURN Relay"
                                  : iceStats?.path === "direct"
                                  ? "Direct P2P"
                                  : "Connected"
                              })...`
                            : "WebRTC DataChannel open — starting file stream..."
                          : transferDecision === "accepted"
                          ? "Receiver accepted — negotiating WebRTC DataChannel..."
                          : transferDecision === "rejected"
                          ? "Receiver declined the transfer."
                          : "Waiting for receiver to review and accept files..."}
                      </p>
                    )}
                  </div>

                  {/* QR Code */}
                  {activeQrUrl && (
                    <div className="flex flex-col items-center rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-3">
                        <QrCode className="h-3.5 w-3.5 text-blue-400" />
                        Scan from mobile or another device
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeQrUrl}
                        alt="SwiftDrop session QR code"
                        width={180}
                        height={180}
                        className="rounded-xl border border-slate-700 bg-white p-1.5"
                      />
                      <p className="mt-2.5 max-w-full truncate font-mono text-[11px] text-slate-500">
                        Room ID: {session.roomId}
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        leaveCurrentRoom();
                        toast.info("Session closed");
                      }}
                    >
                      Close Session
                    </Button>
                    <Button asChild size="sm" className="flex-1">
                      <Link href="/transfer">
                        Transfer View
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
