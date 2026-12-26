export type FailureReason = 'locked' | 'restricted' | 'damaged' | 'memory' | 'picture' | 'unreadable' | 'unknown';

export const failure = (name: string, message: string) => Object.assign(new Error(message), { name });

const REASONS: Record<string, FailureReason> = {
  LockedPdfError: 'restricted',
  PdfPasswordError: 'locked',
  PasswordException: 'locked',
  DamagedPdfError: 'damaged',
  InvalidPDFException: 'damaged',
  UnreadPictureError: 'picture',
  NotReadableError: 'unreadable',
  NotFoundError: 'unreadable'
};

export function failureReason(error: unknown): FailureReason {
  if (!(error instanceof Error)) return 'unknown';
  if (REASONS[error.name]) return REASONS[error.name];
  if (/call stack|too much recursion/i.test(error.message)) return 'damaged';
  return /memory|allocat|invalid string length/i.test(error.message) ? 'memory' : 'unknown';
}
