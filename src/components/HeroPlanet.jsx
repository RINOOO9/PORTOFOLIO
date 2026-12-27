import { useEffect, useRef, useState } from 'react'

// Planet 3D di Hero. Three.js dimuat terpisah setelah halaman siap,
// jadi tidak memperlambat tampilan pertama.
const HeroPlanet = () => {
  const wrapperRef = useRef(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (navigator.connection?.saveData) return

    const wrapper = wrapperRef.current
    let cancelled = false
    let dispose
    let canvas

    const load = async () => {
      try {
        const { createPlanetScene } = await import('../three/planetScene')
        if (cancelled) return
        canvas = document.createElement('canvas')
        wrapper.appendChild(canvas)
        dispose = createPlanetScene(canvas, wrapper.parentElement)
        setReady(true)
      } catch (error) {
        // Tanpa WebGL, Hero tetap tampil normal tanpa planet
        console.warn('Planet 3D tidak bisa dimuat:', error)
        canvas?.remove()
      }
    }

    const hasIdle = 'requestIdleCallback' in window
    const id = hasIdle ? requestIdleCallback(load, { timeout: 1500 }) : setTimeout(load, 300)

    return () => {
      cancelled = true
      if (hasIdle) cancelIdleCallback(id)
      else clearTimeout(id)
      dispose?.()
      canvas?.remove()
    }
  }, [])

  return <div ref={wrapperRef} className={`hero__planet ${ready ? 'ready' : ''}`} aria-hidden="true" />
}

export default HeroPlanet
