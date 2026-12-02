import { ShieldCheck, Radio, Wifi, AlertTriangle, Server } from "lucide-react";
import type { ConnectionPath, ConnectionStatus } from "@swiftdrop/shared";
import { Badge } from "@/components/ui/badge";

interface ConnectionBadgeProps {
  status: ConnectionStatus;
  path?: ConnectionPath;
}

const STATUS_CONFIG: Record<
  ConnectionStatus,
  { label: string; variant: "default" | "violet" | "success" | "warning" | "destructive" | "neutral" }
> = {
  idle: { label: "Idle", variant: "neutral" },
  "awaiting-signaling": { label: "Connecting to Signaling", variant: "warning" },
  "waiting-for-peer": { label: "Waiting for Peer", variant: "default" },
  connecting: { label: "Ready for WebRTC", variant: "violet" },
  connected: { label: "Peer Connected", variant: "success" },
  reconnecting: { label: "Reconnecting", variant: "warning" },
  disconnected: { label: "Disconnected", variant: "neutral" },
  failed: { label: "Connection Failed", variant: "destructive" },
};

export function ConnectionBadge({ status, path = "unknown" }: ConnectionBadgeProps) {
  const cfg = STATUS_CONFIG[status];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant={cfg.variant}>
        {status === "connected" ? (
          <ShieldCheck className="h-3.5 w-3.5" />
        ) : status === "failed" ? (
          <AlertTriangle className="h-3.5 w-3.5" />
        ) : (
          <Radio className="h-3.5 w-3.5" />
        )}
        {cfg.label}
      </Badge>

      {path === "direct" && (
        <Badge variant="success">
          <Wifi className="h-3.5 w-3.5" />
          Direct P2P (Encrypted)
        </Badge>
      )}
      {path === "relay" && (
        <Badge variant="warning">
          <Server className="h-3.5 w-3.5" />
          TURN Relay (Server Bandwidth)
        </Badge>
      )}
    </div>
  );
}
