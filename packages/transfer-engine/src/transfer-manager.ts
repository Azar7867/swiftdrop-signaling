import type {
  ConnectionPath,
  SelectedFileDescriptor,
  TransferHistoryEntry,
  TransferProgressSnapshot,
  TransferStatus,
} from "@swiftdrop/shared";
import type { DataChannelController } from "./data-channel";
import { FileSender, type SendableFileItem } from "./file-sender";
import {
  FileReceiver,
  type ReceiverStorageAdapter,
} from "./file-receiver";

export interface TransferManagerCallbacks {
  onSnapshot?: (snapshot: TransferProgressSnapshot) => void;
  onHistoryEntry?: (entry: TransferHistoryEntry) => void;
  onBatchComplete?: () => void;
  onError?: (error: Error) => void;
}

class ThroughputMeter {
  private lastSampleTime = Date.now();
  private lastSampleBytes = 0;
  private smoothedSpeed = 0;

  update(totalBytesTransferred: number, totalBytes: number): {
    speedBytesPerSec: number;
    etaSeconds: number | null;
  } {
    const now = Date.now();
    const dtSec = (now - this.lastSampleTime) / 1000;

    if (dtSec >= 0.25) {
      const deltaBytes = Math.max(0, totalBytesTransferred - this.lastSampleBytes);
      const instant = deltaBytes / dtSec;
      this.smoothedSpeed =
        this.smoothedSpeed === 0
          ? instant
          : this.smoothedSpeed * 0.65 + instant * 0.35;
      this.lastSampleTime = now;
      this.lastSampleBytes = totalBytesTransferred;
    }

    const remaining = Math.max(0, totalBytes - totalBytesTransferred);
    const etaSeconds =
      this.smoothedSpeed > 1024 ? remaining / this.smoothedSpeed : null;

    return {
      speedBytesPerSec: this.smoothedSpeed,
      etaSeconds,
    };
  }
}

export class TransferSessionController {
  private sender: FileSender | null = null;
  private receiver: FileReceiver | null = null;
  private cancelled = false;

  constructor(
    private readonly roomId: string,
    private readonly connectionPath: ConnectionPath,
    private readonly callbacks: TransferManagerCallbacks
  ) {}

