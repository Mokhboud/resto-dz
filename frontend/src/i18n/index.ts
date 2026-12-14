import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { translations } from './translations';

// Links in our emails carry the language the email was written in
const linkLanguage = new URLSearchParams(window.location.search).get('lang');
if (linkLanguage && linkLanguage in translations) {
  localStorage.setItem('language', linkLanguage);
}

// Get saved language from localStorage or default to French
const savedLanguage = localStorage.getItem('language') || 'fr';

i18n.use(initReactI18next).init({
  resources: translations,
  lng: savedLanguage,
  fallbackLng: 'fr',
  interpolation: {
    escapeValue: false,
  },
});

// Keep the page direction, language and tab title in step with the language,
// including on first load
const applyLanguage = (lang: string) => {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = i18n.t('app.name').replace('🇩🇿', '').trim();
};
applyLanguage(i18n.language);
i18n.on('languageChanged', applyLanguage);

export default i18n;