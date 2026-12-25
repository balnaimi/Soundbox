import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  BookOpen,
  Database,
  Heart,
  Keyboard,
  Layers3,
  LibraryBig,
  LifeBuoy,
  Play,
  Search,
  type LucideIcon
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import PageHeader from './PageHeader'

type GuideTarget = 'library' | 'collections' | 'settings'

interface Props {
  onNavigate: (page: GuideTarget) => void
}

const SECTION_IDS = [
  'guide-start',
  'guide-library',
  'guide-playback',
  'guide-rating',
  'guide-collections',
  'guide-find',
  'guide-data',
  'guide-shortcuts',
  'guide-help'
] as const

type GuideSectionId = (typeof SECTION_IDS)[number]

interface GuideCardProps {
  id: GuideSectionId
  icon: LucideIcon
  title: string
  lead: string
  children: ReactNode
  actions?: ReactNode
  emphasis?: boolean
}

function GuideCard({
  id,
  icon: Icon,
  title,
  lead,
  children,
  actions,
  emphasis = false
}: GuideCardProps) {
  return (
    <section
      id={id}
      className={`guide-card ${emphasis ? 'guide-card--start' : ''}`}
      aria-labelledby={`${id}-title`}
    >
      <header className="guide-card-head">
        <span className="guide-card-icon" aria-hidden="true">
          <Icon size={20} strokeWidth={1.8} />
        </span>
        <div>
          <h2 id={`${id}-title`} className="guide-card-title">
            {title}
          </h2>
          <p className="guide-card-lead">{lead}</p>
        </div>
      </header>
      {children}
      {actions && <div className="guide-actions">{actions}</div>}
    </section>
  )
}

function GuideList({ items }: { items: string[] }) {
  return (
    <ul className="guide-list">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  )
}

