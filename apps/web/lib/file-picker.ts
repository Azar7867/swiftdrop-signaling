import { sanitizeRelativePath } from "@swiftdrop/shared";

export interface PickedFileItem {
  file: File;
  relativePath: string;
}

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (success: (file: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      error?: (err: unknown) => void
    ) => void;
  };
}

function readEntryFile(entry: FileSystemEntryLike): Promise<File> {
  return new Promise((resolve, reject) => {
    if (!entry.file) {
      reject(new Error("FileSystemFileEntry.file is unavailable"));
      return;
    }
    entry.file(resolve, reject);
  });
}

function readAllDirectoryEntries(entry: FileSystemEntryLike): Promise<FileSystemEntryLike[]> {
  return new Promise((resolve, reject) => {
    const reader = entry.createReader?.();
    if (!reader) {
      resolve([]);
      return;
    }
    const all: FileSystemEntryLike[] = [];
    const nextBatch = () => {
      reader.readEntries(
        (batch) => {
          if (batch.length === 0) {
            resolve(all);
            return;
          }
          all.push(...batch);
          nextBatch();
        },
        (err) => reject(err)
      );
    };
    nextBatch();
  });
}

async function traverseEntry(
  entry: FileSystemEntryLike,
  prefix: string,
  out: PickedFileItem[]
): Promise<void> {
  if (entry.isFile) {
    const file = await readEntryFile(entry);
    const rel = sanitizeRelativePath(prefix ? `${prefix}/${entry.name}` : entry.name, file.name);
    out.push({ file, relativePath: rel });
    return;
  }
  if (entry.isDirectory) {
    const children = await readAllDirectoryEntries(entry);
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    for (const child of children) {
      await traverseEntry(child, nextPrefix, out);
    }
  }
}

/**
 * Extracts files and nested folder entries from a drag-and-drop event
 * without reading file contents into memory.
 */
export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<PickedFileItem[]> {
  const items = Array.from(dataTransfer.items ?? []);
  const entries: FileSystemEntryLike[] = [];

  for (const item of items) {
    const withEntry = item as unknown as {
      webkitGetAsEntry?: () => FileSystemEntryLike | null;
    };
    if (typeof withEntry.webkitGetAsEntry === "function") {
      const entry = withEntry.webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length > 0) {
    const collected: PickedFileItem[] = [];
    for (const entry of entries) {
      await traverseEntry(entry, "", collected);
    }
    return collected;
  }

  return Array.from(dataTransfer.files).map((file) => ({
    file,
    relativePath: sanitizeRelativePath(
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      file.name
    ),
  }));
}

export function extractInputFiles(fileList: FileList | null): PickedFileItem[] {
  if (!fileList) return [];
  return Array.from(fileList).map((file) => ({
    file,
    relativePath: sanitizeRelativePath(
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      file.name
    ),
  }));
}
