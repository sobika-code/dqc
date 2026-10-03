import { useEffect, useState } from 'react';

export interface SessionUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: string;
}

const SESSION_CHANGED_EVENT = 'session_changed';
const EMPTY_USER: SessionUser = { uid: '', displayName: '', email: '', photoURL: '', role: '' };

/**
 * In-memory only (not persisted to localStorage), so every page refresh
 * lands back on the Sign In screen — useful for walking through the full
 * login -> workflow demo repeatedly. Account/user data still persists via
 * localDb; only the "who's currently signed in" state resets.
 *
 * Mutated in place on login/logout so existing imports of `currentUser`
 * across services/pages keep working without switching to a hook.
 */
export const currentUser: SessionUser = { ...EMPTY_USER };

export function setSession(user: SessionUser): void {
  Object.assign(currentUser, user);
  window.dispatchEvent(new CustomEvent(SESSION_CHANGED_EVENT));
}

export function clearSession(): void {
  Object.assign(currentUser, EMPTY_USER);
  window.dispatchEvent(new CustomEvent(SESSION_CHANGED_EVENT));
}

export function isAuthenticated(): boolean {
  return !!currentUser.uid;
}

export function onSessionChanged(callback: () => void): () => void {
  window.addEventListener(SESSION_CHANGED_EVENT, callback);
  return () => window.removeEventListener(SESSION_CHANGED_EVENT, callback);
}

/**
 * `currentUser` is mutated in place, so components reading it directly
 * won't re-render when it changes. This hook re-renders on session_changed
 * while still returning the same live object.
 */
export function useCurrentUser(): SessionUser {
  const [, forceRender] = useState(0);
  useEffect(() => onSessionChanged(() => forceRender(v => v + 1)), []);
  return currentUser;
}
