"use client";

import type { SelectedFileDescriptor } from "@swiftdrop/shared";
import {
  BlobDownloadStorageAdapter,
  type ReceiverFileWriter,
  type ReceiverStorageAdapter,
} from "@swiftdrop/transfer-engine";

interface FileSystemWritableStreamLike {
  write(data: BufferSource | Blob | string): Promise<void>;
  close(): Promise<void>;
  abort?(reason?: unknown): Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable(): Promise<FileSystemWritableStreamLike>;
}

interface FileSystemDirectoryHandleLike {
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemDirectoryHandleLike>;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemFileHandleLike>;
}

type WindowWithPicker = Window & {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
  }) => Promise<FileSystemFileHandleLike>;
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandleLike>;
};

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    anchor.remove();
  }, 10_000);
}

function wrapWritableStream(
  writable: FileSystemWritableStreamLike
): ReceiverFileWriter {
  return {
    write: async (chunk) => {
      // Copy slice into a standalone ArrayBuffer backed Uint8Array for FileSystemWritableFileStream
      const copy = new Uint8Array(chunk.byteLength);
      copy.set(chunk);
      await writable.write(copy);
    },
    close: async () => {
      await writable.close();
    },
    abort: async () => {
      if (typeof writable.abort === "function") {
        await writable.abort("Transfer aborted");
      } else {
        await writable.close();
      }
    },
  };
}

/**
 * Must be invoked directly inside a user gesture (e.g. clicking Accept Transfer)
 * so Chrome/Edge allow File System Access API pickers to open.
 */
export async function prepareReceiverStorage(
  offeredFiles: SelectedFileDescriptor[],
  preferFileSystemAccess: boolean
): Promise<{
  adapter: ReceiverStorageAdapter;
  mode: "file-system-access" | "blob-fallback";
}> {
  const fallback = new BlobDownloadStorageAdapter((blob, fileName) => {
    triggerBrowserDownload(blob, fileName);
  });

  if (!preferFileSystemAccess || typeof window === "undefined") {
    return { adapter: fallback, mode: "blob-fallback" };
  }

  const w = window as WindowWithPicker;

  if (offeredFiles.length === 1 && typeof w.showSaveFilePicker === "function") {
    try {
      const targetFile = offeredFiles[0]!;
      const handle = await w.showSaveFilePicker({
        suggestedName: targetFile.name,
      });
      const writable = await handle.createWritable();
      let usedPreopened = false;

      return {
        mode: "file-system-access",
        adapter: {
          openFileWriter: async () => {
            if (!usedPreopened) {
              usedPreopened = true;
              return wrapWritableStream(writable);
            }
            const nextWritable = await handle.createWritable();
            return wrapWritableStream(nextWritable);
          },
        },
      };
    } catch {
      // User dismissed picker or browser denied; gracefully fall back
      return { adapter: fallback, mode: "blob-fallback" };
    }
  }

  if (offeredFiles.length > 1 && typeof w.showDirectoryPicker === "function") {
    try {
      const rootDir = await w.showDirectoryPicker({ mode: "readwrite" });
      return {
        mode: "file-system-access",
        adapter: {
          openFileWriter: async ({ relativePath, name }) => {
            const parts = relativePath.split("/").filter(Boolean);
            const fileName = parts.pop() || name;
            let dir = rootDir;
            for (const folder of parts) {
              dir = await dir.getDirectoryHandle(folder, { create: true });
            }
            const fileHandle = await dir.getFileHandle(fileName, { create: true });
            const writable = await fileHandle.createWritable();
            return wrapWritableStream(writable);
          },
        },
      };
    } catch {
      return { adapter: fallback, mode: "blob-fallback" };
    }
  }

  return { adapter: fallback, mode: "blob-fallback" };
}
