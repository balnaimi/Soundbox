import { useEffect, useRef } from 'react'

interface Props {
  analyser: AnalyserNode | null
  barCount?: number
  className?: string
}

/** Canvas spectrum visualiser. It fills its parent and follows the theme. */
export default function Visualizer({ analyser, barCount = 64, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !analyser) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const cs = getComputedStyle(document.documentElement)
    const low = cs.getPropertyValue('--cool').trim() || '#5c79ff'
    const high = cs.getPropertyValue('--accent').trim() || '#c9f560'
    const data = new Uint8Array(analyser.frequencyBinCount)
    let raf = 0

    const draw = (): void => {
      raf = requestAnimationFrame(draw)
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (w === 0 || h === 0) return
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      analyser.getByteFrequencyData(data)

      const count = Math.min(barCount, data.length)
      const gap = w / count > 9 ? 4 : 2
      const bw = (w - gap * (count - 1)) / count
      const gradient = ctx.createLinearGradient(0, h, 0, 0)
      gradient.addColorStop(0, low)
      gradient.addColorStop(0.55, high)
      gradient.addColorStop(1, high)
      ctx.fillStyle = gradient

      for (let i = 0; i < count; i++) {
        const value = data[i] / 255
        const bh = Math.max(3, value * h)
        const x = i * (bw + gap)
        ctx.beginPath()
        ctx.roundRect(x, h - bh, bw, bh, Math.min(7, bw / 2))
        ctx.fill()
      }
    }

    draw()
    return () => cancelAnimationFrame(raf)
  }, [analyser, barCount])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-hidden="true"
    />
  )
}
