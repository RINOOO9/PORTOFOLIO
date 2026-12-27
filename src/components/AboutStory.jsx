import { useEffect, useRef, useState } from 'react'

// Teks About Me, satu kalimat per tampilan. Kata di antara *bintang* ditonjolkan.
const story = [
  'As a student and a tech enthusiast, I spend most of my time exploring the latest innovations and *learning through building.*',
  "I'm driven by *curiosity,* always growing, and using this space to document my journey in the tech world.",
  "I'm a firm believer that the best growth happens through *connection.*",
  "Whether it's through social events or organizations, I love *meeting new people* and learning from diverse perspectives.",
  "Let's connect and create something *functional, impactful, and innovative* together.",
]

// Posisi acak tapi tetap (bukan Math.random) supaya tidak berubah tiap render
const noise = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}

const parts = story.map((sentence, s) => {
  let strong = false
  let count = 0
  const words = sentence.split(' ').map((raw) => {
    if (raw.startsWith('*')) strong = true
    const word = { text: raw.replaceAll('*', ''), strong, seed: s * 50 + count++ }
    if (raw.endsWith('*')) strong = false
    return word
  })
  return { words, seconds: 3 + words.length * 0.32 } // lama tampil menyesuaikan panjang kalimat
})
const plain = story.map((sentence) => sentence.replaceAll('*', ''))

const AboutStory = () => {
  const rootRef = useRef(null)
  const swipeStart = useRef(null)
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [{ current, previous }, setStep] = useState({ current: 0, previous: -1 })
  const [started, setStarted] = useState(false)
  const [inView, setInView] = useState(false)
  const [auto, setAuto] = useState(true)

  useEffect(() => {
    if (reducedMotion) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting)
        if (entry.isIntersecting) setStarted(true)
      },
      { threshold: 0.4 }
    )
    observer.observe(rootRef.current)
    return () => observer.disconnect()
  }, [reducedMotion])

  const goTo = (index) =>
    setStep((step) => {
      const next = (index + parts.length) % parts.length
      return next === step.current ? step : { current: next, previous: step.current }
    })
  // Begitu pengunjung memilih sendiri, pergantian otomatis berhenti
  const choose = (index) => {
    setAuto(false)
    goTo(index)
  }

  const onPointerUp = (e) => {
    if (swipeStart.current === null) return
    const distance = e.clientX - swipeStart.current
    swipeStart.current = null
    if (Math.abs(distance) > 40) choose(current + (distance < 0 ? 1 : -1))
  }

  // Tanpa animasi: tampilkan semuanya sebagai paragraf biasa
  if (reducedMotion) {
    return (
      <div className="story story--plain">
        <p>{plain.slice(0, 2).join(' ')}</p>
        <p>{plain.slice(2).join(' ')}</p>
      </div>
    )
  }

  return (
    <div ref={rootRef} className={`story ${inView ? '' : 'is-paused'}`}>
      <p className="story__full">{plain.join(' ')}</p>

      <div
        className="story__stage"
        aria-hidden="true"
        onPointerDown={(e) => {
          swipeStart.current = e.pointerType === 'mouse' ? null : e.clientX
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeStart.current = null
        }}
      >
        {parts.map(({ words }, s) => {
          const state = !started ? '' : s === current ? 'is-active' : s === previous ? 'is-leaving' : ''
          return (
            <p key={story[s]} className={`story__line ${state}`}>
              {words.map(({ text, strong, seed }, w) => (
                <span key={seed}>
                  <span
                    className={`story__word ${strong ? 'story__word--strong' : ''}`}
                    style={{
                      '--x': `${(noise(seed) * 170).toFixed(0)}px`,
                      '--y': `${(noise(seed + 0.37) * 110).toFixed(0)}px`,
                      '--r': `${(noise(seed + 0.71) * 50).toFixed(0)}deg`,
                      '--delay': `${w * 28}ms`,
                    }}
                  >
                    {text}
                  </span>{' '}
                </span>
              ))}
            </p>
          )
        })}
      </div>

      <div className="story__nav">
        {parts.map(({ seconds }, s) => (
          <button
            key={story[s]}
            type="button"
            className={`story__step ${s === current ? 'is-current' : ''}`}
            aria-label={`Sentence ${s + 1} of ${parts.length}`}
            aria-current={s === current}
            onClick={() => choose(s)}
          >
            {/* Garis yang terisi ini sekaligus penghitung waktunya */}
            {started && auto && s === current && (
              <span
                className="story__progress"
                style={{ animationDuration: `${seconds}s` }}
                onAnimationEnd={() => goTo(current + 1)}
              />
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

export default AboutStory
