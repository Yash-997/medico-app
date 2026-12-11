/** An error whose message is already written for the user. */
export class UserError extends Error {}

const code = (e: unknown) => (typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '');
const message = (e: unknown) => (e instanceof Error ? e.message : String(e ?? ''));

export const isPermissionDenied = (e: unknown) => /permission.?denied/i.test(code(e) + ' ' + message(e));

const AUTH: Record<string, string> = {
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'That password is too weak. Use at least 8 letters and numbers.',
  'auth/invalid-credential': 'The email or password is incorrect.',
  'auth/wrong-password': 'The email or password is incorrect.',
  'auth/user-not-found': 'The email or password is incorrect.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No internet connection. Check it and try again.',
  'auth/requires-recent-login': 'Please sign in again, then retry.',
  'auth/operation-not-allowed': 'Email sign-in is not enabled in this Firebase project.',
};

/** Turns any error into a sentence a user can act on. Unknown errors keep their Firebase code visible. */
export function userMessage(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const c = code(e);
  if (AUTH[c]) return AUTH[c];
  if (isPermissionDenied(e))
    return "Firebase refused this (permission denied). Check that the latest database rules from firebase/database.rules.json are published.";
  if (/network|offline|unavailable/i.test(c + message(e))) return 'No internet connection. Check it and try again.';
  return `Something went wrong${c ? ` (${c})` : ''}. Please try again.`;
}
