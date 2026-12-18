// English text is the key; the Chinese dictionary lives in zh.js. A missing translation shows the English.
import { ZH } from './zh.js';

const STORAGE_KEY = 'vsepr-gesture-lang';
const listeners = [];

function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // Storage can be blocked (private mode); fall through to the browser language.
  }
  return navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

let lang = initialLang();

export const getLang = () => lang;

// English texts that had no Chinese translation when shown; inspect in the console to find gaps.
export const missingTranslations = new Set();

export function t(text, params) {
  if (lang === 'zh' && !(text in ZH) && /[A-Za-z]{3}/.test(text)) missingTranslations.add(text);
  let s = lang === 'zh' ? ZH[text] ?? text : text;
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
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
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
