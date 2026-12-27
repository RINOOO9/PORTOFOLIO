import { useEffect, useId, useRef, useState } from 'react'
import { animate } from 'framer-motion'

const R = 46
const REPEAT_MS = 5000 // jeda antar animasi bulan
const CRATERS = [
  [-16, -14, 10], [12, -22, 6], [20, 6, 11], [-8, 14, 7], [-26, 10, 5], [6, 30, 6], [2, -4, 4], [28, -14, 4], [-14, 32, 4],
]

// Bagian bulan yang terang: tepi kanan + garis batas gelap-terang yang melengkung
const litPath = (phase) =>
  `M0 ${-R}A${R} ${R} 0 0 1 0 ${R}A${Math.abs(1 - 2 * phase) * R} ${R} 0 0 ${phase < 0.5 ? 0 : 1} 0 ${-R}Z`

// `cycle`: 0 = belum terlihat, 1 = pertama kali terisi, seterusnya = padam lalu terisi lagi
const Moon = ({ phase, delay, full, cycle }) => {
  const id = useId()
  const pathRef = useRef(null)

  useEffect(() => {
    const path = pathRef.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      path.setAttribute('d', litPath(phase))
      return
    }
    if (!cycle) return
    const first = cycle === 1
    const moving = animate(0, 1, {
      duration: first ? 1.6 : 2.8,
      delay,
      ease: first ? 'easeInOut' : 'linear',
      onUpdate: (t) => {
        const light = first ? t : (1 + Math.cos(t * Math.PI * 2)) / 2 // terang -> gelap -> terang
        path.setAttribute('d', litPath(0.01 + (phase - 0.01) * light))
      },
    })
    return () => moving.stop()
  }, [phase, delay, cycle])

  return (
    <svg className={`moon ${full ? 'moon--full' : ''}`} viewBox="-60 -60 120 120" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}light`} cx="0.6" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#d9d9de" />
          <stop offset="1" stopColor="#a4a4ad" />
        </radialGradient>
        <clipPath id={`${id}lit`}>
          <path ref={pathRef} d={litPath(0.01)} />
        </clipPath>
      </defs>
      <circle className="moon__dark" r={R} />
      <g clipPath={`url(#${id}lit)`}>
        <circle r={R} fill={`url(#${id}light)`} />
        {CRATERS.map(([x, y, r]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={r} className="moon__crater" />
        ))}
      </g>
      {full && <circle className="moon__rim" r={R + 5} />}
    </svg>
  )
}

// Organisasi sebagai fase bulan, dari yang paling awal sampai yang masih berjalan (purnama)
const MoonPhases = ({ items }) => {
  const listRef = useRef(null)
  const [cycle, setCycle] = useState(0)

  // Berulang selama terlihat; berhenti saat pengunjung sudah lewat
  useEffect(() => {
    let timer
    const next = () => {
      if (!document.hidden) setCycle((current) => current + 1)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearInterval(timer)
        if (!entry.isIntersecting) return
        next()
        timer = setInterval(next, REPEAT_MS)
      },
      { threshold: 0.2 }
    )
    observer.observe(listRef.current)
    return () => {
      observer.disconnect()
      clearInterval(timer)
    }
  }, [])

  return (
    <ol className="phases" ref={listRef}>
      {items.map(({ id, role, organization, period, description, live }, i) => (
        <li key={id} className="phases__item">
          <div className="phases__moon">
            <Moon phase={live ? 1 : 0.2 + (i * 0.56) / Math.max(1, items.length - 2)} delay={i * 0.25} full={live} cycle={cycle} />
          </div>
          <div className="phases__text">
            <span className={`phases__period ${live ? 'phases__period--live' : ''}`}>{period}</span>
            <h3 className="phases__org">{organization}</h3>
            <p className="phases__role">{role}</p>
            <p className="phases__desc">{description}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

export default MoonPhases
