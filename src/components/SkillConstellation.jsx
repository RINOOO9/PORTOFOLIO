import { useEffect, useRef, useState } from 'react'
import { FaCode, FaFigma, FaMicrosoft, FaPython, FaReact } from 'react-icons/fa6'
import { MdDesignServices } from 'react-icons/md'
import { SiSpringboot } from 'react-icons/si'

// Urutannya mengikuti titik huruf R (lihat STARS di constellationScene.js):
// kaki kiri, tengah kiri, kiri atas, kanan atas, lengkung kanan, lengkung bawah, kaki kanan.
const skills = [
  { name: 'Ms. Office', icon: FaMicrosoft },
  { name: 'Python', icon: FaPython },
  { name: 'Figma', icon: FaFigma },
  { name: 'UI/UX Design', icon: MdDesignServices },
  { name: 'FrontEnd Dev', icon: FaCode },
  { name: 'React', icon: FaReact },
  { name: 'Spring Boot', icon: SiSpringboot },
]
const LEFT_COUNT = 3

// Skill sebagai rasi bintang 3D: bisa diputar, bintangnya bisa disorot/diketuk.
// Kalau 3D tidak tersedia, skill tampil sebagai daftar biasa.
const SkillConstellation = () => {
  const hostRef = useRef(null)
  const labelsRef = useRef([])
  const sceneRef = useRef(null)
  const [status, setStatus] = useState('loading') // loading | ready | plain
  const [hovered, setHovered] = useState(-1)
  const [selected, setSelected] = useState(-1)
  const active = hovered >= 0 ? hovered : selected

  useEffect(() => {
    if (navigator.connection?.saveData) {
      setStatus('plain')
      return
    }
    const host = hostRef.current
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
          const [{ createConstellation }] = await Promise.all([
            import('../three/constellationScene'),
            document.fonts.ready, // lebar nama skill diukur dari font yang benar
          ])
          if (cancelled) return
          canvas = document.createElement('canvas')
          canvas.setAttribute('aria-hidden', 'true')
          host.prepend(canvas)
          // Dipasang sekarang (bukan menunggu render) supaya lebar nama skill diukur dengan gaya akhirnya
          host.classList.add('constellation--ready')
          sceneRef.current = createConstellation(canvas, host, labelsRef.current, showPlain)
          setStatus('ready')
        } catch (error) {
          console.warn('Rasi bintang 3D tidak bisa dimuat:', error)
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

  useEffect(() => {
    sceneRef.current?.highlight(active)
  }, [active, status])

  return (
    <div ref={hostRef} className={`constellation constellation--${status}`}>
      <ul className="constellation__list" aria-label="Skills">
        {skills.map(({ name, icon: Icon }, i) => (
          <li key={name}>
            <button
              type="button"
              ref={(el) => {
                labelsRef.current[i] = el
              }}
              className={`constellation__skill ${i < LEFT_COUNT ? 'constellation__skill--left' : ''} ${active === i ? 'is-active' : ''}`}
              aria-pressed={selected === i}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(i)}
              onPointerLeave={() => setHovered(-1)}
              onClick={() => setSelected((current) => (current === i ? -1 : i))}
            >
              <Icon aria-hidden="true" />
              {name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default SkillConstellation
