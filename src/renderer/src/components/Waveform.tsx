import { useEffect, useRef } from 'react'

interface Props {
  peaks: number[] | null
  progress: number
  className?: string
}

/**
 * Seek-bar waveform. The played portion uses the stronger ink, the rest uses
 * the border color; both colors come from the current theme's CSS variables.
 */
export default function Waveform({ peaks, progress, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !peaks || peaks.length === 0) return

    const draw = (): void => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const cs = getComputedStyle(document.documentElement)
      const played = cs.getPropertyValue('--ink-2').trim() || '#4c5459'
      const rest = cs.getPropertyValue('--line-strong').trim() || '#c9c2b2'
      const dpr = window.devicePixelRatio || 1
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (width === 0 || height === 0) return
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const barWidth = width / peaks.length
      const gap = barWidth > 4 ? Math.max(1, barWidth * 0.35) : 0
      const mid = height / 2
      const drawBars = (color: string): void => {
        ctx.fillStyle = color
        for (let i = 0; i < peaks.length; i++) {
          const h = Math.max(2, peaks[i] * height * 0.92)
          ctx.beginPath()
          ctx.rect(i * barWidth, mid - h / 2, Math.max(1, barWidth - gap), h)
          ctx.fill()
        }
      }

      drawBars(rest)
      const clip = Math.max(0, Math.min(1, progress)) * width
      if (clip > 0) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, clip, height)
        ctx.clip()
        drawBars(played)
        ctx.restore()
      }
    }

    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    const mutations = new MutationObserver(draw)
    mutations.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'dir'] })
    return () => {
      observer.disconnect()
      mutations.disconnect()
    }
  }, [peaks, progress])

  return <canvas ref={canvasRef} className={className || 'waveform'} aria-hidden="true" />
}
