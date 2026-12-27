import { useEffect, useRef, useState } from 'react'
import ProjectLinks from './ProjectLinks'

const NEXT_MS = 6000 // ganti proyek sendiri, sampai pengunjung memilih

// Laptop 3D + ikon tiap proyek (three/laptopScene.js), dengan nama dan penjelasannya di bawah.
// Kalau 3D tidak tersedia, `onPlain` dipanggil dan Projects.jsx memakai kartu biasa.
const ProjectShowcase = ({ projects, onPlain }) => {
  const rootRef = useRef(null)
  const stageRef = useRef(null)
  const sceneRef = useRef(null)
  const [active, setActive] = useState(0)
  const [auto, setAuto] = useState(true)
  const [ready, setReady] = useState(false)

  const pick = (index) => {
    setAuto(false)
    setActive(index)
  }

  useEffect(() => {
    if (navigator.connection?.saveData) {
      onPlain()
      return
    }
    const stage = stageRef.current
    let cancelled = false
    let canvas
    const fail = () => {
      if (!cancelled) onPlain()
    }
    const nearby = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return
        nearby.disconnect()
        try {
          const { createLaptop } = await import('../three/laptopScene')
          if (cancelled) return
          canvas = document.createElement('canvas')
          stage.appendChild(canvas)
          const scene = await createLaptop({
            canvas,
            host: stage,
            projects,
            onPick: pick,
            onSwipe: (step) => {
              setAuto(false)
              setActive((current) => (current + step + projects.length) % projects.length)
            },
            onLost: fail,
          })
          if (cancelled) {
            scene.dispose()
            return
          }
          sceneRef.current = scene
          setReady(true)
        } catch (error) {
          console.warn('Laptop 3D tidak bisa dimuat:', error)
          fail()
        }
      },
      { rootMargin: '900px 0px' }
    )
    nearby.observe(stage)

    return () => {
      cancelled = true
      nearby.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
      canvas?.remove()
    }
  }, [projects, onPlain])

  useEffect(() => {
    sceneRef.current?.show(active)
  }, [active, ready])

  // Berganti sendiri selama terlihat; berhenti sementara saat mouse ada di atasnya
  useEffect(() => {
    if (!auto || !ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const root = rootRef.current
    let timer
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearInterval(timer)
        if (!entry.isIntersecting) return
        timer = setInterval(() => {
          if (document.hidden || root.matches(':hover, :focus-within')) return
          setActive((current) => (current + 1) % projects.length)
        }, NEXT_MS)
      },
      { threshold: 0.5 }
    )
    observer.observe(stageRef.current)
    return () => {
      observer.disconnect()
      clearInterval(timer)
    }
  }, [auto, ready, projects])

  return (
    <div className="showcase" ref={rootRef}>
      <div className="showcase__stage" ref={stageRef} aria-hidden="true" />
      <div className="showcase__names">
        {projects.map(({ id, title }, i) => (
          <button
            key={id}
            type="button"
            className={`showcase__name ${active === i ? 'is-active' : ''}`}
            aria-pressed={active === i}
            onClick={() => pick(i)}
          >
            {title}
          </button>
        ))}
      </div>
      {/* Semua penjelasan ditumpuk di tempat yang sama supaya tinggi halaman tidak berubah-ubah */}
      <div className="showcase__details">
        {projects.map((project, i) => (
          <article key={project.id} className={`showcase__detail ${active === i ? 'is-active' : ''}`}>
            <span className="project-card__category">{project.tags[0]}</span>
            <h3 className="showcase__title">{project.title}</h3>
            <p className="showcase__description">{project.description}</p>
            <ProjectLinks project={project} />
          </article>
        ))}
      </div>
    </div>
  )
}

export default ProjectShowcase
