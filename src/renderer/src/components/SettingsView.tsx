import { useEffect, useState, type ReactNode } from 'react'
import {
  Archive,
  ArrowRight,
  BookOpen,
  Code2,
  Database,
  ExternalLink,
  FolderInput,
  FolderOpen,
  FolderSync,
  Globe,
  Info,
  Layers3,
  LibraryBig,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Wrench
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  AppState,
  Language,
  ThemePreference,
  UpdateInfo
} from '../../../shared/types'
import PageHeader from './PageHeader'
import IconButton from './IconButton'

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
const EQ_PRESETS = ['flat', 'bass', 'treble', 'rock', 'vocal'] as const

const WEBSITE_URL = 'https://balnaimi.github.io/Soundbox/'
const SOURCE_URL = 'https://github.com/balnaimi/Soundbox'
const LICENSE_URL = 'https://github.com/balnaimi/Soundbox/blob/main/LICENSE'
const PROFILE_URL = 'https://github.com/balnaimi'

interface Props {
  state: AppState
  playbackRate: number
  eqPreset: string
  onChooseBaseDir: () => void
  onChooseLikeDir: () => void
  onChooseDislikeDir: () => void
  onOpenFolder: (path: string) => void
  onChangeLanguage: (language: Language) => void
  onChangeTheme: (theme: ThemePreference) => void
  onRateChange: (rate: number) => void
  onEqChange: (preset: string) => void
  onManageCollections: () => void
  onBackup: () => void
  onRestore: () => void
  onExportM3uLiked: () => void
  onExportM3uDisliked: () => void
  onMoveLiked: () => void
  onMoveDisliked: () => void
  onOpenGuide: () => void
  onOpenExternal: (url: string) => void
  notify: (message: string, kind?: 'ok' | 'error') => void
}

interface CardProps {
  icon: ReactNode
  title: string
  description: string
  children: ReactNode
}

function SettingsCard({ icon, title, description, children }: CardProps) {
  return (
    <section className="settings-card">
      <header className="settings-card-head">
        <span className="settings-card-icon">{icon}</span>
        <div>
          <h2 className="settings-card-title">{title}</h2>
          <p className="settings-card-desc">{description}</p>
        </div>
      </header>
      <div className="settings-card-body">{children}</div>
    </section>
  )
}

interface FolderRowProps {
  path: string
  placeholder: string
  chooseLabel: string
  openLabel: string
  onChoose: () => void
  onOpen: (path: string) => void
}

function FolderRow({ path, placeholder, chooseLabel, openLabel, onChoose, onOpen }: FolderRowProps) {
  return (
    <div className={`folder-row ${path ? '' : 'is-empty'}`}>
      <span className="folder-row-icon">
        <FolderOpen size={16} />
      </span>
      <span className="folder-row-path path-text" title={path}>
        {path || placeholder}
      </span>
      <button type="button" className="btn btn--soft btn--sm" onClick={onChoose}>
        {chooseLabel}
      </button>
      {path && (
        <IconButton label={openLabel} onClick={() => onOpen(path)}>
          <ExternalLink size={16} />
        </IconButton>
      )}
    </div>
  )
}

