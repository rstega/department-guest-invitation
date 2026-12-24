import { useEffect, useState } from 'react';
import { LanguageContext, TRANSLATIONS } from './i18nContext';

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem('gbi_lang');
    return saved === 'am' ? 'am' : 'en';
  });

  useEffect(() => {
    localStorage.setItem('gbi_lang', lang);
    document.documentElement.lang = lang === 'am' ? 'am' : 'en';
  }, [lang]);

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'am' : 'en'));
  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}
