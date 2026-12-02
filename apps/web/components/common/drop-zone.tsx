"use client";

import * as React from "react";
import { FolderUp, UploadCloud, FilePlus2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  extractDroppedFiles,
  extractInputFiles,
  type PickedFileItem,
} from "@/lib/file-picker";

interface DropZoneProps {
  onFilesPicked: (items: PickedFileItem[]) => void;
  supportsDirectory?: boolean;
  compact?: boolean;
  className?: string;
}

export function DropZone({
  onFilesPicked,
  supportsDirectory = true,
  compact = false,
  className,
}: DropZoneProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const folderInputRef = React.useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const items = await extractDroppedFiles(e.dataTransfer);
    if (items.length > 0) {
      onFilesPicked(items);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const items = extractInputFiles(e.target.files);
    if (items.length > 0) {
      onFilesPicked(items);
    }
    e.target.value = "";
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "relative rounded-2xl border-2 border-dashed transition-all duration-200",
        isDragging
          ? "border-blue-400 bg-blue-500/10 shadow-[0_0_40px_-10px_rgba(59,130,246,0.45)]"
          : "border-slate-700/80 bg-slate-900/40 hover:border-slate-600 hover:bg-slate-900/60",
        compact ? "p-6" : "p-8 sm:p-10",
        className
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileChange}
        className="hidden"
        aria-label="Select files to send"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        onChange={handleFileChange}
        className="hidden"
        aria-label="Select folder to send"
      />

      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            "mb-4 flex items-center justify-center rounded-2xl border border-blue-500/25 bg-gradient-to-br from-blue-500/15 to-violet-500/15 text-blue-300 transition-transform duration-200",
            compact ? "h-12 w-12" : "h-14 w-14",
            isDragging && "scale-110"
          )}
        >
          <UploadCloud className={compact ? "h-6 w-6" : "h-7 w-7"} />
        </div>

        <h3 className="text-base sm:text-lg font-semibold text-white">
          {isDragging ? "Drop to add to transfer queue" : "Drag & drop files or folders here"}
        </h3>
        <p className="mt-1.5 max-w-md text-xs sm:text-sm text-slate-400">
          Files stay strictly on your device and stream peer-to-peer when connected. Nothing is uploaded to cloud storage.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            size={compact ? "sm" : "default"}
          >
            <FilePlus2 className="h-4 w-4" />
            Browse Files
          </Button>
          {supportsDirectory && (
            <Button
              type="button"
              variant="secondary"
              size={compact ? "sm" : "default"}
              onClick={() => folderInputRef.current?.click()}
            >
              <FolderUp className="h-4 w-4" />
              Select Folder
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
