import { useEffect, useRef, useState } from 'react'

// Eases a displayed number toward `target` so price changes "roll" like a pump display.
export function useAnimatedNumber(target: number, durationMs = 450) {
  const [value, setValue] = useState(target)
  const current = useRef(target)

  useEffect(() => {
    const from = current.current
    const start = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - progress, 3)
      current.current = from + (target - from) * eased
      setValue(current.current)
      if (progress < 1) raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, durationMs])

  return value
}
