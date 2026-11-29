import { getAuthToken } from './api';

export type ExportFormat = 'json' | 'txt';

export interface ExportOptions {
  includeReactions?: boolean;
  includeMedia?: boolean;
}

export interface ExportResult {
  filename: string;
  content: string;
  sizeBytes: number;
}

function parseFilenameFromHeader(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = header.match(/filename="([^"]+)"/i);
  if (!match?.[1]) return fallback;
  return match[1].replace(/[/\\]/g, '_');
}

export async function fetchConversationExport(
  conversationId: string,
  format: ExportFormat,
  options: ExportOptions = {}
): Promise<ExportResult> {
  const includeReactions = options.includeReactions ?? true;
  const includeMedia = options.includeMedia ?? true;

  const headers = new Headers();
  headers.set('X-Requested-With', 'AURIX');
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const params = new URLSearchParams({
    format,
    includeReactions: String(includeReactions),
    includeMedia: String(includeMedia),
  });

  const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/export?${params.toString()}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent('aurix:unauthorized'));
    }
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Export failed (${res.status})`);
  }

  const content = await res.text();
  const fallbackName = `aurix-chat-${conversationId}.${format}`;
  const filename = parseFilenameFromHeader(res.headers.get('Content-Disposition'), fallbackName);

  return {
    filename,
    content,
    sizeBytes: new Blob([content]).size,
  };
}

export async function downloadConversationExport(
  conversationId: string,
  format: ExportFormat,
  options: ExportOptions = {}
): Promise<ExportResult> {
  const result = await fetchConversationExport(conversationId, format, options);
  const mime =
    format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([result.content], { type: mime });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = result.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

  return result;
}
