export type FileRejectionReason = 'file-invalid-type' | 'file-too-large' | 'too-many-files';

export interface FileRejection {
  file: File;
  reasons: readonly FileRejectionReason[];
}

export interface FileValidationOptions {
  accept?: readonly string[];
  multiple?: boolean;
  maxFiles?: number;
  maxSizeBytes?: number;
}

function matchesAccept(file: File, accept: readonly string[]): boolean {
  const fileName = file.name.toLowerCase();
  const mimeType = file.type.toLowerCase();
  return accept.some((pattern) => {
    const normalized = pattern.trim().toLowerCase();
    if (!normalized) {
      return true;
    }
    if (normalized.startsWith('.')) {
      return fileName.endsWith(normalized);
    }
    if (normalized.endsWith('/*')) {
      return mimeType.startsWith(normalized.slice(0, -1));
    }
    return mimeType === normalized;
  });
}

export function partitionFiles(
  files: readonly File[],
  options: FileValidationOptions,
): { accepted: File[]; rejected: FileRejection[] } {
  const accepted: File[] = [];
  const rejected: FileRejection[] = [];
  const limit = options.multiple === false ? 1 : options.maxFiles;

  for (const file of files) {
    const reasons: FileRejectionReason[] = [];
    if (options.accept && options.accept.length > 0 && !matchesAccept(file, options.accept)) {
      reasons.push('file-invalid-type');
    }
    if (options.maxSizeBytes !== undefined && file.size > options.maxSizeBytes) {
      reasons.push('file-too-large');
    }
    if (reasons.length === 0 && limit !== undefined && accepted.length >= limit) {
      reasons.push('too-many-files');
    }
    if (reasons.length > 0) {
      rejected.push({ file, reasons });
    } else {
      accepted.push(file);
    }
  }

  return { accepted, rejected };
}
