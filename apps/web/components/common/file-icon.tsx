import {
  File as FileIconBase,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
} from "lucide-react";

interface FileTypeIconProps {
  mimeType: string;
  fileName: string;
  className?: string;
}

export function FileTypeIcon({ mimeType, fileName, className = "h-5 w-5" }: FileTypeIconProps) {
  const lower = fileName.toLowerCase();

  if (mimeType.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg|avif|heic)$/.test(lower)) {
    return <FileImage className={`${className} text-sky-400`} />;
  }
  if (mimeType.startsWith("video/") || /\.(mp4|mkv|mov|webm|avi)$/.test(lower)) {
    return <FileVideo className={`${className} text-violet-400`} />;
  }
  if (mimeType.startsWith("audio/") || /\.(mp3|wav|flac|aac|ogg|m4a)$/.test(lower)) {
    return <FileAudio className={`${className} text-pink-400`} />;
  }
  if (
    mimeType.includes("zip") ||
    mimeType.includes("tar") ||
    /\.(zip|rar|7z|tar|gz|bz2|xz|iso)$/.test(lower)
  ) {
    return <FileArchive className={`${className} text-amber-400`} />;
  }
  if (/\.(csv|xlsx?|ods)$/.test(lower)) {
    return <FileSpreadsheet className={`${className} text-emerald-400`} />;
  }
  if (
    /\.(ts|tsx|js|jsx|py|rs|go|java|cpp|c|h|json|yaml|yml|toml|html|css|sql|sh)$/.test(lower)
  ) {
    return <FileCode2 className={`${className} text-cyan-400`} />;
  }
  if (mimeType.startsWith("text/") || /\.(pdf|docx?|txt|md|rtf)$/.test(lower)) {
    return <FileText className={`${className} text-blue-400`} />;
  }

  return <FileIconBase className={`${className} text-slate-400`} />;
}