  async startSending(
    dc: DataChannelController,
    items: SendableFileItem[],
    chunkSizeBytes: number
  ): Promise<void> {
    const sender = new FileSender(dc, chunkSizeBytes);
    this.sender = sender;

    const totalBatchBytes = items.reduce(
      (sum, item) => sum + item.descriptor.size,
      0
    );
    const completedBytesBeforeFile = new Map<number, number>();
    let acc = 0;
    items.forEach((item, idx) => {
      completedBytesBeforeFile.set(idx, acc);
      acc += item.descriptor.size;
    });

    const batchStart = Date.now();
    const meter = new ThroughputMeter();
    let currentFileStart = Date.now();

    const emitSnapshot = (
      fileIndex: number,
      bytesSent: number,
      fileTotal: number,
      status: TransferStatus,
      verified?: boolean
    ) => {
      const desc = items[fileIndex]?.descriptor;
      if (!desc) return;
      const prior = completedBytesBeforeFile.get(fileIndex) ?? 0;
      const batchTransferred = prior + bytesSent;
      const { speedBytesPerSec, etaSeconds } = meter.update(
        batchTransferred,
        totalBatchBytes
      );
      const pct =
        fileTotal === 0 ? 100 : Math.min(100, (bytesSent / fileTotal) * 100);

      this.callbacks.onSnapshot?.({
        fileId: desc.id,
        fileName: desc.name,
        totalBytes: fileTotal,
        transferredBytes: bytesSent,
        remainingBytes: Math.max(0, fileTotal - bytesSent),
        percentage: pct,
        speedBytesPerSec,
        etaSeconds,
        status,
        connectionPath: this.connectionPath,
        integrityVerified: verified,
      });
    };

    try {
      await sender.sendAll(items, {
        onFileStart: (idx, item) => {
          currentFileStart = Date.now();
          emitSnapshot(idx, 0, item.descriptor.size, "transferring");
        },
        onProgress: (idx, bytesSent, totalBytes) => {
          emitSnapshot(
            idx,
            bytesSent,
            totalBytes,
            sender.isPaused ? "paused" : "transferring"
          );
        },
        onFileVerified: (idx, ok, _sha256) => {
          const desc = items[idx]?.descriptor;
          if (!desc) return;
          emitSnapshot(
            idx,
            desc.size,
            desc.size,
            ok ? "completed" : "failed",
            ok
          );
          this.callbacks.onHistoryEntry?.({
            id: `${this.roomId}-${desc.id}-${Date.now()}`,
            roomId: this.roomId,
            direction: "sender",
            fileName: desc.name,
            fileSize: desc.size,
            mimeType: desc.type,
            durationMs: Math.max(1, Date.now() - currentFileStart),
            status: ok ? "completed" : "failed",
            connectionPath: this.connectionPath,
            timestamp: Date.now(),
          });
        },
      });

      if (!this.cancelled) {
        this.callbacks.onBatchComplete?.();
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      const first = items[0]?.descriptor;
      if (first) {
        this.callbacks.onHistoryEntry?.({
          id: `${this.roomId}-${Date.now()}`,
          roomId: this.roomId,
          direction: "sender",
          fileName:
            items.length === 1
              ? first.name
              : `${first.name} (+${items.length - 1} more)`,
          fileSize: totalBatchBytes,
          mimeType: first.type,
          durationMs: Math.max(1, Date.now() - batchStart),
          status: sender.isCancelled ? "cancelled" : "failed",
          connectionPath: this.connectionPath,
          timestamp: Date.now(),
        });
      }
      this.callbacks.onError?.(error);
    }
  }

  startReceiving(
    dc: DataChannelController,
    offeredFiles: SelectedFileDescriptor[],
    storage: ReceiverStorageAdapter
  ): void {
    const totalBatchBytes = offeredFiles.reduce((s, f) => s + f.size, 0);
    const completedBytesBeforeFile = new Map<number, number>();
    let acc = 0;
    offeredFiles.forEach((f, idx) => {
      completedBytesBeforeFile.set(idx, acc);
      acc += f.size;
    });

    const meter = new ThroughputMeter();
    let lastReceiverBytes = 0;
    let currentMeta: {
      fileIndex: number;
      fileId: string;
      name: string;
      size: number;
      mimeType: string;
      startedAt: number;
    } | null = null;

    const receiver = new FileReceiver(dc, storage, {
      onFileStart: (meta) => {
        lastReceiverBytes = 0;
        currentMeta = {
          fileIndex: meta.fileIndex,
          fileId: meta.fileId,
          name: meta.name,
          size: meta.size,
          mimeType: meta.mimeType,
          startedAt: Date.now(),
        };
        this.callbacks.onSnapshot?.({
          fileId: meta.fileId,
          fileName: meta.name,
          totalBytes: meta.size,
          transferredBytes: 0,
          remainingBytes: meta.size,
          percentage: 0,
          speedBytesPerSec: 0,
          etaSeconds: null,
          status: "transferring",
          connectionPath: this.connectionPath,
        });
      },
      onProgress: (fileIndex, bytesReceived, totalBytes) => {
        if (!currentMeta) return;
        lastReceiverBytes = bytesReceived;
        const prior = completedBytesBeforeFile.get(fileIndex) ?? 0;
        const batchTransferred = prior + bytesReceived;
        const { speedBytesPerSec, etaSeconds } = meter.update(
          batchTransferred,
          totalBatchBytes
        );
        const pct =
          totalBytes === 0
            ? 100
            : Math.min(100, (bytesReceived / totalBytes) * 100);

        this.callbacks.onSnapshot?.({
          fileId: currentMeta.fileId,
          fileName: currentMeta.name,
          totalBytes,
          transferredBytes: bytesReceived,
          remainingBytes: Math.max(0, totalBytes - bytesReceived),
          percentage: pct,
          speedBytesPerSec,
          etaSeconds,
          status: "transferring",
          connectionPath: this.connectionPath,
        });
      },
      onFileComplete: (res) => {
        const meta = currentMeta;
        if (meta) {
          this.callbacks.onSnapshot?.({
            fileId: meta.fileId,
            fileName: res.name,
            totalBytes: res.size,
            transferredBytes: res.size,
            remainingBytes: 0,
            percentage: 100,
            speedBytesPerSec: 0,
            etaSeconds: 0,
            status: "completed",
            connectionPath: this.connectionPath,
            integrityVerified: res.verified,
          });
          this.callbacks.onHistoryEntry?.({
            id: `${this.roomId}-${meta.fileId}-${Date.now()}`,
            roomId: this.roomId,
            direction: "receiver",
            fileName: res.name,
            fileSize: res.size,
            mimeType: meta.mimeType,
            durationMs: Math.max(1, Date.now() - meta.startedAt),
            status: "completed",
            connectionPath: this.connectionPath,
            timestamp: Date.now(),
          });
        }
      },
      onBatchComplete: () => {
        this.callbacks.onBatchComplete?.();
      },
      onPaused: () => {
        if (!currentMeta) return;
        const pct =
          currentMeta.size === 0
            ? 100
            : Math.min(100, (lastReceiverBytes / currentMeta.size) * 100);
        this.callbacks.onSnapshot?.({
          fileId: currentMeta.fileId,
          fileName: currentMeta.name,
          totalBytes: currentMeta.size,
          transferredBytes: lastReceiverBytes,
          remainingBytes: Math.max(0, currentMeta.size - lastReceiverBytes),
          percentage: pct,
          speedBytesPerSec: 0,
          etaSeconds: null,
          status: "paused",
          connectionPath: this.connectionPath,
        });
      },
      onCancelled: (reason) => {
        if (currentMeta) {
          this.callbacks.onHistoryEntry?.({
            id: `${this.roomId}-${currentMeta.fileId}-${Date.now()}`,
            roomId: this.roomId,
            direction: "receiver",
            fileName: currentMeta.name,
            fileSize: currentMeta.size,
            mimeType: currentMeta.mimeType,
            durationMs: Math.max(1, Date.now() - currentMeta.startedAt),
            status: "cancelled",
            connectionPath: this.connectionPath,
            timestamp: Date.now(),
          });
        }
        this.callbacks.onError?.(new Error(reason));
      },
      onError: (err) => {
        this.callbacks.onError?.(err);
      },
    });

    this.receiver = receiver;
    receiver.start();
  }

  pause(): void {
    this.sender?.pause();
    this.receiver?.pause();
  }

  resume(): void {
    this.sender?.resume();
    this.receiver?.resume();
  }

  cancel(reason = "Cancelled by user"): void {
    this.cancelled = true;
    this.sender?.cancel(reason);
    this.receiver?.cancel(reason);
  }
}
