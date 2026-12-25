export type FailureReason = 'locked' | 'damaged' | 'memory' | 'picture' | 'unreadable' | 'unknown';

export const failure = (name: string, message: string) => Object.assign(new Error(message), { name });

const REASONS: Record<string, FailureReason> = {
  LockedPdfError: 'locked',
  PdfPasswordError: 'locked',
  PasswordException: 'locked',
  DamagedPdfError: 'damaged',
  InvalidPDFException: 'damaged',
  RangeError: 'memory',
  UnreadPictureError: 'picture',
  NotReadableError: 'unreadable',
  NotFoundError: 'unreadable'
};

export function failureReason(error: unknown): FailureReason {
  if (!(error instanceof Error)) return 'unknown';
  return REASONS[error.name] ?? (/out of memory|allocation failed/i.test(error.message) ? 'memory' : 'unknown');
}
