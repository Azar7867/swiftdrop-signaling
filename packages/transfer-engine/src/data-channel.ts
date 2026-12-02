import {
  BUFFERED_AMOUNT_LOW_THRESHOLD_BYTES,
  MAX_BUFFERED_AMOUNT_BYTES,
  type PeerRole,
} from "@swiftdrop/shared";
import type { TransferControlMessage } from "./chunk-manager";

export type DataChannelControlMessage = TransferControlMessage;

export interface DataChannelControllerCallbacks {
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
  onControlMessage?: (message: TransferControlMessage) => void;
  onBinaryMessage?: (data: ArrayBuffer) => void;
}

export class DataChannelController {
  private closed = false;
  private controlListeners = new Set<(msg: TransferControlMessage) => void>();
  private binaryListeners = new Set<(data: ArrayBuffer) => void>();
  private closeListeners = new Set<() => void>();

  constructor(
    readonly channel: RTCDataChannel,
    private readonly role: PeerRole,
    private readonly callbacks: DataChannelControllerCallbacks = {},
    private readonly lowThresholdBytes = BUFFERED_AMOUNT_LOW_THRESHOLD_BYTES
  ) {
    this.channel.binaryType = "arraybuffer";
    this.channel.bufferedAmountLowThreshold = this.lowThresholdBytes;

    this.channel.onopen = () => {
      this.sendControl({
        type: "dc:hello",
        role: this.role,
        timestamp: Date.now(),
      });
      this.callbacks.onOpen?.();
    };

    this.channel.onclose = () => {
      this.callbacks.onClose?.();
      for (const listener of this.closeListeners) listener();
    };

    this.channel.onerror = () => {
      this.callbacks.onError?.(new Error("WebRTC DataChannel error"));
    };

    this.channel.onmessage = (event) => {
      if (typeof event.data === "string") {
        try {
          const parsed = JSON.parse(event.data) as TransferControlMessage;
          if (parsed.type === "dc:hello") {
            this.sendControl({
              type: "dc:hello-ack",
              role: this.role,
              timestamp: Date.now(),
            });
          }
          this.callbacks.onControlMessage?.(parsed);
          for (const listener of this.controlListeners) listener(parsed);
        } catch {
          // Ignore malformed control JSON
        }
        return;
      }

      if (event.data instanceof ArrayBuffer) {
        this.callbacks.onBinaryMessage?.(event.data);
        for (const listener of this.binaryListeners) listener(event.data);
      } else if (event.data instanceof Blob) {
        void event.data.arrayBuffer().then((buf) => {
          this.callbacks.onBinaryMessage?.(buf);
          for (const listener of this.binaryListeners) listener(buf);
        });
      }
    };
  }

  get readyState(): RTCDataChannelState {
    return this.channel.readyState;
  }

  onControl(listener: (msg: TransferControlMessage) => void): () => void {
    this.controlListeners.add(listener);
    return () => this.controlListeners.delete(listener);
  }

  onBinary(listener: (data: ArrayBuffer) => void): () => void {
    this.binaryListeners.add(listener);
    return () => this.binaryListeners.delete(listener);
  }

  onDidClose(listener: () => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  sendControl(message: TransferControlMessage): void {
    if (this.closed || this.channel.readyState !== "open") return;
    this.channel.send(JSON.stringify(message));
  }

  async waitForBufferCapacity(
    maxBufferedBytes = MAX_BUFFERED_AMOUNT_BYTES
  ): Promise<void> {
    if (this.closed || this.channel.readyState !== "open") {
      throw new Error("DataChannel is not open.");
    }
    if (this.channel.bufferedAmount <= maxBufferedBytes) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        this.channel.removeEventListener("bufferedamountlow", onLow);
        this.channel.removeEventListener("close", onClose);
      };
      const onLow = () => {
        cleanup();
        resolve();
      };
      const onClose = () => {
        cleanup();
        reject(new Error("DataChannel closed while waiting for buffer capacity."));
      };

      this.channel.addEventListener("bufferedamountlow", onLow);
      this.channel.addEventListener("close", onClose);
    });
  }

  async sendBinaryChunk(
    chunk: ArrayBuffer,
    maxBufferedBytes = MAX_BUFFERED_AMOUNT_BYTES
  ): Promise<void> {
    await this.waitForBufferCapacity(maxBufferedBytes);
    if (this.closed || this.channel.readyState !== "open") {
      throw new Error("DataChannel closed before sending chunk.");
    }
    this.channel.send(chunk);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.controlListeners.clear();
    this.binaryListeners.clear();
    this.closeListeners.clear();
    this.channel.onopen = null;
    this.channel.onclose = null;
    this.channel.onerror = null;
    this.channel.onmessage = null;
    if (this.channel.readyState !== "closed") {
      this.channel.close();
    }
  }
}
