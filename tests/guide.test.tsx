// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import GuideView from '../src/renderer/src/components/GuideView'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key })
}))

const sectionIds = [
  'guide-start',
  'guide-library',
  'guide-playback',
  'guide-rating',
  'guide-collections',
  'guide-find',
  'guide-data',
  'guide-shortcuts',
  'guide-help'
]

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(cleanup)

describe('GuideView', () => {
  it('renders every guide section and opens the related pages', () => {
    const onNavigate = vi.fn()
    const { container } = render(
      <div className="view-scroll">
        <GuideView onNavigate={onNavigate} />
      </div>
    )

    for (const id of sectionIds) {
      expect(container.querySelector(`#${id}`)).not.toBeNull()
    }

    fireEvent.click(screen.getByRole('button', { name: 'guide.actions.openLibrary' }))
    expect(onNavigate).toHaveBeenCalledWith('library')

    fireEvent.click(screen.getAllByRole('button', { name: 'guide.actions.openCollections' })[0])
    expect(onNavigate).toHaveBeenCalledWith('collections')

    fireEvent.click(screen.getByRole('button', { name: 'guide.actions.openSettings' }))
    expect(onNavigate).toHaveBeenCalledWith('settings')
  })

  it('scrolls to the section chosen in the table of contents', () => {
    render(
      <div className="view-scroll">
        <GuideView onNavigate={vi.fn()} />
      </div>
    )
    const target = document.getElementById('guide-help') as HTMLElement
    const scroll = vi.spyOn(target, 'scrollIntoView')

    fireEvent.click(screen.getByRole('button', { name: 'guide.help.title' }))

    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
  })
})
