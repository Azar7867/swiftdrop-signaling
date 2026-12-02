import {
  DEFAULT_CHUNK_SIZE_BYTES,
  MAX_BUFFERED_AMOUNT_BYTES,
  type SelectedFileDescriptor,
} from "@swiftdrop/shared";
import { encodeChunkFrame } from "./chunk-manager";
import { IncrementalSha256 } from "./integrity";
import type { DataChannelController } from "./data-channel";

export interface SendableFileItem {
  descriptor: SelectedFileDescriptor;
  file: Blob;
}

export interface FileSenderEvents {
  onFileStart?: (fileIndex: number, item: SendableFileItem) => void;
  onProgress?: (
    fileIndex: number,
    bytesSent: number,
    totalBytes: number
  ) => void;
  onFileVerified?: (
    fileIndex: number,
    ok: boolean,
    sha256: string,
    error?: string
  ) => void;
}

export class FileSender {
  private paused = false;
  private cancelled = false;
  private resumeWaiters: Array<() => void> = [];
  private verifiedResolvers = new Map<
    number,
    { resolve: (res: { ok: boolean; sha256: string; error?: string }) => void; reject: (err: Error) => void }
  >();
  private ackedChunks = new Map<number, number>();

  constructor(
    private readonly dc: DataChannelController,
    private readonly chunkSizeBytes = DEFAULT_CHUNK_SIZE_BYTES,
    private readonly maxBufferedBytes = MAX_BUFFERED_AMOUNT_BYTES
  ) {}

  get isPaused(): boolean {
    return this.paused;
  }

  get isCancelled(): boolean {
    return this.cancelled;
  }

  getLastAckedChunk(fileIndex: number): number {
    return this.ackedChunks.get(fileIndex) ?? -1;
  }

  pause(currentFileIndex = 0, notifyPeer = true): void {
    if (this.paused || this.cancelled) return;
    this.paused = true;
    if (notifyPeer) {
      this.dc.sendControl({ type: "transfer:pause", fileIndex: currentFileIndex });
    }
  }

  resume(currentFileIndex = 0, fromChunk = 0, notifyPeer = true): void {
    if (!this.paused || this.cancelled) return;
    this.paused = false;
    if (notifyPeer) {
      this.dc.sendControl({
        type: "transfer:resume",
        fileIndex: currentFileIndex,
        fromChunk,
      });
    }
    const waiters = this.resumeWaiters;
    this.resumeWaiters = [];
    for (const wake of waiters) wake();
  }

  cancel(reason = "Cancelled by user", notifyPeer = true): void {
    if (this.cancelled) return;
    this.cancelled = true;
    this.paused = false;
    if (notifyPeer) {
      this.dc.sendControl({ type: "transfer:cancel", reason });
    }
    const waiters = this.resumeWaiters;
    this.resumeWaiters = [];
    for (const wake of waiters) wake();
    for (const pending of this.verifiedResolvers.values()) {
      pending.reject(new Error(reason));
    }
    this.verifiedResolvers.clear();
  }

  handleControlMessage(msg: import("./chunk-manager").TransferControlMessage): void {
    if (msg.type === "file:ack") {
      this.ackedChunks.set(msg.fileIndex, msg.lastReceivedChunk);
    } else if (msg.type === "file:verified") {
      const resolver = this.verifiedResolvers.get(msg.fileIndex);
      if (resolver) {
        this.verifiedResolvers.delete(msg.fileIndex);
        resolver.resolve({
          ok: msg.ok,
          sha256: msg.actualSha256,
          error: msg.error,
        });
      }
    } else if (msg.type === "transfer:pause") {
      this.pause(msg.fileIndex, false);
    } else if (msg.type === "transfer:resume") {
      this.resume(msg.fileIndex, msg.fromChunk, false);
    } else if (msg.type === "transfer:cancel") {
      this.cancel(msg.reason || "Cancelled by receiver", false);
    }
  }

  async sendAll(
    items: SendableFileItem[],
    events: FileSenderEvents = {}
  ): Promise<void> {
    const offControl = this.dc.onControl((msg) => this.handleControlMessage(msg));
    const offClose = this.dc.onDidClose(() => {
      if (!this.cancelled) {
        this.cancel("DataChannel closed unexpectedly", false);
      }
    });

    try {
      for (let fileIndex = 0; fileIndex < items.length; fileIndex++) {
        if (this.cancelled) {
          throw new Error("Transfer cancelled.");
        }
        const item = items[fileIndex]!;
        await this.sendSingleFile(fileIndex, item, events);
      }
      if (!this.cancelled) {
        this.dc.sendControl({ type: "batch:complete" });
      }
    } finally {
      offControl();
      offClose();
    }
  }

  private async sendSingleFile(
    fileIndex: number,
    item: SendableFileItem,
    events: FileSenderEvents
  ): Promise<void> {
    const { descriptor, file } = item;
    const totalBytes = file.size;
    const chunkSize = Math.max(16 * 1024, this.chunkSizeBytes);
    const totalChunks = totalBytes === 0 ? 0 : Math.ceil(totalBytes / chunkSize);

    events.onFileStart?.(fileIndex, item);

    this.dc.sendControl({
      type: "file:start",
      fileIndex,
      fileId: descriptor.id,
      name: descriptor.name,
      relativePath: descriptor.relativePath,
      size: totalBytes,
      mimeType: descriptor.type,
      chunkSize,
      totalChunks,
      resumeFromChunk: 0,
    });

    const hasher = new IncrementalSha256();
    let bytesSent = 0;

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      await this.waitIfPaused();
      if (this.cancelled) {
        throw new Error("Transfer cancelled.");
      }

      const start = chunkIndex * chunkSize;
      const end = Math.min(totalBytes, start + chunkSize);
      const sliceBuffer = await file.slice(start, end).arrayBuffer();
      hasher.update(sliceBuffer);

      const frame = encodeChunkFrame(fileIndex, chunkIndex, sliceBuffer);
      await this.dc.sendBinaryChunk(frame, this.maxBufferedBytes);

      bytesSent = end;
      events.onProgress?.(fileIndex, bytesSent, totalBytes);
    }

    if (totalBytes === 0) {
      events.onProgress?.(fileIndex, 0, 0);
    }

    const expectedSha256 = hasher.digestHex();
    const verifiedPromise = new Promise<{
      ok: boolean;
      sha256: string;
      error?: string;
    }>((resolve, reject) => {
      this.verifiedResolvers.set(fileIndex, { resolve, reject });
    });

    this.dc.sendControl({
      type: "file:complete",
      fileIndex,
      sha256: expectedSha256,
    });

    const verification = await verifiedPromise;
    events.onFileVerified?.(
      fileIndex,
      verification.ok,
      verification.sha256,
      verification.error
    );

    if (!verification.ok) {
      throw new Error(
        verification.error || `Integrity verification failed for ${descriptor.name}`
      );
    }
  }

  private async waitIfPaused(): Promise<void> {
    if (!this.paused) return;
    await new Promise<void>((resolve) => {
      this.resumeWaiters.push(resolve);
    });
  }
}
