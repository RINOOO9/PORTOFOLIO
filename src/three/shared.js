import {
  CanvasTexture,
  Color,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
} from 'three'

/* Alat bantu yang dipakai bersama oleh scene 3D di Hero & About Me */

// Batas ketajaman canvas; di atas ini bedanya nyaris tak terlihat tapi pikselnya jauh lebih banyak
export const MAX_PIXEL_RATIO = 1.5

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Panggil `draw(dt)` tiap frame, hanya saat `host` terlihat dan tab aktif.
 * Shader disiapkan dulu di latar belakang supaya scroll tidak tersendat saat scene pertama muncul.
 * Mengembalikan fungsi untuk menghentikannya.
 */
export const createLoop = ({ renderer, scene, camera, host, draw, threshold = 0 }) => {
  let raf = null
  let last = 0
  let inView = false
  let ready = false
  let stopped = false

  const tick = (now) => {
    raf = requestAnimationFrame(tick)
    if (now - last < 10) return // layar 120/144 Hz tidak perlu digambar tiap frame
    draw(Math.min((now - last) / 1000, 0.05))
    last = now
  }
  const sync = () => {
    cancelAnimationFrame(raf)
    if (ready && inView && !document.hidden) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting
      sync()
    },
    { threshold }
  )
  observer.observe(host)
  document.addEventListener('visibilitychange', sync)
  renderer.compileAsync(scene, camera).finally(() => {
    ready = !stopped
    sync()
  })

  return () => {
    stopped = true
    ready = false
    cancelAnimationFrame(raf)
    observer.disconnect()
    document.removeEventListener('visibilitychange', sync)
  }
}

const matrix = new Matrix4()
const x = new Vector3()
const y = new Vector3()
const z = new Vector3()

// Arahkan sumbu Y benda ke `forward`, dengan sumbu Z sedekat mungkin ke `up`
export const orient = (quaternion, forward, up) => {
  y.copy(forward).normalize()
  z.copy(up).addScaledVector(y, -up.dot(y)).normalize()
  x.crossVectors(y, z)
  return quaternion.setFromRotationMatrix(matrix.makeBasis(x, y, z))
}

// Bulatan cahaya lembut; `color` = [r, g, b]
export const createGlow = ([r, g, b]) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, `rgba(${(r + 255) / 2}, ${(g + 255) / 2}, ${(b + 255) / 2}, 1)`)
  gradient.addColorStop(0.25, `rgba(${r}, ${g}, ${b}, 0.5)`)
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/* ---------- Pantulan cahaya studio untuk cat & logam ---------- */

export const createReflections = (renderer) => {
  const scene = new Scene()
  scene.background = new Color(0.03, 0.03, 0.045)
  const geometry = new PlaneGeometry(1, 1)
  const panels = [
    [5, [-6, 3, 5], [1.6, 12]],
    [3, [0, 8, 3], [12, 3]],
    [1.6, [7, 0, 4], [0.8, 12]],
    [1.2, [3, -5, -6], [10, 2]],
  ].map(([power, position, scale]) => {
    const panel = new Mesh(
      geometry,
      new MeshBasicMaterial({ color: new Color(power, power, power * 1.04), side: DoubleSide })
    )
    panel.position.set(...position)
    panel.scale.set(scale[0], scale[1], 1)
    panel.lookAt(0, 0, 0)
    scene.add(panel)
    return panel
  })
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(scene, 0.03)
  generator.dispose()
  geometry.dispose()
  panels.forEach((panel) => panel.material.dispose())
  return target
}
