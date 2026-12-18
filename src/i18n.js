// English text is the key; the Chinese dictionaries live in zh.js (Simplified) and zh-tw.js (Traditional).
// A missing translation shows the English.
import { ZH } from './zh.js';
import { ZH_TW } from './zh-tw.js';

const STORAGE_KEY = 'vsepr-gesture-lang';
const listeners = [];
const DICTIONARIES = { zh: ZH, 'zh-TW': ZH_TW };
const HTML_LANG = { en: 'en', zh: 'zh-CN', 'zh-TW': 'zh-TW' };

function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved in HTML_LANG) return saved;
  } catch {
    // Storage can be blocked (private mode); fall through to the browser language.
  }
  const browser = navigator.language?.toLowerCase() ?? '';
  if (/^zh-(tw|hk|mo|hant)/.test(browser)) return 'zh-TW';
  return browser.startsWith('zh') ? 'zh' : 'en';
}

let lang = initialLang();

export const getLang = () => lang;

// English texts that had no Chinese translation when shown; inspect in the console to find gaps.
export const missingTranslations = new Set();

export function t(text, params) {
  const dictionary = DICTIONARIES[lang];
  if (dictionary && !(text in dictionary) && /[A-Za-z]{3}/.test(text)) missingTranslations.add(text);
  let s = dictionary ? dictionary[text] ?? text : text;
  if (params) s = s.replace(/\{(\w+)\}/g, (match, key) => (key in params ? params[key] : match));
  return s;
}

// Re-translates every element marked data-i18n (text), data-i18n-title or data-i18n-placeholder.
// The English original is remembered in data-en the first time, because the element's text is replaced.
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => {
    el.dataset.en ??= el.textContent.trim();
    el.textContent = t(el.dataset.en);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.dataset.enPlaceholder ??= el.getAttribute('placeholder');
    el.setAttribute('placeholder', t(el.dataset.enPlaceholder));
  });
  document.documentElement.lang = HTML_LANG[lang];
  document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
}

export function onLanguage(fn) {
  listeners.push(fn);
}

export function setLang(next) {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Not saving the choice is harmless.
  }
  applyStatic();
  listeners.forEach(fn => fn());
}
