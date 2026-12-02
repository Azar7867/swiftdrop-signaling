"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  History,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileTypeIcon } from "@/components/common/file-icon";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useIsClient } from "@/hooks/use-client-environment";
import { formatBytes, formatDuration, formatRelativeDate } from "@/lib/utils";

export default function HistoryPage() {
  const { history, clearHistory } = usePreferencesStore();
  const hydrated = useIsClient();

  const entries = hydrated ? history : [];

  const handleClear = () => {
    clearHistory();
    toast.success("Local transfer history cleared");
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Transfer History</h1>
            <Badge variant="neutral">Metadata Only</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Stored locally in your browser without creating an account. File contents are never saved.
          </p>
        </div>

        {entries.length > 0 && (
          <Button type="button" variant="destructive" size="sm" onClick={handleClear}>
            <Trash2 className="h-4 w-4" />
            Clear History
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-400" />
            Recent Sessions ({entries.length})
          </CardTitle>
          <CardDescription>
            Tracks file name, size, transfer duration, and completion status for completed or interrupted transfers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 py-14 px-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800/80 text-slate-400">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-white">No transfer history yet</h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm text-slate-400">
                Completed peer-to-peer transfers will appear here with metadata only — zero file bytes
                are ever retained on any server.
              </p>
              <Button asChild className="mt-5" size="sm">
                <Link href="/send">
                  <Send className="h-4 w-4" />
                  Start a Transfer
                </Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                    <th className="pb-3 pr-4 font-medium">File</th>
                    <th className="pb-3 px-4 font-medium">Direction</th>
                    <th className="pb-3 px-4 font-medium">Size</th>
                    <th className="pb-3 px-4 font-medium">Duration</th>
                    <th className="pb-3 px-4 font-medium">Status</th>
                    <th className="pb-3 pl-4 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-900/40">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileTypeIcon
                            mimeType={entry.mimeType}
                            fileName={entry.fileName}
                            className="h-4 w-4 shrink-0"
                          />
                          <span className="truncate max-w-[220px] font-medium text-white">
                            {entry.fileName}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          {entry.direction === "sender" ? (
                            <ArrowUpRight className="h-3.5 w-3.5 text-blue-400" />
                          ) : (
                            <ArrowDownLeft className="h-3.5 w-3.5 text-violet-400" />
                          )}
                          {entry.direction === "sender" ? "Sent" : "Received"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-300">
                        {formatBytes(entry.fileSize)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-300">
                        {formatDuration(entry.durationMs / 1000)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            entry.status === "completed"
                              ? "success"
                              : entry.status === "cancelled"
                              ? "warning"
                              : "destructive"
                          }
                        >
                          {entry.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 pl-4 text-right text-xs text-slate-400 whitespace-nowrap">
                        {formatRelativeDate(entry.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
