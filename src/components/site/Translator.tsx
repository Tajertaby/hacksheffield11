"use client";

import { useEffect } from "react";
import { languageFor, LANGUAGES } from "@/lib/client/language";

const STORE = "clueless:lang";
const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP = "script,style,noscript,textarea,code,pre,[translate='no'],.notranslate";

/** The website language: the saved choice, else the browser's language if we offer it, else English. */
export function getSiteLang(): string {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {
    /* storage blocked */
  }
  const browser = typeof navigator !== "undefined" ? navigator.language.slice(0, 2).toLowerCase() : "en";
  return LANGUAGES.some((l) => l.code === browser) ? browser : "en";
}

export function setSiteLang(code: string) {
  try {
    localStorage.setItem(STORE, code);
  } catch {
    /* lasts for this page */
  }
  // A clean reload is the simplest way to put every string back before translating again.
  location.reload();
}

const hasLetters = (s: string) => /\p{L}/u.test(s);

/**
 * Translates the page in place, like a browser's built-in translator: text nodes and a few
 * attributes are swapped for cached translations, and a MutationObserver catches anything React
 * renders or updates later. English strings are the cache keys, so React's own updates still work.
 */
export default function Translator() {
  useEffect(() => {
    const lang = languageFor(getSiteLang());
    document.documentElement.lang = lang.code;
    document.documentElement.dir = lang.rtl ? "rtl" : "ltr";
    if (lang.code === "en") return;

    const cacheKey = `clueless:i18n:${lang.code}`;
    let cache: Record<string, string> = {};
    try {
      cache = JSON.parse(localStorage.getItem(cacheKey) || "{}");
    } catch {
      /* start empty */
    }
    // What we last wrote into each node/attribute, so our own writes aren't mistaken for React's.
    const written = new WeakMap<Node, string>();
    const writtenAttr = new WeakMap<Element, Map<string, string>>();
    const pendingNodes = new Set<Text>();
    const pendingAttrs = new Set<Element>();
    const wanted = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let originalTitle = document.title;
    let stopped = false;

    const skip = (el: Element | null) => !el || Boolean(el.closest(SKIP));

    function applyText(node: Text) {
      const raw = node.nodeValue ?? "";
      if (raw === written.get(node)) return; // our own translation
      const source = raw.trim();
      if (!source || !hasLetters(source) || skip(node.parentElement)) return;
      const out = cache[source];
      if (out === undefined) {
        wanted.add(source);
        pendingNodes.add(node);
        return;
      }
      const next = raw.replace(source, out);
      written.set(node, next);
      node.nodeValue = next;
    }

    function applyAttrs(el: Element) {
      if (skip(el)) return;
      for (const name of ATTRS) {
        const value = el.getAttribute(name);
        if (!value || !hasLetters(value)) continue;
        const mine = writtenAttr.get(el);
        if (mine?.get(name) === value) continue;
        const out = cache[value.trim()];
        if (out === undefined) {
          wanted.add(value.trim());
          pendingAttrs.add(el);
          continue;
        }
        (mine ?? writtenAttr.set(el, new Map()).get(el)!).set(name, out);
        el.setAttribute(name, out);
      }
    }

    function applyTitle() {
      const title = document.title;
      if (cache[title] !== undefined && title !== cache[title]) {
        originalTitle = title;
        document.title = cache[title];
      } else if (hasLetters(title) && cache[title] === undefined && !Object.values(cache).includes(title)) {
        originalTitle = title;
        wanted.add(title);
      }
    }

    function walk(root: Node) {
      if (root.nodeType === Node.TEXT_NODE) return applyText(root as Text);
      if (!(root instanceof Element) || skip(root)) return;
      applyAttrs(root);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === Node.TEXT_NODE) applyText(n as Text);
        else applyAttrs(n as Element);
      }
    }

    async function fetchMissing() {
      const texts = [...wanted].filter((t) => cache[t] === undefined).slice(0, 120);
      wanted.clear();
      if (!texts.length || stopped) return;
      try {
        const response = await fetch("/api/translate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lang: lang.code, texts }),
        });
        if (!response.ok) return; // stay in English for these strings
        const { translations } = (await response.json()) as { translations: string[] };
        texts.forEach((t, i) => (cache[t] = translations[i] ?? t));
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          try {
            localStorage.setItem(cacheKey, JSON.stringify(cache));
          } catch {
            /* storage full: still cached in memory */
          }
        }, 500);
        const nodes = [...pendingNodes];
        const els = [...pendingAttrs];
        pendingNodes.clear();
        pendingAttrs.clear();
        nodes.forEach((n) => n.isConnected && applyText(n));
        els.forEach((e) => e.isConnected && applyAttrs(e));
        applyTitle();
        if (wanted.size) schedule(); // more than one batch's worth
      } catch {
        /* offline: keep English until next time */
      }
    }

    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => void fetchMissing(), 120);
    }

    walk(document.body);
    applyTitle();
    schedule();

    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") applyText(r.target as Text);
        else if (r.type === "attributes") applyAttrs(r.target as Element);
        else r.addedNodes.forEach(walk);
      }
      if (document.title !== originalTitle && document.title !== cache[originalTitle]) applyTitle();
      if (wanted.size) schedule();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRS],
    });
    const titleObserver = new MutationObserver(() => {
      applyTitle();
      if (wanted.size) schedule();
    });
    const titleEl = document.querySelector("title");
    if (titleEl) titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });

    return () => {
      stopped = true;
      observer.disconnect();
      titleObserver.disconnect();
      clearTimeout(timer);
    };
  }, []);
  return null;
}