export default function GuideView({ onNavigate }: Props) {
  const { t } = useTranslation()
  const viewRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<GuideSectionId>('guide-start')

  const toc: Array<{ id: GuideSectionId; label: string; icon: LucideIcon }> = [
    { id: 'guide-start', label: t('guide.quick.title'), icon: BookOpen },
    { id: 'guide-library', label: t('guide.library.title'), icon: LibraryBig },
    { id: 'guide-playback', label: t('guide.playback.title'), icon: Play },
    { id: 'guide-rating', label: t('guide.rating.title'), icon: Heart },
    { id: 'guide-collections', label: t('guide.collections.title'), icon: Layers3 },
    { id: 'guide-find', label: t('guide.find.title'), icon: Search },
    { id: 'guide-data', label: t('guide.data.title'), icon: Database },
    { id: 'guide-shortcuts', label: t('guide.shortcuts.title'), icon: Keyboard },
    { id: 'guide-help', label: t('guide.help.title'), icon: LifeBuoy }
  ]

  const shortcuts = [
    { keys: ['Space'], label: t('guide.shortcuts.play') },
    { keys: ['←', '→'], label: t('guide.shortcuts.seek') },
    { keys: ['N', 'P'], label: t('guide.shortcuts.next') },
    { keys: ['L', 'D'], label: t('guide.shortcuts.rate') },
    { keys: ['S'], label: t('guide.shortcuts.copy') },
    { keys: ['F1', '?'], label: t('guide.shortcuts.guide') },
    { keys: ['Esc'], label: t('guide.shortcuts.close') }
  ]

  useEffect(() => {
    const scroller = viewRef.current?.closest('.view-scroll') as HTMLElement | null
    if (!scroller) return
    const update = (): void => {
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8) {
        setActive(SECTION_IDS[SECTION_IDS.length - 1])
        return
      }
      const threshold = scroller.getBoundingClientRect().top + 96
      let current: GuideSectionId = SECTION_IDS[0]
      for (const id of SECTION_IDS) {
        const section = document.getElementById(id)
        if (section && section.getBoundingClientRect().top <= threshold) current = id
      }
      setActive(current)
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      scroller.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const scrollTo = (id: GuideSectionId): void => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="view guide-view" ref={viewRef}>
      <PageHeader
        eyebrow={t('guide.eyebrow')}
        title={t('guide.title')}
        subtitle={t('guide.subtitle')}
      />

      <div className="guide-layout">
        <nav className="guide-toc" aria-label={t('guide.tocLabel')}>
          <span className="guide-toc-title">{t('guide.tocLabel')}</span>
          {toc.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`guide-toc-item ${active === item.id ? 'is-active' : ''}`}
              aria-current={active === item.id ? 'location' : undefined}
              onClick={() => scrollTo(item.id)}
            >
              <item.icon size={15} strokeWidth={1.8} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="guide-content">
          <GuideCard
            id="guide-start"
            icon={BookOpen}
            title={t('guide.quick.title')}
            lead={t('guide.quick.lead')}
            emphasis
            actions={
              <>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => onNavigate('library')}
                >
                  {t('guide.actions.openLibrary')}
                </button>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => onNavigate('collections')}
                >
                  {t('guide.actions.openCollections')}
                </button>
              </>
            }
          >
            <ol className="guide-steps">
              <li>{t('guide.quick.step1')}</li>
              <li>{t('guide.quick.step2')}</li>
              <li>{t('guide.quick.step3')}</li>
            </ol>
            <p className="guide-note">{t('guide.quick.tip')}</p>
          </GuideCard>

          <GuideCard
            id="guide-library"
            icon={LibraryBig}
            title={t('guide.library.title')}
            lead={t('guide.library.lead')}
          >
            <GuideList
              items={[
                t('guide.library.changeFolder'),
                t('guide.library.formats'),
                t('guide.library.rows'),
                t('guide.library.bulk'),
                t('guide.library.excluded'),
                t('guide.library.loading')
              ]}
            />
          </GuideCard>

          <GuideCard
            id="guide-playback"
            icon={Play}
            title={t('guide.playback.title')}
            lead={t('guide.playback.lead')}
          >
            <GuideList
              items={[
                t('guide.playback.start'),
                t('guide.playback.controls'),
                t('guide.playback.queue'),
                t('guide.playback.resume'),
                t('guide.playback.mediaKeys')
              ]}
            />
          </GuideCard>

          <GuideCard
            id="guide-rating"
            icon={Heart}
            title={t('guide.rating.title')}
            lead={t('guide.rating.lead')}
          >
            <GuideList
              items={[
                t('guide.rating.folders'),
                t('guide.rating.safety'),
                t('guide.rating.remove'),
                t('guide.rating.pages'),
                t('guide.rating.undo')
              ]}
            />
            <p className="guide-note">{t('guide.rating.tip')}</p>
          </GuideCard>

          <GuideCard
            id="guide-collections"
            icon={Layers3}
            title={t('guide.collections.title')}
            lead={t('guide.collections.lead')}
            actions={
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => onNavigate('collections')}
              >
                {t('guide.actions.openCollections')}
              </button>
            }
          >
            <GuideList
              items={[
                t('guide.collections.create'),
                t('guide.collections.send'),
                t('guide.collections.dialog'),
                t('guide.collections.history'),
                t('guide.collections.undo'),
                t('guide.collections.safety')
              ]}
            />
          </GuideCard>

          <GuideCard
            id="guide-find"
            icon={Search}
            title={t('guide.find.title')}
            lead={t('guide.find.lead')}
          >
            <GuideList
              items={[
                t('guide.find.search'),
                t('guide.find.sort'),
                t('guide.find.ratings'),
                t('guide.find.duplicates'),
                t('guide.find.playlists')
              ]}
            />
          </GuideCard>

          <GuideCard
            id="guide-data"
            icon={Database}
            title={t('guide.data.title')}
            lead={t('guide.data.lead')}
            actions={
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => onNavigate('settings')}
              >
                {t('guide.actions.openSettings')}
              </button>
            }
          >
            <GuideList
              items={[
                t('guide.data.folders'),
                t('guide.data.appearance'),
                t('guide.data.playback'),
                t('guide.data.backup'),
                t('guide.data.updates'),
                t('guide.data.move'),
                t('guide.data.diagnostics'),
                t('guide.data.location')
              ]}
            />
          </GuideCard>

          <GuideCard
            id="guide-shortcuts"
            icon={Keyboard}
            title={t('guide.shortcuts.title')}
            lead={t('guide.shortcuts.lead')}
          >
            <div className="guide-shortcut-list">
              {shortcuts.map((shortcut) => (
                <div className="guide-shortcut" key={shortcut.label}>
                  <span className="guide-keys">
                    {shortcut.keys.map((key) => (
                      <kbd className="guide-kbd" key={key}>
                        {key}
                      </kbd>
                    ))}
                  </span>
                  <span className="guide-shortcut-label">{shortcut.label}</span>
                </div>
              ))}
            </div>
          </GuideCard>

          <GuideCard
            id="guide-help"
            icon={LifeBuoy}
            title={t('guide.help.title')}
            lead={t('guide.help.lead')}
          >
            <GuideList
              items={[
                t('guide.help.missing'),
                t('guide.help.conflict'),
                t('guide.help.noUndo'),
                t('guide.help.cover'),
                t('guide.help.missingFolder'),
                t('guide.help.offline'),
                t('guide.help.more')
              ]}
            />
          </GuideCard>
        </div>
      </div>
    </div>
  )
}
