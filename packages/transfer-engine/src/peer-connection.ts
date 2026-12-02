import type { ConnectionPath } from "@swiftdrop/shared";

export interface PeerStatsSummary {
  path: ConnectionPath;
  localCandidateType?: string;
  remoteCandidateType?: string;
  roundTripTimeMs?: number;
}

export interface PeerConnectionCallbacks {
  onIceCandidate: (candidate: RTCIceCandidateInit) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onIceConnectionStateChange?: (state: RTCIceConnectionState) => void;
  onDataChannel?: (channel: RTCDataChannel) => void;
  onStatsUpdated?: (stats: PeerStatsSummary) => void;
}

/**
 * Inspects RTCPeerConnection.getStats() to determine whether traffic flows
 * directly peer-to-peer (host / srflx / prflx) or through a TURN relay.
 */
export async function inspectConnectionStats(
  pc: Pick<RTCPeerConnection, "getStats">
): Promise<PeerStatsSummary> {
  try {
    const report = await pc.getStats();
    let selectedPairId: string | undefined;
    const pairs: Array<Record<string, unknown>> = [];
    const localCandidates = new Map<string, Record<string, unknown>>();
    const remoteCandidates = new Map<string, Record<string, unknown>>();

    report.forEach((stat: Record<string, unknown>) => {
      if (stat.type === "transport" && typeof stat.selectedCandidatePairId === "string") {
        selectedPairId = stat.selectedCandidatePairId;
      } else if (stat.type === "candidate-pair") {
        pairs.push(stat);
      } else if (stat.type === "local-candidate" && typeof stat.id === "string") {
        localCandidates.set(stat.id, stat);
      } else if (stat.type === "remote-candidate" && typeof stat.id === "string") {
        remoteCandidates.set(stat.id, stat);
      }
    });

    const activePair =
      pairs.find((p) => p.id === selectedPairId) ??
      pairs.find((p) => p.nominated === true && p.state === "succeeded") ??
      pairs.find((p) => p.state === "succeeded");

    if (!activePair) {
      return { path: "unknown" };
    }

    const local =
      typeof activePair.localCandidateId === "string"
        ? localCandidates.get(activePair.localCandidateId)
        : undefined;
    const remote =
      typeof activePair.remoteCandidateId === "string"
        ? remoteCandidates.get(activePair.remoteCandidateId)
        : undefined;

    const localType =
      typeof local?.candidateType === "string" ? local.candidateType : undefined;
    const remoteType =
      typeof remote?.candidateType === "string" ? remote.candidateType : undefined;

    const path: ConnectionPath =
      localType === "relay" || remoteType === "relay"
        ? "relay"
        : localType || remoteType
        ? "direct"
        : "unknown";

    const rttSeconds =
      typeof activePair.currentRoundTripTime === "number"
        ? activePair.currentRoundTripTime
        : undefined;

    return {
      path,
      localCandidateType: localType,
      remoteCandidateType: remoteType,
      roundTripTimeMs:
        rttSeconds !== undefined ? Math.round(rttSeconds * 1000) : undefined,
    };
  } catch {
    return { path: "unknown" };
  }
}

export class PeerConnectionManager {
  readonly pc: RTCPeerConnection;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private closed = false;

  constructor(
    config: {
      iceServers: RTCIceServer[];
      iceTransportPolicy: RTCIceTransportPolicy;
    },
    private readonly callbacks: PeerConnectionCallbacks
  ) {
    this.pc = new RTCPeerConnection({
      iceServers: config.iceServers,
      iceTransportPolicy: config.iceTransportPolicy,
    });

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.callbacks.onIceCandidate(event.candidate.toJSON());
      }
    };

    this.pc.onconnectionstatechange = () => {
      this.callbacks.onConnectionStateChange?.(this.pc.connectionState);
      if (this.pc.connectionState === "connected") {
        void this.refreshStats();
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      this.callbacks.onIceConnectionStateChange?.(this.pc.iceConnectionState);
      if (
        this.pc.iceConnectionState === "connected" ||
        this.pc.iceConnectionState === "completed"
      ) {
        void this.refreshStats();
      }
    };

    this.pc.ondatachannel = (event) => {
      this.callbacks.onDataChannel?.(event.channel);
    };
  }

  createDataChannel(label = "swiftdrop-data"): RTCDataChannel {
    return this.pc.createDataChannel(label, {
      ordered: true,
    });
  }

  async createOffer(options?: RTCOfferOptions): Promise<{ type: "offer"; sdp: string }> {
    const offer = await this.pc.createOffer(options);
    await this.pc.setLocalDescription(offer);
    const localSdp = this.pc.localDescription?.sdp ?? offer.sdp;
    if (!localSdp) {
      throw new Error("Failed to generate local SDP offer.");
    }
    return { type: "offer", sdp: localSdp };
  }

  async acceptOfferAndCreateAnswer(offer: {
    type: "offer";
    sdp: string;
  }): Promise<{ type: "answer"; sdp: string }> {
    await this.pc.setRemoteDescription(offer);
    await this.flushPendingCandidates();
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    const localSdp = this.pc.localDescription?.sdp ?? answer.sdp;
    if (!localSdp) {
      throw new Error("Failed to generate local SDP answer.");
    }
    return { type: "answer", sdp: localSdp };
  }

  async acceptAnswer(answer: { type: "answer"; sdp: string }): Promise<void> {
    await this.pc.setRemoteDescription(answer);
    await this.flushPendingCandidates();
  }

  async addRemoteIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (this.closed) return;
    if (!this.pc.remoteDescription) {
      this.pendingRemoteCandidates.push(candidate);
      return;
    }
    await this.pc.addIceCandidate(candidate);
  }

  async refreshStats(): Promise<PeerStatsSummary> {
    const summary = await inspectConnectionStats(this.pc);
    this.callbacks.onStatsUpdated?.(summary);
    return summary;
  }

  restartIce(): void {
    if (!this.closed && typeof this.pc.restartIce === "function") {
      this.pc.restartIce();
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.pendingRemoteCandidates = [];
    this.pc.onicecandidate = null;
    this.pc.onconnectionstatechange = null;
    this.pc.oniceconnectionstatechange = null;
    this.pc.ondatachannel = null;
    this.pc.close();
  }

  private async flushPendingCandidates(): Promise<void> {
    const queued = this.pendingRemoteCandidates;
    this.pendingRemoteCandidates = [];
    for (const candidate of queued) {
      await this.pc.addIceCandidate(candidate);
    }
  }
}
