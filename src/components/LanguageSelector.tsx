import React, { useEffect, useRef, useState } from 'react';
import { Globe, X } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      translate?: {
        TranslateElement: new (
          options: { pageLanguage: string; autoDisplay?: boolean; layout?: number },
          elementId: string
        ) => void;
      };
    };
    googleTranslateElementInit?: () => void;
  }
}

const LANGUAGES = [
  { code: 'en', label: 'English (Default)' },
  { code: 'ar', label: 'Arabic · العربية' },
  { code: 'fr', label: 'French · Français' },
  { code: 'es', label: 'Spanish · Español' },
  { code: 'de', label: 'German · Deutsch' },
  { code: 'tr', label: 'Turkish · Türkçe' },
  { code: 'ur', label: 'Urdu · اردو' },
  { code: 'id', label: 'Indonesian · Bahasa' },
  { code: 'ms', label: 'Malay · Bahasa Melayu' },
  { code: 'zh-CN', label: 'Chinese · 中文' },
  { code: 'ja', label: 'Japanese · 日本語' },
  { code: 'ko', label: 'Korean · 한국어' },
  { code: 'hi', label: 'Hindi · हिन्दी' },
  { code: 'pt', label: 'Portuguese · Português' },
  { code: 'ru', label: 'Russian · Русский' },
  { code: 'it', label: 'Italian · Italiano' },
  { code: 'nl', label: 'Dutch · Nederlands' },
  { code: 'sw', label: 'Swahili · Kiswahili' },
];

export const LanguageSelector: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState('en');
  const [customSearch, setCustomSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Load Google Page Translator script once
    if (!document.getElementById('google-translate-script')) {
      window.googleTranslateElementInit = () => {
        if (window.google?.translate?.TranslateElement) {
          new window.google.translate.TranslateElement(
            { pageLanguage: 'en', autoDisplay: false },
            'google_translate_element_hidden'
          );
        }
      };
      const script = document.createElement('script');
      script.id = 'google-translate-script';
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      document.body.appendChild(script);
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const triggerGoogleTranslate = (langCode: string) => {
    setCurrentLang(langCode);
    document.cookie = `googtrans=/en/${langCode}; path=/`;
    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = langCode;
      combo.dispatchEvent(new Event('change'));
    }
    setOpen(false);
  };

  const resetToDefaultEnglish = () => {
    setCurrentLang('en');
    document.cookie = 'googtrans=/en/en; path=/';
    document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = 'en';
      combo.dispatchEvent(new Event('change'));
    }
    // Restore original text if Google Translate banner iframe exists
    const restoreBtn = document.querySelector<HTMLButtonElement>('.goog-te-banner-frame');
    if (restoreBtn) {
      restoreBtn.remove();
    }
    setOpen(false);
  };

  const filtered = LANGUAGES.filter((l) =>
    l.label.toLowerCase().includes(customSearch.toLowerCase()) ||
    l.code.toLowerCase().includes(customSearch.toLowerCase())
  );

  const activeLabel = LANGUAGES.find((l) => l.code === currentLang)?.code.toUpperCase() || currentLang.toUpperCase();

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5 shrink-0">
      {/* Hidden native Google Translate mount point */}
      <div id="google_translate_element_hidden" className="hidden" />

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-9 px-3 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-black dark:text-white text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#B89146] transition-colors whitespace-nowrap shrink-0"
        title="Translate page language"
      >
        <Globe className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76]" />
        <span>{activeLabel}</span>
      </button>

      {currentLang !== 'en' && (
        <button
          type="button"
          onClick={resetToDefaultEnglish}
          className="h-9 px-2.5 rounded-lg bg-[#9E7B32] text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-[#856627] transition-colors whitespace-nowrap shrink-0"
          title="Cancel translation and reset to English"
        >
          <X className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset EN</span>
        </button>
      )}

      {open && (
        <div className="absolute right-0 top-11 w-72 z-50 rounded-xl border border-[#C5A45E]/40 bg-white dark:bg-[#242424] shadow-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-black dark:text-white">
              Google Page Translator
            </span>
            <button
              type="button"
              onClick={resetToDefaultEnglish}
              className="text-xs font-medium text-[#9E7B32] dark:text-[#DFBE76] hover:underline whitespace-nowrap"
            >
              Cancel · Default English
            </button>
          </div>
          <input
            type="text"
            value={customSearch}
            onChange={(e) => setCustomSearch(e.target.value)}
            placeholder="Search all languages..."
            className="w-full h-8 px-2.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-black dark:text-white focus:outline-none focus:border-[#B89146]"
          />
          <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
            {filtered.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => triggerGoogleTranslate(lang.code)}
                className={`w-full text-left px-2.5 py-2 text-xs rounded-md transition-colors flex items-center justify-between ${
                  currentLang === lang.code
                    ? 'bg-[#FAF6EC] dark:bg-[#2F2A20] font-semibold text-[#8A6924] dark:text-[#E7C87E]'
                    : 'text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <span>{lang.label}</span>
                <span className="font-mono-num text-[11px] opacity-70">{lang.code}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
