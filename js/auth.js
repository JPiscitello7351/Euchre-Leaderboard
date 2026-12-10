// Client-side admin gate for the data-editing tabs (Game Input, Player
// Management, Tournament Mode).
//
// IMPORTANT: this is a deterrent, not real security. The Supabase key is
// public, so anyone determined could still write to the database directly.
// The passcode just stops casual/accidental edits by ordinary visitors.
// The passcode itself is never stored — only the SHA-256 hash of it lives in
// config.js, so it isn't readable in the (public) repo.

import { ADMIN_PASSCODE_HASH } from './config.js';

const KEY = 'euchre-admin-unlocked';

export function isUnlocked() {
  return sessionStorage.getItem(KEY) === '1';
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Returns true and remembers the unlock for this browser tab's session.
export async function tryUnlock(passcode) {
  if ((await sha256Hex(passcode)) !== ADMIN_PASSCODE_HASH) return false;
  sessionStorage.setItem(KEY, '1');
  return true;
}

export function lock() {
  sessionStorage.removeItem(KEY);
}
