import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const loadLanyard = () => import('./Lanyard/Lanyard')
const Lanyard = lazy(loadLanyard)

const supportsWebGL = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
}

// Foto profil sebagai ID badge 3D: bisa ditarik, dilempar, dan diklik untuk dibalik.
// Kalau 3D tidak tersedia, yang tampil foto biasa.
const ProfileLanyard = () => {
  const wrapperRef = useRef(null)
  const [images, setImages] = useState(null)
  const [inView, setInView] = useState(false)
  const [failed, setFailed] = useState(false)
  const [stage, setStage] = useState(null)

  useEffect(() => {
    if (navigator.connection?.saveData || !supportsWebGL()) {
      setFailed(true)
      return
    }
    let cancelled = false

    // Aset disiapkan saat bagian ini hampir terlihat...
    const nearby = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        nearby.disconnect()
        Promise.all([import('./Lanyard/badgeImages').then((m) => m.createBadgeImages()), loadLanyard()])
          .then(([result]) => !cancelled && setImages(result))
          .catch(() => !cancelled && setFailed(true))
      },
      { rootMargin: '600px 0px' }
    )
    // ...tapi kartunya baru dijatuhkan saat benar-benar terlihat
    const visible = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        visible.disconnect()
        setInView(true)
      },
      { threshold: 0.3 }
    )
    nearby.observe(wrapperRef.current)
    visible.observe(wrapperRef.current)

    return () => {
      cancelled = true
      nearby.disconnect()
      visible.disconnect()
    }
  }, [])

  // Area ayunan selebar layar supaya kartu tidak terpotong, tapi talinya tetap
  // menggantung di tengah kolom About.
  useEffect(() => {
    if (failed) return
    const measure = () => {
      const wrapper = wrapperRef.current
      let left = 0
      // offsetLeft tidak terpengaruh animasi fade-in, beda dengan getBoundingClientRect
      for (let el = wrapper; el; el = el.offsetParent) left += el.offsetLeft
      const width = document.documentElement.clientWidth
      setStage({ left: -left, width, anchor: (left + wrapper.offsetWidth / 2) / width })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(document.documentElement)
    observer.observe(wrapperRef.current)
    return () => observer.disconnect()
  }, [failed])

  if (failed) {
    return (
      <div className="profile-card__image-wrapper about__photo-fallback">
        <img
          src="/profile_pltgu.webp"
          alt="M. Rifqi Nauval"
          width="854"
          height="1201"
          loading="lazy"
          decoding="async"
          className="profile-card__photo"
        />
      </div>
    )
  }

  return (
    <div className="about__lanyard" ref={wrapperRef} role="img" aria-label="ID badge of M. Rifqi Nauval Nibroos">
      {images && inView && stage && (
        <Suspense fallback={null}>
          <div className="about__lanyard-stage" style={{ left: stage.left, width: stage.width }}>
            <Lanyard
              {...images}
              anchor={stage.anchor}
              size={0.62}
              strapLength={0.62}
              strapWidth={0.8}
              breeze={0.35}
            />
          </div>
        </Suspense>
      )}
      <span className="about__lanyard-hint" aria-hidden="true">
        Drag me
      </span>
    </div>
  )
}

export default ProfileLanyard
