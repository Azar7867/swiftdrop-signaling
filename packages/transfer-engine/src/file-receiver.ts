import { sanitizeRelativePath } from "@swiftdrop/shared";
import { decodeChunkFrame, type TransferControlMessage } from "./chunk-manager";
import { IncrementalSha256 } from "./integrity";
import type { DataChannelController } from "./data-channel";

export interface ReceiverFileWriter {
  write(chunk: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

export interface ReceiverStorageAdapter {
  openFileWriter(params: {
    fileIndex: number;
    name: string;
    relativePath: string;
    size: number;
    mimeType: string;
  }): Promise<ReceiverFileWriter>;
}

export interface FileReceiverEvents {
  onFileStart?: (meta: {
    fileIndex: number;
    fileId: string;
    name: string;
    relativePath: string;
    size: number;
    mimeType: string;
  }) => void;
  onProgress?: (
    fileIndex: number,
    bytesReceived: number,
    totalBytes: number
  ) => void;
  onFileComplete?: (result: {
    fileIndex: number;
    name: string;
    size: number;
    sha256: string;
    verified: boolean;
  }) => void;
  onBatchComplete?: () => void;
  onPaused?: (fileIndex: number) => void;
  onResumed?: (fileIndex: number) => void;
  onCancelled?: (reason: string) => void;
  onError?: (error: Error) => void;
}

interface ActiveIncomingFile {
  fileIndex: number;
  fileId: string;
  name: string;
  relativePath: string;
  size: number;
  mimeType: string;
  totalChunks: number;
  expectedNextChunk: number;
  bytesReceived: number;
  hasher: IncrementalSha256;
  writer: ReceiverFileWriter;
}

/**
 * Fallback in-memory Blob writer for browsers lacking the File System Access API.
 * Only used when direct-to-disk streaming is unavailable.
 */
export class BlobDownloadStorageAdapter implements ReceiverStorageAdapter {
  constructor(
    private readonly onBlobReady: (blob: Blob, fileName: string) => void
  ) {}

  async openFileWriter(params: {
    name: string;
    mimeType: string;
  }): Promise<ReceiverFileWriter> {
    const chunks: BlobPart[] = [];
    return {
      write: async (chunk) => {
        chunks.push(new Uint8Array(chunk));
      },
      close: async () => {
        const blob = new Blob(chunks, {
          type: params.mimeType || "application/octet-stream",
        });
        chunks.length = 0;
        this.onBlobReady(blob, params.name);
      },
      abort: async () => {
        chunks.length = 0;
      },
    };
  }
}

const ACK_INTERVAL_CHUNKS = 16;

export class FileReceiver {
  private activeFile: ActiveIncomingFile | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private cancelled = false;
  private offControl: (() => void) | null = null;
  private offBinary: (() => void) | null = null;
  private offClose: (() => void) | null = null;

  constructor(
    private readonly dc: DataChannelController,
    private readonly storage: ReceiverStorageAdapter,
    private readonly events: FileReceiverEvents = {}
  ) {}

  start(): void {
    if (this.offControl) return;
    this.offControl = this.dc.onControl((msg) => {
      this.enqueue(() => this.handleControl(msg));
    });
    this.offBinary = this.dc.onBinary((buf) => {
      this.enqueue(() => this.handleBinary(buf));
    });
    this.offClose = this.dc.onDidClose(() => {
      if (this.activeFile && !this.cancelled) {
        const err = new Error("Connection closed before file transfer finished.");
        void this.abortActiveFile();
        this.events.onError?.(err);
      }
    });
  }

  pause(): void {
    const idx = this.activeFile?.fileIndex ?? 0;
    this.dc.sendControl({ type: "transfer:pause", fileIndex: idx });
    this.events.onPaused?.(idx);
  }

  resume(): void {
    const idx = this.activeFile?.fileIndex ?? 0;
    const fromChunk = this.activeFile?.expectedNextChunk ?? 0;
    this.dc.sendControl({
      type: "transfer:resume",
      fileIndex: idx,
      fromChunk,
    });
    this.events.onResumed?.(idx);
  }

  cancel(reason = "Cancelled by receiver"): void {
    if (this.cancelled) return;
    this.cancelled = true;
    this.dc.sendControl({ type: "transfer:cancel", reason });
    void this.abortActiveFile();
    this.events.onCancelled?.(reason);
    this.dispose();
  }

  dispose(): void {
    this.offControl?.();
    this.offBinary?.();
    this.offClose?.();
    this.offControl = null;
    this.offBinary = null;
    this.offClose = null;
  }

  private enqueue(task: () => Promise<void>): void {
    this.writeQueue = this.writeQueue.then(task).catch(async (err) => {
      const error = err instanceof Error ? err : new Error(String(err));
      await this.abortActiveFile();
      this.dc.sendControl({ type: "transfer:cancel", reason: error.message });
      this.events.onError?.(error);
    });
  }

  private async handleControl(msg: TransferControlMessage): Promise<void> {
    if (this.cancelled) return;

    if (msg.type === "file:start") {
      if (this.activeFile) {
        await this.abortActiveFile();
      }
      const safePath = sanitizeRelativePath(msg.relativePath, msg.name);
      const writer = await this.storage.openFileWriter({
        fileIndex: msg.fileIndex,
        name: msg.name,
        relativePath: safePath,
        size: msg.size,
        mimeType: msg.mimeType,
      });

      this.activeFile = {
        fileIndex: msg.fileIndex,
        fileId: msg.fileId,
        name: msg.name,
        relativePath: safePath,
        size: msg.size,
        mimeType: msg.mimeType,
        totalChunks: msg.totalChunks,
        expectedNextChunk: 0,
        bytesReceived: 0,
        hasher: new IncrementalSha256(),
        writer,
      };

      this.events.onFileStart?.({
        fileIndex: msg.fileIndex,
        fileId: msg.fileId,
        name: msg.name,
        relativePath: safePath,
        size: msg.size,
        mimeType: msg.mimeType,
      });
    } else if (msg.type === "file:complete") {
      const current = this.activeFile;
      if (!current || current.fileIndex !== msg.fileIndex) return;

      const actualSha256 = current.hasher.digestHex();
      const sizeMatches = current.bytesReceived === current.size;
      const hashMatches = actualSha256 === msg.sha256;
      const verified = sizeMatches && hashMatches;

      if (!verified) {
        await current.writer.abort();
        this.activeFile = null;
        const reason = !sizeMatches
          ? `File size mismatch (${current.bytesReceived} vs ${current.size} bytes)`
          : "SHA-256 integrity mismatch";
        this.dc.sendControl({
          type: "file:verified",
          fileIndex: msg.fileIndex,
          ok: false,
          actualSha256,
          error: reason,
        });
        throw new Error(reason);
      }

      await current.writer.close();
      this.activeFile = null;

      this.dc.sendControl({
        type: "file:verified",
        fileIndex: msg.fileIndex,
        ok: true,
        actualSha256,
      });

      this.events.onFileComplete?.({
        fileIndex: msg.fileIndex,
        name: current.name,
        size: current.size,
        sha256: actualSha256,
        verified: true,
      });
    } else if (msg.type === "transfer:pause") {
      this.events.onPaused?.(msg.fileIndex);
    } else if (msg.type === "transfer:resume") {
      this.events.onResumed?.(msg.fileIndex);
    } else if (msg.type === "transfer:cancel") {
      this.cancelled = true;
      await this.abortActiveFile();
      this.events.onCancelled?.(msg.reason || "Cancelled by sender");
      this.dispose();
    } else if (msg.type === "batch:complete") {
      this.events.onBatchComplete?.();
    }
  }

  private async handleBinary(buffer: ArrayBuffer): Promise<void> {
    if (this.cancelled) return;
    const current = this.activeFile;
    if (!current) {
      throw new Error("Received file chunk before file metadata arrived.");
    }

    const frame = decodeChunkFrame(buffer);
    if (frame.fileIndex !== current.fileIndex) {
      throw new Error(
        `Unexpected fileIndex ${frame.fileIndex} (expected ${current.fileIndex}).`
      );
    }
    if (frame.chunkIndex !== current.expectedNextChunk) {
      throw new Error(
        `Out-of-order chunk ${frame.chunkIndex} (expected ${current.expectedNextChunk}).`
      );
    }

    await current.writer.write(frame.payload);
    current.hasher.update(frame.payload);
    current.bytesReceived += frame.payload.byteLength;
    current.expectedNextChunk += 1;

    if (
      current.expectedNextChunk % ACK_INTERVAL_CHUNKS === 0 ||
      current.expectedNextChunk === current.totalChunks
    ) {
      this.dc.sendControl({
        type: "file:ack",
        fileIndex: current.fileIndex,
        lastReceivedChunk: current.expectedNextChunk - 1,
        bytesReceived: current.bytesReceived,
      });
    }

    this.events.onProgress?.(
      current.fileIndex,
      current.bytesReceived,
      current.size
    );
  }

  private async abortActiveFile(): Promise<void> {
    if (!this.activeFile) return;
    const writer = this.activeFile.writer;
    this.activeFile = null;
    try {
      await writer.abort();
    } catch {
      // Ignore abort errors during teardown
    }
  }
}
