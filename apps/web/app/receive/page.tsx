"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Download,
  QrCode,
  ShieldAlert,
  CheckCircle2,
  Camera,
  HardDrive,
  Lock,
  ArrowRight,
  AlertTriangle,
  Loader2,
  XCircle,
  Check,
  AlertCircle,
} from "lucide-react";
import {
  formatShareCode,
  isValidRoomId,
  isValidShareCode,
  normalizeShareCode,
} from "@swiftdrop/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConnectionBadge } from "@/components/common/connection-badge";
import { FileTypeIcon } from "@/components/common/file-icon";
import { useSessionStore } from "@/stores/session-store";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useClientEnvironment } from "@/hooks/use-client-environment";
import { useSignalingSession } from "@/hooks/use-signaling-session";
import { formatBytes } from "@/lib/utils";

function ReceiveWorkspace() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") ?? "";
  const initialRoom = searchParams.get("room") ?? "";

  const {
    session,
    offeredFiles,
    peerDevice,
    transferDecision,
    signalingError,
    connectionStatus,
    connectionPath,
    dataChannelOpen,
    peerHandshakeConfirmed,
    iceStats,
    transfers,
  } = useSessionStore();
  const deviceName = usePreferencesStore((s) => s.settings.deviceName);
  const { capabilities, deviceInfo } = useClientEnvironment(deviceName);
  const {
    busy,
    joinRoomSession,
    acceptIncomingTransfer,
    rejectIncomingTransfer,
    leaveCurrentRoom,
  } = useSignalingSession();

  const [codeInput, setCodeInput] = React.useState(initialCode);
  const [roomInput, setRoomInput] = React.useState(initialRoom);
  const [passwordInput, setPasswordInput] = React.useState("");
  const deviceLabel = deviceInfo.label;
  const fsAccessSupported = capabilities.fileSystemAccess;
  const cameraSupported = capabilities.cameraQrScan;
  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

  React.useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const codeValid = isValidShareCode(codeInput);
  const roomValid = roomInput.trim() === "" || isValidRoomId(roomInput.trim());

  const totalOfferedBytes = React.useMemo(
    () => offeredFiles.reduce((acc, f) => acc + f.size, 0),
    [offeredFiles]
  );

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = normalizeShareCode(e.target.value).slice(0, 8);
    setCodeInput(clean.length > 4 ? formatShareCode(clean) : clean);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeValid) {
      toast.error("Please enter a valid 8-character connection code (e.g. ABCD-2345)");
      return;
    }
    if (!roomValid) {
      toast.error("Invalid room identifier format");
      return;
    }

    await joinRoomSession({
      shareCode: codeInput,
      roomId: roomInput,
      password: passwordInput,
      device: deviceInfo,
    });
  };

  const toggleCameraPreview = async () => {
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraActive(false);
      setCameraError(null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setCameraError(null);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : "Camera access denied or unavailable on this device."
      );
    }
  };

  const showFallbackMemoryWarning =
    !fsAccessSupported && totalOfferedBytes > 512 * 1024 * 1024;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Receive Files</h1>
            <Badge variant="violet">Receiver</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Enter a sharing code or open a shared link to inspect incoming files before accepting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{deviceLabel}</Badge>
          <ConnectionBadge status={connectionStatus} path={connectionPath} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Enter code & connect */}
        <div className="lg:col-span-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Connect to Sender</CardTitle>
              <CardDescription>
                Enter the 8-character connection code shown on the sender&apos;s screen.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleConnect} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="share-code"
                    className="text-xs font-medium uppercase tracking-wider text-slate-400"
                  >
                    Connection Code
                  </label>
                  <Input
                    id="share-code"
                    value={codeInput}
                    onChange={handleCodeChange}
                    placeholder="ABCD-2345"
                    className="h-12 font-mono text-lg tracking-[0.18em] uppercase"
                    autoComplete="off"
                    disabled={Boolean(session)}
                  />
                  {codeInput.length > 0 && !codeValid && (
                    <p className="text-xs text-amber-400">
                      Enter 8 characters (letters A–Z excluding I/O, digits 2–9).
                    </p>
                  )}
                </div>

                {roomInput && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="room-id"
                      className="text-xs font-medium uppercase tracking-wider text-slate-400"
                    >
                      Room ID (from URL)
                    </label>
                    <Input
                      id="room-id"
                      value={roomInput}
                      onChange={(e) => setRoomInput(e.target.value)}
                      className="font-mono text-xs"
                      disabled={Boolean(session)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="room-password"
                    className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Room Password (if required)
                  </label>
                  <Input
                    id="room-password"
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Leave blank if session is not password-protected"
                    disabled={Boolean(session)}
                  />
                </div>

                {signalingError && !session && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{signalingError}</span>
                  </div>
                )}

                {!session ? (
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={!codeValid || busy}
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    {busy ? "Connecting..." : "Connect to Sender"}
                    {!busy && <ArrowRight className="h-4 w-4" />}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full"
                    onClick={() => {
                      leaveCurrentRoom();
                      toast.info("Left transfer room");
                    }}
                  >
                    Disconnect from Room
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>

          {/* QR Code Scanner / Camera Check */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-blue-400" />
                Scan QR Code
              </CardTitle>
              <CardDescription>
                On mobile, you can also scan the sender&apos;s QR code directly with your device camera app to open the pre-filled link.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {cameraSupported ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={toggleCameraPreview}
                    className="w-full"
                  >
                    <Camera className="h-4 w-4" />
                    {cameraActive ? "Stop Camera Preview" : "Open Camera Preview"}
                  </Button>
                  {cameraActive && (
                    <div className="overflow-hidden rounded-xl border border-slate-700 bg-black">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="h-56 w-full object-cover"
                      />
                    </div>
                  )}
                  {cameraError && (
                    <p className="text-xs text-red-400">{cameraError}</p>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 text-xs text-slate-400">
                  Camera API is unavailable in this browser context (requires HTTPS or localhost with camera hardware).
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Incoming file review & browser storage capabilities */}
        <div className="lg:col-span-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-violet-400" />
                Browser Save Strategy
              </CardTitle>
              <CardDescription>
                Detected automatically for your current browser environment.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {fsAccessSupported ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs sm:text-sm text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">
                      File System Access API Supported
                    </p>
                    <p className="mt-1 text-emerald-200/80 leading-relaxed">
                      Incoming chunks can stream directly to disk via{" "}
                      <code className="text-emerald-100">showSaveFilePicker()</code> without holding
                      entire multi-gigabyte files in RAM.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-200">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">
                      Fallback Download Mode Active
                    </p>
                    <p className="mt-1 text-amber-200/80 leading-relaxed">
                      This browser does not expose <code className="text-amber-100">showSaveFilePicker()</code>.
                      SwiftDrop will use the safe fallback strategy and warn before accepting files
                      that exceed safe browser memory bounds.
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Incoming Transfer Preview</CardTitle>
                <CardDescription className="mt-1">
                  {peerDevice
                    ? `Offered by ${peerDevice.label} · ${offeredFiles.length} ${
                        offeredFiles.length === 1 ? "file" : "files"
                      } (${formatBytes(totalOfferedBytes)})`
                    : "Files from the sender appear here for explicit confirmation before transfer begins."}
                </CardDescription>
              </div>
              {peerDevice && <Badge variant="success">Sender Connected</Badge>}
            </CardHeader>
            <CardContent className="space-y-4">
              {offeredFiles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
                  <p className="text-sm font-medium text-slate-300">
                    No active sender connected
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                    Enter the sender&apos;s connection code on the left to view offered files and
                    confirm before downloading.
                  </p>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-slate-800/80 max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/40 px-4">
                    {offeredFiles.map((file) => (
                      <li
                        key={file.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <FileTypeIcon
                            mimeType={file.type}
                            fileName={file.name}
                            className="h-5 w-5 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {file.relativePath}
                            </p>
                            <p className="text-xs text-slate-400">
                              {formatBytes(file.size)}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {showFallbackMemoryWarning && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                      <span>
                        Payload exceeds 512 MB and this browser lacks File System Access API
                        disk streaming. Large transfers may fail if browser memory runs out.
                      </span>
                    </div>
                  )}

                  {transferDecision === "pending" ? (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <Button
                        type="button"
                        variant="success"
                        size="lg"
                        className="flex-1"
                        onClick={() => void acceptIncomingTransfer()}
                      >
                        <Check className="h-4 w-4" />
                        Accept Transfer
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="lg"
                        className="flex-1"
                        onClick={rejectIncomingTransfer}
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                      <div className="text-xs sm:text-sm text-emerald-200">
                        <p className="font-semibold text-white">
                          {transfers.length > 0 &&
                          transfers.every((t) => t.status === "completed")
                            ? "Transfer Complete & SHA-256 Verified"
                            : dataChannelOpen
                            ? peerHandshakeConfirmed
                              ? "Receiving File Stream..."
                              : "DataChannel Open — Receiving..."
                            : "Establishing WebRTC DataChannel..."}
                        </p>
                        <p className="mt-0.5 text-emerald-200/80">
                          {transfers.length > 0 &&
                          transfers.every((t) => t.status === "completed")
                            ? "All files saved locally and verified against sender SHA-256 digest."
                            : dataChannelOpen
                            ? `${
                                iceStats?.path === "relay"
                                  ? "Relayed via TURN server"
                                  : iceStats?.path === "direct"
                                  ? "Direct peer-to-peer link active"
                                  : "Peer link active"
                              }${
                                iceStats?.roundTripTimeMs !== undefined
                                  ? ` · ${iceStats.roundTripTimeMs} ms RTT`
                                  : ""
                              } — streaming chunks directly.`
                            : "Exchanging SDP offer/answer and ICE candidates with sender..."}
                        </p>
                      </div>
                      <Button asChild size="sm">
                        <Link href="/transfer">
                          Transfer View
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  )}
                </>
              )}

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 text-xs text-slate-400">
                <ShieldAlert className="h-4 w-4 shrink-0 text-blue-400 mt-0.5" />
                <span>
                  Security policy: SwiftDrop never auto-downloads or executes received files.
                  Only accept transfers from senders you recognize.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ReceivePage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-400">
          Loading receiver workspace...
        </div>
      }
    >
      <ReceiveWorkspace />
    </React.Suspense>
  );
}
