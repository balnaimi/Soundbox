import {
  BookOpen,
  Copy,
  Heart,
  Layers3,
  LibraryBig,
  Monitor,
  Moon,
  Settings2,
  Sun,
  ThumbsDown,
  type LucideIcon
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Language, ThemePreference } from '../../../shared/types'
import Logo from './Logo'

export type Page =
  | 'library'
  | 'liked'
  | 'disliked'
  | 'collections'
  | 'duplicates'
  | 'guide'
  | 'settings'

interface Props {
  page: Page
  onNavigate: (page: Page) => void
  language: Language
  onChangeLanguage: (language: Language) => void
  theme: ThemePreference
  onChangeTheme: (theme: ThemePreference) => void
  version: string
  hasUpdate?: boolean
}

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system'
}

const THEME_ICON: Record<ThemePreference, LucideIcon> = {
  system: Monitor,
  light: Sun,
  dark: Moon
}

export default function Rail({
  page,
  onNavigate,
  language,
  onChangeLanguage,
  theme,
  onChangeTheme,
  version,
  hasUpdate = false
}: Props) {
  const { t } = useTranslation()
  const ThemeIcon = THEME_ICON[theme]
  const settingsLabel = hasUpdate
    ? `${t('nav.settings')} — ${t('settings.updateBadge')}`
    : t('nav.settings')

  const primary: Array<{ key: Page; label: string; icon: LucideIcon }> = [
    { key: 'library', label: t('nav.library'), icon: LibraryBig },
    { key: 'liked', label: t('nav.liked'), icon: Heart },
    { key: 'disliked', label: t('nav.disliked'), icon: ThumbsDown },
    { key: 'collections', label: t('nav.collections'), icon: Layers3 },
    { key: 'duplicates', label: t('nav.duplicates'), icon: Copy },
    { key: 'guide', label: t('nav.guide'), icon: BookOpen }
  ]

  return (
    <aside className="rail">
      <button
        type="button"
        className="rail-brand"
        aria-label={t('rail.brand')}
        title={t('rail.brand')}
        onClick={() => onNavigate('library')}
      >
        <Logo size={44} />
      </button>

      <nav className="rail-nav" aria-label={t('rail.navigation')}>
        {primary.map((item) => (
          <button
            type="button"
            key={item.key}
            className={`rail-item ${page === item.key ? 'is-active' : ''}`}
            aria-current={page === item.key ? 'page' : undefined}
            title={item.label}
            onClick={() => onNavigate(item.key)}
          >
            <item.icon size={20} strokeWidth={1.8} />
            <span className="rail-label">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="rail-spacer" />

      <div className="rail-bottom">
        <button
          type="button"
          className={`rail-item ${page === 'settings' ? 'is-active' : ''}`}
          aria-current={page === 'settings' ? 'page' : undefined}
          aria-label={hasUpdate ? settingsLabel : undefined}
          title={settingsLabel}
          onClick={() => onNavigate('settings')}
        >
          <Settings2 size={20} strokeWidth={1.8} />
          <span className="rail-label">{t('nav.settings')}</span>
          {hasUpdate && <span className="rail-notice" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className="rail-tool"
          title={`${t('theme.label')}: ${t(`theme.${theme}`)}`}
          aria-label={`${t('rail.theme')}: ${t(`theme.${theme}`)}`}
          onClick={() => onChangeTheme(NEXT_THEME[theme])}
        >
          <ThemeIcon size={18} strokeWidth={1.8} />
        </button>

        <div
          className="rail-lang"
          role="group"
          aria-label={t('rail.language')}
          title={t('rail.language')}
        >
          <button
            type="button"
            className={language === 'en' ? 'is-active' : ''}
            aria-pressed={language === 'en'}
            aria-label={t('languages.english')}
            onClick={() => onChangeLanguage('en')}
          >
            EN
          </button>
          <button
            type="button"
            className={language === 'ar' ? 'is-active' : ''}
            aria-pressed={language === 'ar'}
            aria-label={t('languages.arabic')}
            onClick={() => onChangeLanguage('ar')}
          >
            AR
          </button>
        </div>

        <span className="rail-version">{t('rail.version', { version })}</span>
      </div>
    </aside>
  )
}
