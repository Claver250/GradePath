// Saves the state in the browser's localStorage. None of these functions ever throw:
// blocked storage (private browsing, cookies off), a full disk or corrupt data all
// fall back safely, so the app keeps working even if nothing can be saved.

import { emptyState } from '../state/schema.js';
import { migrate, repair } from './migrate.js';

export const KEY = 'gradepath:v1';

// Reading `localStorage` itself can throw (e.g. Safari with cookies blocked).
function defaultBackend() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Call once when the app opens.
 * @param {Storage|null} [backend] for tests; defaults to localStorage
 * @returns {import('../state/schema.js').State}
 */
export function load(backend = defaultBackend()) {
  try {
    const raw = backend?.getItem(KEY);
    if (raw == null) return emptyState();
    const migrated = migrate(JSON.parse(raw));
    return migrated ? repair(migrated) : emptyState();
  } catch {
    return emptyState();
  }
}

/**
 * Call after every successful action (the "no save button" autosave).
 * @returns {boolean} true if saved; false if storage is blocked or full
 */
export function save(state, backend = defaultBackend()) {
  try {
    if (!backend) return false;
    backend.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * "Delete all my data", after the student confirms.
 * Replace the app's state with the result and send them to Setup.
 * @returns {import('../state/schema.js').State} a fresh, empty state
 */
export function deleteAll(backend = defaultBackend()) {
  try {
    backend?.removeItem(KEY);
  } catch {
    // If removing fails, overwrite with an empty state so no grades remain.
    try {
      backend?.setItem(KEY, JSON.stringify(emptyState()));
    } catch {
      // nothing more we can do
    }
  }
  return emptyState();
}
