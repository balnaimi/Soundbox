import type { Language } from '../shared/types'
import en from '../shared/locales/en.json'
import ar from '../shared/locales/ar.json'

type Dictionary = Record<string, unknown>

const dictionaries: Record<Language, Dictionary> = {
  en: en as Dictionary,
  ar: ar as Dictionary
}

let language: Language = 'en'

export function setMainLanguage(next: Language): void {
  language = next === 'ar' ? 'ar' : 'en'
}

function lookup(dictionary: Dictionary, key: string): string | null {
  let current: unknown = dictionary
  for (const part of key.split('.')) {
    if (!current || typeof current !== 'object') return null
    current = (current as Dictionary)[part]
  }
  return typeof current === 'string' ? current : null
}

/** Translate a main-process string, falling back to English. */
export function t(key: string, vars: Record<string, string | number> = {}): string {
  const value = lookup(dictionaries[language], key) ?? lookup(dictionaries.en, key) ?? key
  return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) =>
    name in vars ? String(vars[name]) : ''
  )
}
