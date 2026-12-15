import { createContext, useContext, useState } from 'react';
import { translations } from '../i18n/translations.js';

const LanguageContext = createContext(null);
const STORAGE_KEY = 'em_lang';

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'gu' ? 'gu' : 'en';
  });

  const setLang = (nextLang) => {
    const normalized = nextLang === 'gu' ? 'gu' : 'en';
    setLangState(normalized);
    localStorage.setItem(STORAGE_KEY, normalized);
  };

  const toggleLang = () => {
    setLang(lang === 'en' ? 'gu' : 'en');
  };

  const t = translations[lang] || translations.en;

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
