import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  browserStorage,
  readStoredLocale,
  resolveLocale,
  writeStoredLocale,
  type Catalogs,
} from "./locale";
import { localeNames, messages, type MessageKey } from "./messages";

interface LocaleValue {
  locale: string;
  /** Languages with a complete catalog, with the name each is written in. */
  available: { code: string; name: string }[];
  setLocale: (locale: string) => void;
  t: (key: MessageKey) => string;
}

const LocaleContext = createContext<LocaleValue | null>(null);

interface Props {
  children: ReactNode;
  /** Tests pass extra catalogs; the app uses the reviewed ones. */
  catalogs?: Catalogs;
  names?: Record<string, string>;
  storage?: Storage | null;
  browserLanguages?: readonly string[];
}

export function LocaleProvider({
  children,
  catalogs = messages,
  names = localeNames,
  storage = browserStorage(),
  browserLanguages = navigator.languages,
}: Props) {
  const codes = useMemo(() => Object.keys(catalogs), [catalogs]);
  const [locale, setLocaleState] = useState(() =>
    resolveLocale(codes, readStoredLocale(storage), browserLanguages),
  );

  // Screen readers and the browser's line breaking depend on the page language.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback(
    (next: string) => {
      if (!codes.includes(next)) return;
      setLocaleState(next);
      writeStoredLocale(storage, next);
    },
    [codes, storage],
  );

  const value = useMemo<LocaleValue>(() => {
    const catalog = catalogs[locale] ?? catalogs["en"]!;
    return {
      locale,
      available: codes.map((code) => ({ code, name: names[code] ?? code })),
      setLocale,
      t: (key) => catalog[key],
    };
  }, [catalogs, codes, locale, names, setLocale]);

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale needs a LocaleProvider above it");
  return value;
}
