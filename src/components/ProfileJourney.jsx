import { useEffect, useRef, useState } from 'react'

// Urutannya harus sama dengan CITIES di three/journeyScene.js
const stops = [
  { city: 'Tenggarong', period: '2020 – 2023', study: 'IPA', school: 'SMAN 2 Tenggarong' },
  { city: 'Bandung', period: '2023 – Present', study: 'S1 Informatika', school: 'Telkom University' },
]
const NOW = stops.length - 1

// Biodata sebagai perjalanan: pesawat kertas terbang antara dua kota di peta 3D.
// Tanpa 3D, petanya hilang tapi semua datanya tetap tampil.
const ProfileJourney = () => {
  const mapRef = useRef(null)
  const labelsRef = useRef([])
  const sceneRef = useRef(null)
  const [status, setStatus] = useState('loading') // loading | ready | plain
  const [active, setActive] = useState(NOW)

  useEffect(() => {
    if (navigator.connection?.saveData) {
      setStatus('plain')
      return
    }
    const host = mapRef.current
    let cancelled = false
    let canvas

    const showPlain = () => {
      sceneRef.current?.dispose()
      sceneRef.current = null
      canvas?.remove()
      if (!cancelled) setStatus('plain')
    }
    const nearby = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return
        nearby.disconnect()
        try {
          const { createJourney } = await import('../three/journeyScene')
          if (cancelled) return
          canvas = document.createElement('canvas')
          canvas.setAttribute('aria-hidden', 'true')
          host.prepend(canvas)
          sceneRef.current = createJourney(canvas, host, labelsRef.current, {
            onDepart: setActive,
            onLost: showPlain,
          })
          setActive(0)
          setStatus('ready')
        } catch (error) {
          console.warn('Peta 3D tidak bisa dimuat:', error)
          showPlain()
        }
      },
      { rootMargin: '900px 0px' }
    )
    nearby.observe(host)

    return () => {
      cancelled = true
      nearby.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
      canvas?.remove()
    }
  }, [])

  const travelTo = (i) => sceneRef.current?.travelTo(i)

  return (
    <div className={`journey journey--${status}`}>
      <p className="journey__intro">
        <strong>21</strong>
        <span>
          years old
          <b>UI/UX & Frontend Developer</b>
        </span>
      </p>

      <p className="journey__based">
        Based in <b>Bandung & Tenggarong</b>
      </p>

      <div className="journey__map" ref={mapRef} aria-hidden="true">
        {stops.map(({ city }, i) => (
          <span
            key={city}
            ref={(el) => {
              labelsRef.current[i] = el
            }}
            className={`journey__city ${active === i ? 'is-active' : ''}`}
            onClick={() => travelTo(i)}
          >
            {city}
          </span>
        ))}
      </div>

      <div className="journey__route">
        {stops.map(({ city, period, study, school }, i) => (
          <button
            key={city}
            type="button"
            className={`journey__stop ${active === i ? 'is-active' : ''}`}
            onClick={() => travelTo(i)}
          >
            <span className="journey__period">{period}</span>
            <span className="journey__study">{study}</span>
            <span className="journey__school">{school}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default ProfileJourney
