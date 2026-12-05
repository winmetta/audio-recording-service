import type { MessageKey } from "./messages";

export const STORAGE_KEY = "winmetta-recording.locale";
export const FALLBACK_LOCALE = "en";

export type Catalog = Record<MessageKey, string>;
export type Catalogs = Record<string, Catalog>;

/**
 * Picks the starting language: the saved choice if it is still available,
 * otherwise the first browser language we have a catalog for, otherwise
 * English. Only a language with a complete reviewed catalog is ever offered.
 */
export function resolveLocale(
  available: readonly string[],
  stored: string | null,
  browserLanguages: readonly string[],
): string {
  if (stored && available.includes(stored)) return stored;
  for (const tag of browserLanguages) {
    const primary = tag.toLowerCase().split("-")[0] ?? "";
    if (available.includes(primary)) return primary;
  }
  return FALLBACK_LOCALE;
}

/** Reading the `localStorage` property itself throws when site data is blocked. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Storage can be missing or throw (private mode, blocked cookies): never fail on it. */
export function readStoredLocale(
  storage: Pick<Storage, "getItem"> | null,
): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeStoredLocale(
  storage: Pick<Storage, "setItem"> | null,
  locale: string,
): void {
  try {
    storage?.setItem(STORAGE_KEY, locale);
  } catch {
    // The choice just won't be remembered on this device.
  }
}
