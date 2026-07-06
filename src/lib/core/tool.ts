export type OutputMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type OutputFormatChoice = 'auto' | OutputMime;

export interface CompressionSummary {
  originalBytes: number;
  compressedBytes: number;
  targetBytes: number;
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
  quality: number | null;
  mime: OutputMime;
  reachedTarget: boolean;
}

const MIME_EXTENSIONS: Record<OutputMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

export function parseTargetKb(value: string): number | null {
  const normalized = value.trim().replace(/kb$/i, '').replace(/，/g, '.');
  if (!normalized) return null;

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  if (parsed < 1 || parsed > 20000) return null;

  return Math.round(parsed);
}

export function targetKbToBytes(kb: number): number {
  return Math.max(1, Math.round(kb * 1024));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  return `${Math.round(value)}%`;
}

export function compressionRatio(originalBytes: number, compressedBytes: number): number {
  if (originalBytes <= 0) return 0;
  return Math.max(0, (1 - compressedBytes / originalBytes) * 100);
}

export function resolveOutputMime(choice: OutputFormatChoice, sourceMime: string): OutputMime {
  if (choice !== 'auto') return choice;
  if (sourceMime === 'image/webp') return 'image/webp';
  return 'image/jpeg';
}

export function extensionForMime(mime: OutputMime): string {
  return MIME_EXTENSIONS[mime];
}

export function buildOutputFileName(originalName: string, mime: OutputMime, targetKb: number): string {
  const base = originalName.replace(/\.[^.]+$/, '').trim() || 'image';
  return `${base}-compressed-${targetKb}kb.${extensionForMime(mime)}`;
}

export function isSupportedImageType(mime: string): boolean {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(mime);
}

export function describeResult(summary: CompressionSummary): string {
  const saved = compressionRatio(summary.originalBytes, summary.compressedBytes);
  const size = `${formatBytes(summary.originalBytes)} -> ${formatBytes(summary.compressedBytes)}`;
  const dimensions = `${summary.originalWidth}x${summary.originalHeight} -> ${summary.outputWidth}x${summary.outputHeight}`;
  const target = summary.reachedTarget ? '已小于目标大小' : '未完全达到目标大小';
  return `${target}，${size}，压缩 ${formatPercent(saved)}，尺寸 ${dimensions}`;
}
