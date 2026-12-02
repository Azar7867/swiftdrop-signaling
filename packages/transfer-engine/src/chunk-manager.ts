import type { PeerRole } from "@swiftdrop/shared";

export const CHUNK_FRAME_MAGIC = 0x53444348; // "SDCH"
export const CHUNK_HEADER_BYTES = 16;

export interface DecodedChunkFrame {
  fileIndex: number;
  chunkIndex: number;
  payload: Uint8Array;
}

export function encodeChunkFrame(
  fileIndex: number,
  chunkIndex: number,
  payload: ArrayBuffer | Uint8Array
): ArrayBuffer {
  const src = payload instanceof ArrayBuffer ? new Uint8Array(payload) : payload;
  const frame = new ArrayBuffer(CHUNK_HEADER_BYTES + src.byteLength);
  const view = new DataView(frame);
  view.setUint32(0, CHUNK_FRAME_MAGIC, false);
  view.setUint32(4, fileIndex, true);
  view.setUint32(8, chunkIndex, true);
  view.setUint32(12, src.byteLength, true);
  new Uint8Array(frame, CHUNK_HEADER_BYTES).set(src);
  return frame;
}

export function decodeChunkFrame(buffer: ArrayBuffer): DecodedChunkFrame {
  if (buffer.byteLength < CHUNK_HEADER_BYTES) {
    throw new Error("Chunk frame is smaller than header size.");
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, false);
  if (magic !== CHUNK_FRAME_MAGIC) {
    throw new Error("Invalid chunk frame magic header.");
  }
  const fileIndex = view.getUint32(4, true);
  const chunkIndex = view.getUint32(8, true);
  const payloadLength = view.getUint32(12, true);
  if (buffer.byteLength !== CHUNK_HEADER_BYTES + payloadLength) {
    throw new Error("Chunk frame payload length mismatch.");
  }
  return {
    fileIndex,
    chunkIndex,
    payload: new Uint8Array(buffer, CHUNK_HEADER_BYTES, payloadLength),
  };
}

export type TransferControlMessage =
  | {
      type: "dc:hello";
      role: PeerRole;
      timestamp: number;
    }
  | {
      type: "dc:hello-ack";
      role: PeerRole;
      timestamp: number;
    }
  | {
      type: "file:start";
      fileIndex: number;
      fileId: string;
      name: string;
      relativePath: string;
      size: number;
      mimeType: string;
      chunkSize: number;
      totalChunks: number;
      resumeFromChunk: number;
    }
  | {
      type: "file:ack";
      fileIndex: number;
      lastReceivedChunk: number;
      bytesReceived: number;
    }
  | {
      type: "file:complete";
      fileIndex: number;
      sha256: string;
    }
  | {
      type: "file:verified";
      fileIndex: number;
      ok: boolean;
      actualSha256: string;
      error?: string;
    }
  | {
      type: "transfer:pause";
      fileIndex: number;
    }
  | {
      type: "transfer:resume";
      fileIndex: number;
      fromChunk: number;
    }
  | {
      type: "transfer:cancel";
      reason?: string;
    }
  | {
      type: "batch:complete";
    };
