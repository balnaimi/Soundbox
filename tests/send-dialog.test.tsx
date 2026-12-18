// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import SendDialog from '../src/renderer/src/components/SendDialog'
import type { CollectionSummary, Track } from '../src/shared/types'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars?.name !== undefined
        ? `${key}:${String(vars.name)}`
        : vars?.count !== undefined
          ? `${key}:${String(vars.count)}`
          : key
  })
}))

afterEach(cleanup)

const track: Track = {
  id: '/music/song.mp3',
  path: '/music/song.mp3',
  name: 'song',
  fileName: 'song.mp3',
  relativePath: 'song.mp3',
  folderName: 'music',
  baseDir: '/music',
  ext: '.mp3',
  size: 1,
  duration: 12,
  mtime: 1,
  tags: { title: 'Song title', artist: 'Artist' }
}

const collections: CollectionSummary[] = [
  { id: 'trip', name: 'Trip', path: '/out/trip', createdAt: 1, count: 0, lastCopiedAt: null },
  { id: 'focus', name: 'Focus', path: '/out/focus', createdAt: 1, count: 2, lastCopiedAt: 2 }
]

describe('SendDialog', () => {
  it('sends to every selected collection in one action', () => {
    const onSend = vi.fn()
    render(
      <SendDialog
        tracks={[track]}
        collections={collections}
        onClose={vi.fn()}
        onSend={onSend}
        onNewCollection={vi.fn()}
      />
    )

    const action = screen.getByRole('button', { name: 'send.selectPrompt' })
    expect(action).toBeDisabled()

    const trip = screen.getByRole('button', { name: 'send.chooseCollection:Trip' })
    const focus = screen.getByRole('button', { name: 'send.chooseCollection:Focus' })
    fireEvent.click(trip)
    fireEvent.click(focus)
    expect(trip).toHaveAttribute('aria-pressed', 'true')
    expect(focus).toHaveAttribute('aria-pressed', 'true')

    const multiAction = screen.getByRole('button', { name: 'send.actionMany:2' })
    fireEvent.click(multiAction)
    expect(onSend).toHaveBeenCalledWith(['trip', 'focus'])
  })

  it('can unselect a collection again', () => {
    render(
      <SendDialog
        tracks={[track]}
        collections={collections}
        onClose={vi.fn()}
        onSend={vi.fn()}
        onNewCollection={vi.fn()}
      />
    )

    const trip = screen.getByRole('button', { name: 'send.chooseCollection:Trip' })
    fireEvent.click(trip)
    expect(trip).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(trip)
    expect(trip).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'send.selectPrompt' })).toBeDisabled()
  })
})
