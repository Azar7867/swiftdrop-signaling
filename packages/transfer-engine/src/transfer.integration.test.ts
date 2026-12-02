import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SelectedFileDescriptor } from "@swiftdrop/shared";
import { DataChannelController } from "./data-channel";
import { FileSender, type SendableFileItem } from "./file-sender";
import { FileReceiver, type ReceiverStorageAdapter } from "./file-receiver";

class PairedMockChannel extends EventTarget {
  binaryType: BinaryType = "arraybuffer";
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  readyState: RTCDataChannelState = "open";
  onopen: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;
  peer: PairedMockChannel | null = null;
  transformOutgoingBinary?: (data: ArrayBuffer) => ArrayBuffer;

  send(data: string | ArrayBuffer): void {
    const target = this.peer;
    if (!target || target.readyState !== "open") return;
    const outbound =
      data instanceof ArrayBuffer && this.transformOutgoingBinary
        ? this.transformOutgoingBinary(data)
        : data;
    queueMicrotask(() => {
      target.onmessage?.(new MessageEvent("message", { data: outbound }));
    });
  }

  close(): void {
    this.readyState = "closed";
    this.onclose?.(new Event("close"));
  }
}

function createPairedControllers(): {
  senderDc: DataChannelController;
  receiverDc: DataChannelController;
  rawSender: PairedMockChannel;
} {
  const rawSender = new PairedMockChannel();
  const rawReceiver = new PairedMockChannel();
  rawSender.peer = rawReceiver;
  rawReceiver.peer = rawSender;

  const senderDc = new DataChannelController(
    rawSender as unknown as RTCDataChannel,
    "sender"
  );
  const receiverDc = new DataChannelController(
    rawReceiver as unknown as RTCDataChannel,
    "receiver"
  );

  return { senderDc, receiverDc, rawSender };
}

describe("End-to-end chunked FileSender <-> FileReceiver", () => {
  it("transfers multiple files including 0-byte and multi-chunk binary files with SHA-256 verification", async () => {
    const { senderDc, receiverDc } = createPairedControllers();
    const binaryPayload = new Uint8Array(randomBytes(210_000));
    const emptyPayload = new Uint8Array(0);

    const items: SendableFileItem[] = [
      {
        descriptor: {
          id: "empty-1",
          name: "empty.txt",
          relativePath: "docs/empty.txt",
          size: 0,
          type: "text/plain",
          lastModified: 1,
        },
        file: new Blob([emptyPayload], { type: "text/plain" }),
      },
      {
        descriptor: {
          id: "bin-2",
          name: "bundle.bin",
          relativePath: "assets/bundle.bin",
          size: binaryPayload.byteLength,
          type: "application/octet-stream",
          lastModified: 2,
        },
        file: new Blob([binaryPayload]),
      },
    ];

    const receivedFiles = new Map<string, Uint8Array>();
    const storage: ReceiverStorageAdapter = {
      openFileWriter: async ({ relativePath }) => {
        const parts: Uint8Array[] = [];
        return {
          write: async (chunk) => {
            parts.push(new Uint8Array(chunk));
          },
          close: async () => {
            const total = parts.reduce((s, p) => s + p.byteLength, 0);
            const merged = new Uint8Array(total);
            let off = 0;
            for (const p of parts) {
              merged.set(p, off);
              off += p.byteLength;
            }
            receivedFiles.set(relativePath, merged);
          },
          abort: async () => {
            parts.length = 0;
          },
        };
      },
    };

    let batchDone = false;
    const receiver = new FileReceiver(receiverDc, storage, {
      onBatchComplete: () => {
        batchDone = true;
      },
    });
    receiver.start();

    const sender = new FileSender(senderDc, 32 * 1024);
    await sender.sendAll(items);

    await new Promise((r) => setTimeout(r, 20));
    expect(batchDone).toBe(true);
    expect(receivedFiles.get("docs/empty.txt")?.byteLength).toBe(0);
    expect(receivedFiles.get("assets/bundle.bin")).toEqual(binaryPayload);
  });

  it("supports pause and resume mid-transfer without corrupting file bytes", async () => {
    const { senderDc, receiverDc } = createPairedControllers();
    const payload = new Uint8Array(randomBytes(160_000));
    const descriptor: SelectedFileDescriptor = {
      id: "pause-1",
      name: "video.bin",
      relativePath: "video.bin",
      size: payload.byteLength,
      type: "application/octet-stream",
      lastModified: 1,
    };

    const received = new Map<string, Uint8Array>();
    const storage: ReceiverStorageAdapter = {
      openFileWriter: async ({ relativePath }) => {
        const parts: Uint8Array[] = [];
        return {
          write: async (chunk) => {
            parts.push(new Uint8Array(chunk));
          },
          close: async () => {
            const merged = new Uint8Array(
              parts.reduce((s, p) => s + p.byteLength, 0)
            );
            let off = 0;
            for (const p of parts) {
              merged.set(p, off);
              off += p.byteLength;
            }
            received.set(relativePath, merged);
          },
          abort: async () => {
            parts.length = 0;
          },
        };
      },
    };

    const receiver = new FileReceiver(receiverDc, storage);
    receiver.start();

    const sender = new FileSender(senderDc, 16 * 1024);
    let pausedOnce = false;

    const sendPromise = sender.sendAll([{ descriptor, file: new Blob([payload]) }], {
      onProgress: (_idx, bytesSent) => {
        if (!pausedOnce && bytesSent >= 48 * 1024) {
          pausedOnce = true;
          sender.pause(0);
          setTimeout(() => sender.resume(0), 25);
        }
      },
    });

    await sendPromise;
    expect(pausedOnce).toBe(true);
    expect(received.get("video.bin")).toEqual(payload);
  });

  it("aborts and fails verification if a chunk byte is corrupted in transit", async () => {
    const { senderDc, receiverDc, rawSender } = createPairedControllers();
    const payload = new Uint8Array(randomBytes(32_000));

    let corrupted = false;
    rawSender.transformOutgoingBinary = (buf) => {
      if (corrupted) return buf;
      corrupted = true;
      const copy = buf.slice(0);
      const bytes = new Uint8Array(copy);
      bytes[bytes.length - 1] = (bytes[bytes.length - 1]! ^ 0xff) & 0xff;
      return copy;
    };

    let aborted = false;
    let receiverErrorMessage = "";
    const storage: ReceiverStorageAdapter = {
      openFileWriter: async () => ({
        write: async () => {},
        close: async () => {},
        abort: async () => {
          aborted = true;
        },
      }),
    };

    const receiver = new FileReceiver(receiverDc, storage, {
      onError: (err) => {
        receiverErrorMessage = err.message;
      },
    });
    receiver.start();

    const sender = new FileSender(senderDc, 16 * 1024);
    await expect(
      sender.sendAll([
        {
          descriptor: {
            id: "corrupt-1",
            name: "corrupt.bin",
            relativePath: "corrupt.bin",
            size: payload.byteLength,
            type: "application/octet-stream",
            lastModified: 1,
          },
          file: new Blob([payload]),
        },
      ])
    ).rejects.toThrow(/integrity/i);

    expect(aborted).toBe(true);
    expect(receiverErrorMessage).toMatch(/SHA-256/i);
  });
});
