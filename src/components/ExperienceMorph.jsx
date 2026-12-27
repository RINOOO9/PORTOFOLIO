import { useEffect, useRef, useState } from 'react'

// Partikel di sampingnya berubah bentuk mengikuti pekerjaan yang sedang dibaca
// (bentuknya di SHAPES pada three/morphScene.js; urutannya sama dengan `jobs`).
// Teksnya selalu ada di halaman; tanpa 3D hanya partikelnya yang hilang.
const ExperienceMorph = ({ jobs }) => {
  const stageRef = useRef(null)
  const itemsRef = useRef([])
  const [status, setStatus] = useState('loading') // loading | ready | plain
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (navigator.connection?.saveData) {
      setStatus('plain')
      return
    }
    const stage = stageRef.current
    let cancelled = false
    let canvas
    let scene
    let frame = null

    const measure = () => {
      frame = null
      const vh = window.innerHeight
      const small = window.innerWidth <= 768
      const tops = itemsRef.current.map((el) => el.getBoundingClientRect().top)
      const current = Math.max(0, tops.findLastIndex((top) => top < vh * (small ? 0.72 : 0.45)))
      setActive(current)
      scene?.show(current, tops[0] < vh * 0.7)
    }
    const onScroll = () => {
      frame ??= requestAnimationFrame(measure)
    }

    const showPlain = () => {
      scene?.dispose()
      scene = null
      canvas?.remove()
      if (!cancelled) setStatus('plain')
    }
    const nearby = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return
        nearby.disconnect()
        try {
          const { createMorph } = await import('../three/morphScene')
          if (cancelled) return
          canvas = document.createElement('canvas')
          stage.appendChild(canvas)
          scene = createMorph(canvas, stage, showPlain)
          measure()
          setStatus('ready')
        } catch (error) {
          console.warn('Partikel 3D tidak bisa dimuat:', error)
          showPlain()
        }
      },
      { rootMargin: '900px 0px' }
    )
    nearby.observe(stage)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)

    return () => {
      cancelled = true
      nearby.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      scene?.dispose()
      canvas?.remove()
    }
  }, [])

  return (
    <div className={`mission mission--${status}`}>
      <div className="mission__stage" ref={stageRef} aria-hidden="true" />
      <ol className="mission__list">
        {jobs.map(({ role, company, period, description }, i) => (
          <li
            key={company}
            ref={(el) => {
              itemsRef.current[i] = el
            }}
            className={`mission__item ${active === i ? 'is-active' : ''}`}
          >
            <span className="mission__period">{period}</span>
            <h3 className="mission__role">{role}</h3>
            <p className="mission__company">{company}</p>
            <p className="mission__description">{description}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default ExperienceMorph
