"use client";

// Language choice lives in localStorage; English is the default and the
// server-rendered value, so there's no hydration mismatch.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { messages, type Lang, type MessageKey } from "./messages";

const STORAGE_KEY = "wa-calling.lang";
const EVENT = "wa-calling:lang";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

// A `?lang=zh` / `?lang=en` link wins over the saved choice, so a Chinese link can be shared.
const read = (): Lang =>
  (new URLSearchParams(location.search).get("lang") ?? localStorage.getItem(STORAGE_KEY)) === "zh" ? "zh" : "en";

export function setLang(lang: Lang) {
  localStorage.setItem(STORAGE_KEY, lang);
  const url = new URL(location.href);
  if (url.searchParams.has("lang")) {
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useI18n() {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) =>
      messages[lang][key].replace(/\{(\w+)\}/g, (m, name: string) => (vars && name in vars ? String(vars[name]) : m)),
    [lang],
  );
  const locale = lang === "zh" ? "zh-CN" : "en-US";
  return { lang, setLang, t, locale };
}
