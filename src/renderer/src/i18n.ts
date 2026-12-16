import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import ar from '../../shared/locales/ar.json'
import en from '../../shared/locales/en.json'

i18n.use(initReactI18next).init({
  resources: {
    ar: { translation: ar },
    en: { translation: en }
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
})

export default i18n
