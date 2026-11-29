import React, { useEffect, useState } from 'react';
import { Download, Eye, FileJson, FileText, X } from 'lucide-react';
import {
  downloadConversationExport,
  fetchConversationExport,
  type ExportFormat,
} from '../lib/exportChat';

interface ChatExportPanelProps {
  conversationId: string;
  conversationTitle: string;
  compact?: boolean;
}

export const ChatExportPanel: React.FC<ChatExportPanelProps> = ({
  conversationId,
  conversationTitle,
  compact = false,
}) => {
  const [includeReactions, setIncludeReactions] = useState(true);
  const [includeMedia, setIncludeMedia] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [previewFormat, setPreviewFormat] = useState<ExportFormat | null>(null);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPreviewFormat(null);
    setPreviewContent(null);
    setPreviewFilename(null);
    setStatusMsg(null);
    setErrorMsg(null);
  }, [conversationId]);

  const handleDownload = async (format: ExportFormat) => {
    setExportingFormat(format);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await downloadConversationExport(conversationId, format, {
        includeReactions,
        includeMedia,
      });
      setStatusMsg(
        `Exported ${res.filename} (${(res.sizeBytes / 1024).toFixed(1)} KB)`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not export conversation history.');
    } finally {
      setExportingFormat(null);
    }
  };

  const handlePreview = async (format: ExportFormat) => {
    if (previewFormat === format && previewContent !== null) {
      setPreviewFormat(null);
      setPreviewContent(null);
      return;
    }
    setLoadingPreview(true);
    setErrorMsg(null);
    try {
      const res = await fetchConversationExport(conversationId, format, {
        includeReactions,
        includeMedia,
      });
      setPreviewFormat(format);
      setPreviewFilename(res.filename);
      setPreviewContent(res.content);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate export preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className="space-y-2">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Export <span className="font-semibold text-slate-800 dark:text-slate-200">{conversationTitle}</span> with UTC timestamps, sender details, replies, and formatted message content.
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeReactions}
              onChange={(e) => {
                setIncludeReactions(e.target.checked);
                setPreviewContent(null);
              }}
              className="w-4 h-4 accent-red-600 rounded"
            />
            <span>Include emoji reactions</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeMedia}
              onChange={(e) => {
                setIncludeMedia(e.target.checked);
                setPreviewContent(null);
              }}
              className="w-4 h-4 accent-red-600 rounded"
            />
            <span>Include attachment metadata</span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="flex items-stretch gap-1.5">
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleDownload('json')}
            className="flex-1 h-10 px-3.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <FileJson className="w-4 h-4 shrink-0" />
            <span>{exportingFormat === 'json' ? 'Exporting JSON...' : 'Export as JSON'}</span>
            <Download className="w-3.5 h-3.5 shrink-0 opacity-85" />
          </button>
          <button
            type="button"
            disabled={loadingPreview}
            onClick={() => handlePreview('json')}
            title="Preview JSON export"
            aria-label="Preview JSON export"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              previewFormat === 'json' && previewContent
                ? 'border-red-600 bg-red-50 dark:bg-red-950/35 text-red-600 dark:text-red-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-stretch gap-1.5">
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleDownload('txt')}
            className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-60 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>{exportingFormat === 'txt' ? 'Exporting Text...' : 'Export as Text (.txt)'}</span>
            <Download className="w-3.5 h-3.5 shrink-0 opacity-85" />
          </button>
          <button
            type="button"
            disabled={loadingPreview}
            onClick={() => handlePreview('txt')}
            title="Preview Text export"
            aria-label="Preview Text export"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              previewFormat === 'txt' && previewContent
                ? 'border-red-600 bg-red-50 dark:bg-red-950/35 text-red-600 dark:text-red-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-3 py-2 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-xs font-medium">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {previewContent !== null && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B12] overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
            <span className="truncate">{previewFilename || `preview.${previewFormat}`}</span>
            <button
              type="button"
              onClick={() => {
                setPreviewFormat(null);
                setPreviewContent(null);
              }}
              aria-label="Close export preview"
              className="p-0.5 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <pre className="p-3 max-h-52 overflow-auto aurix-scroll text-[11px] font-mono-num leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
            {previewContent}
          </pre>
        </div>
      )}
    </div>
  );
};
