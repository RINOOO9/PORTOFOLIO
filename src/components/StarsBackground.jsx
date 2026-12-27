import { useEffect } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'

const TILE_W = 2000
const TILE_H = 1000

// Bintang digambar sekali ke sebuah ubin SVG, lalu ubinnya digeser lewat CSS.
// Geserannya dikerjakan GPU, jadi jauh lebih ringan daripada ribuan box-shadow.
const createStarTile = (count, size) => {
  const rects = Array.from({ length: count }, () => {
    const x = Math.floor(Math.random() * (TILE_W - size))
    const y = Math.floor(Math.random() * (TILE_H - size))
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}"/>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${TILE_H}" fill="#fff">${rects}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

const layers = [
  { image: createStarTile(125, 1), duration: 25 },
  { image: createStarTile(50, 2), duration: 50 },
  { image: createStarTile(25, 3), duration: 75 },
]

const spring = { stiffness: 50, damping: 20 }

function StarsBackground({ factor = 0.05 }) {
  const offsetX = useMotionValue(0)
  const offsetY = useMotionValue(0)
  const x = useSpring(offsetX, spring)
  const y = useSpring(offsetY, spring)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    const handleMouseMove = (e) => {
      offsetX.set(-(e.clientX - window.innerWidth / 2) * factor)
      offsetY.set(-(e.clientY - window.innerHeight / 2) * factor)
    }
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [factor, offsetX, offsetY])

  return (
    <div data-slot="stars-background" aria-hidden="true">
      <motion.div data-slot="star-parallax" style={{ x, y }}>
        {layers.map((layer) => (
          <div
            key={layer.duration}
            data-slot="star-layer"
            style={{ backgroundImage: layer.image, animationDuration: `${layer.duration}s` }}
          />
        ))}
      </motion.div>
    </div>
  )
}

export { StarsBackground }
