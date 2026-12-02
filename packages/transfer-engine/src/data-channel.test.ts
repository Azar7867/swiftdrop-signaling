import { describe, expect, it } from "vitest";
import { DataChannelController } from "./data-channel";

class MockRTCDataChannel extends EventTarget {
  binaryType: BinaryType = "blob";
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  readyState: RTCDataChannelState = "open";
  sent: Array<string | ArrayBuffer> = [];
  onopen: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: Event) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent) => unknown) | null = null;

  send(data: string | ArrayBuffer): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = "closed";
  }

  triggerOpen(): void {
    this.onopen?.(new Event("open"));
  }

  triggerLow(): void {
    this.bufferedAmount = 0;
    this.dispatchEvent(new Event("bufferedamountlow"));
  }
}

describe("DataChannelController", () => {
  it("configures arraybuffer binaryType and sends dc:hello on open", () => {
    const mock = new MockRTCDataChannel();
    let opened = false;
    new DataChannelController(
      mock as unknown as RTCDataChannel,
      "sender",
      {
        onOpen: () => {
          opened = true;
        },
      }
    );

    expect(mock.binaryType).toBe("arraybuffer");
    mock.triggerOpen();
    expect(opened).toBe(true);
    expect(mock.sent).toHaveLength(1);
    const parsed = JSON.parse(mock.sent[0] as string) as { type: string; role: string };
    expect(parsed.type).toBe("dc:hello");
    expect(parsed.role).toBe("sender");
  });

  it("waits for bufferedamountlow backpressure before sending binary chunk", async () => {
    const mock = new MockRTCDataChannel();
    mock.bufferedAmount = 10_000_000;
    const controller = new DataChannelController(
      mock as unknown as RTCDataChannel,
      "sender"
    );

    const payload = new ArrayBuffer(64);
    let resolved = false;
    const sendPromise = controller.sendBinaryChunk(payload, 1_000_000).then(() => {
      resolved = true;
    });

    await Promise.resolve();
    expect(resolved).toBe(false);
    mock.triggerLow();
    await sendPromise;
    expect(resolved).toBe(true);
    expect(mock.sent).toContain(payload);
  });
});