export default function SettingsView({
  state,
  playbackRate,
  eqPreset,
  onChooseBaseDir,
  onChooseLikeDir,
  onChooseDislikeDir,
  onOpenFolder,
  onChangeLanguage,
  onChangeTheme,
  onRateChange,
  onEqChange,
  onManageCollections,
  onBackup,
  onRestore,
  onExportM3uLiked,
  onExportM3uDisliked,
  onMoveLiked,
  onMoveDisliked,
  onOpenGuide,
  onOpenExternal,
  notify
}: Props) {
  const { t } = useTranslation()
  const { settings } = state
  const [logPath, setLogPath] = useState('')
  const [checking, setChecking] = useState(false)
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const [checkFailed, setCheckFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.api
      .logPath()
      .then((value) => {
        if (!cancelled) setLogPath(value)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const openLogs = (): void => {
    window.api
      .openLogFolder()
      .then((value) => setLogPath(value))
      .catch(() => notify(t('errors.generic'), 'error'))
  }

  const copyLogPath = async (): Promise<void> => {
    const value = logPath || (await window.api.logPath())
    setLogPath(value)
    await window.api.writeClipboard(value)
    notify(t('settings.logPathCopied'))
  }

  const checkUpdates = async (): Promise<void> => {
    setChecking(true)
    setCheckFailed(false)
    try {
      const info = await window.api.checkForUpdates()
      setUpdate(info)
      setCheckFailed(info.failed === true)
    } catch {
      setCheckFailed(true)
    } finally {
      setChecking(false)
    }
  }

  const manageCollections = (): void => onManageCollections()

  return (
    <div className="view">
      <PageHeader
        eyebrow={t('settings.eyebrow')}
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
      />

      <div className="settings-columns">
        <div className="settings-column">
          <SettingsCard
            icon={<LibraryBig size={18} />}
            title={t('settings.libraryTitle')}
            description={t('settings.libraryDesc')}
          >
            <FolderRow
              path={settings.baseDir}
              placeholder={t('settings.libraryNotSet')}
              chooseLabel={settings.baseDir ? t('common.change') : t('common.choose')}
              openLabel={t('common.openFolder')}
              onChoose={onChooseBaseDir}
              onOpen={onOpenFolder}
            />
          </SettingsCard>

          <SettingsCard
            icon={<FolderSync size={18} />}
            title={t('settings.destinationsTitle')}
            description={t('settings.destinationsDesc')}
          >
            <div className="settings-subsection">
              <span className="settings-sublabel">{t('settings.likeLabel')}</span>
              <FolderRow
                path={settings.likeDir}
                placeholder={t('settings.likeNotSet')}
                chooseLabel={settings.likeDir ? t('common.change') : t('common.choose')}
                openLabel={t('common.openFolder')}
                onChoose={onChooseLikeDir}
                onOpen={onOpenFolder}
              />
            </div>
            <div className="settings-subsection">
              <span className="settings-sublabel">{t('settings.dislikeLabel')}</span>
              <FolderRow
                path={settings.dislikeDir}
                placeholder={t('settings.dislikeNotSet')}
                chooseLabel={settings.dislikeDir ? t('common.change') : t('common.choose')}
                openLabel={t('common.openFolder')}
                onChoose={onChooseDislikeDir}
                onOpen={onOpenFolder}
              />
            </div>
          </SettingsCard>

          <SettingsCard
            icon={<Layers3 size={18} />}
            title={t('settings.collectionsTitle')}
            description={t('settings.collectionsDesc')}
          >
            <button type="button" className="btn btn--soft" onClick={manageCollections}>
              <Layers3 size={16} />
              {t('settings.manageCollections')}
            </button>
          </SettingsCard>

          <SettingsCard
            icon={<FolderInput size={18} />}
            title={t('settings.moveTitle')}
            description={t('settings.moveDesc')}
          >
            <div className="button-row">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={state.likedTracks.length === 0}
                onClick={onMoveLiked}
              >
                <Archive size={15} />
                {t('settings.moveLiked')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={state.dislikedTracks.length === 0}
                onClick={onMoveDisliked}
              >
                <Archive size={15} />
                {t('settings.moveDisliked')}
              </button>
            </div>
          </SettingsCard>

          <SettingsCard
            icon={<Wrench size={18} />}
            title={t('settings.diagnosticsTitle')}
            description={t('settings.diagnosticsDesc')}
          >
            {logPath && <code className="log-path path-text">{logPath}</code>}
            <div className="button-row">
              <button type="button" className="btn btn--ghost btn--sm" onClick={openLogs}>
                <FolderOpen size={15} />
                {t('settings.openLogs')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void copyLogPath().catch(() => notify(t('errors.generic'), 'error'))}
              >
                <Code2 size={15} />
                {t('settings.copyLogPath')}
              </button>
            </div>
          </SettingsCard>
        </div>

        <div className="settings-column">
          <SettingsCard
            icon={<Palette size={18} />}
            title={t('settings.appearanceTitle')}
            description={t('settings.appearanceDesc')}
          >
            <div className="settings-field">
              <span className="settings-sublabel">{t('settings.themeLabel')}</span>
              <div className="segmented" role="group" aria-label={t('settings.themeLabel')}>
                {(['system', 'light', 'dark'] as const).map((theme) => (
                  <button
                    type="button"
                    key={theme}
                    className={settings.theme === theme ? 'is-active' : ''}
                    aria-pressed={settings.theme === theme}
                    onClick={() => onChangeTheme(theme)}
                  >
                    {t(`theme.${theme}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="settings-field">
              <span className="settings-sublabel">{t('settings.languageLabel')}</span>
              <div className="segmented" role="group" aria-label={t('settings.languageLabel')}>
                <button
                  type="button"
                  className={settings.language === 'en' ? 'is-active' : ''}
                  aria-pressed={settings.language === 'en'}
                  onClick={() => onChangeLanguage('en')}
                >
                  {t('languages.english')}
                </button>
                <button
                  type="button"
                  className={settings.language === 'ar' ? 'is-active' : ''}
                  aria-pressed={settings.language === 'ar'}
                  onClick={() => onChangeLanguage('ar')}
                >
                  {t('languages.arabic')}
                </button>
              </div>
            </div>
            <p className="settings-hint">{t('settings.languageDesc')}</p>
          </SettingsCard>

          <SettingsCard
            icon={<SlidersHorizontal size={18} />}
            title={t('settings.playbackTitle')}
            description={t('settings.playbackDesc')}
          >
            <div className="settings-field">
              <span className="settings-sublabel">{t('settings.speedLabel')}</span>
              <div className="settings-chips">
                {RATES.map((rate) => (
                  <button
                    type="button"
                    key={rate}
                    className={`mini-chip ${Math.abs(playbackRate - rate) < 0.01 ? 'is-active' : ''}`}
                    aria-pressed={Math.abs(playbackRate - rate) < 0.01}
                    onClick={() => onRateChange(rate)}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            </div>
            <div className="settings-field">
              <span className="settings-sublabel">{t('settings.equalizerLabel')}</span>
              <div className="settings-chips">
                {EQ_PRESETS.map((preset) => (
                  <button
                    type="button"
                    key={preset}
                    className={`mini-chip ${eqPreset === preset ? 'is-active' : ''}`}
                    aria-pressed={eqPreset === preset}
                    onClick={() => onEqChange(preset)}
                  >
                    {t(`eq.${preset}`)}
                  </button>
                ))}
              </div>
            </div>
          </SettingsCard>

          <SettingsCard
            icon={<Database size={18} />}
            title={t('settings.dataTitle')}
            description={t('settings.dataDesc')}
          >
            <div className="button-row">
              <button type="button" className="btn btn--ghost btn--sm" onClick={onBackup}>
                <Archive size={15} />
                {t('settings.backup')}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onRestore}>
                <RefreshCw size={15} />
                {t('settings.restore')}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onExportM3uLiked}>
                {t('settings.exportLikedM3u')}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onExportM3uDisliked}>
                {t('settings.exportDislikedM3u')}
              </button>
            </div>
          </SettingsCard>

          <SettingsCard
            icon={<RefreshCw size={18} />}
            title={t('settings.updateTitle')}
            description={t('settings.updateDesc')}
          >
            <div className="update-box">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                disabled={checking}
                onClick={() => void checkUpdates()}
              >
                <RefreshCw size={15} className={checking ? 'spin' : ''} />
                {checking ? t('settings.checkingUpdates') : t('settings.checkUpdates')}
              </button>
              {checkFailed && (
                <p className="settings-message settings-message--error">
                  {t('settings.updatesFailed')}
                </p>
              )}
              {!checkFailed && update && (
                <div className="settings-message">
                  <p>
                    {update.hasUpdate
                      ? t('settings.updateAvailable', { version: update.latestVersion })
                      : t('settings.upToDate')}
                  </p>
                  {update.hasUpdate && (
                    <div className="button-row">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={!update.url}
                        onClick={() => onOpenExternal(update.url)}
                      >
                        {t('settings.downloadUpdate')}
                      </button>
                      {update.sourceUrl && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onOpenExternal(update.sourceUrl)}
                        >
                          {t('settings.viewRelease')}
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </SettingsCard>

          <SettingsCard
            icon={<Info size={18} />}
            title={t('settings.aboutTitle')}
            description={t('settings.aboutDesc')}
          >
            <div className="about-links">
              <button type="button" className="about-link" onClick={onOpenGuide}>
                <BookOpen size={16} />
                <span>{t('settings.guide')}</span>
                <ArrowRight size={14} className="about-link-arrow" />
              </button>
              <button type="button" className="about-link" onClick={() => onOpenExternal(WEBSITE_URL)}>
                <Globe size={16} />
                <span>{t('settings.website')}</span>
                <ExternalLink size={14} />
              </button>
              <button type="button" className="about-link" onClick={() => onOpenExternal(SOURCE_URL)}>
                <Code2 size={16} />
                <span>{t('settings.source')}</span>
                <ExternalLink size={14} />
              </button>
              <button type="button" className="about-link" onClick={() => onOpenExternal(LICENSE_URL)}>
                <Archive size={16} />
                <span>{t('settings.license')}</span>
                <ExternalLink size={14} />
              </button>
            </div>
            <p className="about-meta">
              {t('settings.version', { version: state.version })} ·{' '}
              <button type="button" className="text-link" onClick={() => onOpenExternal(PROFILE_URL)}>
                {t('settings.madeBy')}
              </button>
            </p>
          </SettingsCard>
        </div>
      </div>
    </div>
  )
}
