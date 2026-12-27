import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  EdgesGeometry,
  Euler,
  ExtrudeGeometry,
  Group,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { clamp, createLoop, MAX_PIXEL_RATIO } from './shared'

/* Partikel di Professional Experience: satu kumpulan titik yang berubah bentuk
   mengikuti pekerjaan yang sedang dibaca. Semua gerakannya dihitung GPU dalam satu kali gambar. */

const CAMERA_Z = 12
const FOV = 30
const HALF_HEIGHT = Math.tan((FOV * Math.PI) / 360) * CAMERA_Z
const HALF_SIZE = 2.25 // ruang yang dibutuhkan bentuk terbesar

const place = (geometry, position = [0, 0, 0], rotation = [0, 0, 0]) =>
  geometry.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(...rotation)),
      new Vector3(1, 1, 1)
    )
  )

/* ---------- Bentuk ----------
   Tiap bagian: [geometri, jatah partikel, oranye?]. Urutannya sama dengan pekerjaan di Experience.jsx. */

const bolt = () => {
  const outline = [[0.42, 1.9], [-0.98, -0.24], [-0.06, -0.24], [-0.42, -1.9], [0.98, 0.34], [0.1, 0.34]]
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)))
  const geometry = new ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false })
  return [[geometry.translate(0, 0, -0.275), 1]]
}

const graduationCap = () => {
  const cord = new CatmullRomCurve3(
    [[0, 0.62, 0], [0.8, 0.64, 0.25], [1.56, 0.6, 0.45], [1.66, 0.2, 0.48], [1.66, -0.45, 0.48]].map((p) => new Vector3(...p))
  )
  return [
    [place(new BoxGeometry(2.7, 0.12, 2.7), [0, 0.5, 0], [0, Math.PI / 4, 0]), 0.56],
    [place(new CylinderGeometry(0.98, 0.9, 0.85, 40, 1, true), [0, 0, 0]), 0.3],
    [new TubeGeometry(cord, 40, 0.03, 6), 0.06, true],
    [place(new ConeGeometry(0.16, 0.5, 16), [1.66, -0.68, 0.48]), 0.06, true],
    [place(new SphereGeometry(0.1, 12, 8), [0, 0.6, 0]), 0.02, true],
  ]
}

const database = () => {
  return [1.1, 0, -1.1].flatMap((y) => [
    [place(new CylinderGeometry(1.4, 1.4, 0.78, 56), [0, y, 0]), 0.322],
    [place(new SphereGeometry(0.07, 12, 8), [0.62, y, 1.27]), 0.011, true],
  ])
}

const SHAPES = [bolt, graduationCap, database]
const TILT = new Vector3(0.08, 0.5, 0.42) // seberapa tiap bentuk dilihat dari atas

// Sebar partikel di permukaan bentuk; sebagian di garis tepinya supaya siluetnya tegas
const sample = (parts, count) => {
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const accent = new Float32Array(count)
  const p = new Vector3()
  const q = new Vector3()
  const n = new Vector3()
  // Urutan diacak supaya partikel tiap bagian tidak pindah bergerombol
  const order = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5)
  let used = 0
  parts.forEach(([geometry, share, orange], index) => {
    const amount = index === parts.length - 1 ? count - used : Math.min(count - used, Math.round(count * share))
    const sampler = new MeshSurfaceSampler(new Mesh(geometry)).build()
    const edges = new EdgesGeometry(geometry, 35).attributes.position
    for (let k = 0; k < amount; k++) {
      const i = order[used + k]
      sampler.sample(p, n)
      if (edges.count && k % 4 === 0) {
        const line = Math.floor(Math.random() * (edges.count / 2)) * 2
        p.fromBufferAttribute(edges, line).lerp(q.fromBufferAttribute(edges, line + 1), Math.random())
        n.set(0, 0, 0) // tepi selalu terang dari arah mana pun
      }
      position.set([p.x, p.y, p.z], i * 3)
      normal.set([n.x, n.y, n.z], i * 3)
      accent[i] = orange ? 1 : 0
    }
    used += amount
    geometry.dispose()
  })
  return { position, normal, accent }
}

/**
 * @param canvas  elemen canvas
 * @param host    pembungkus; ukuran & posisi mouse dibaca dari sini
 * @param onLost  dipanggil kalau WebGL mati
 */
export function createMorph(canvas, host, onLost) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
  const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40)
  camera.position.z = CAMERA_Z

  const count = window.innerWidth <= 768 ? 8000 : 14000
  const geometry = new BufferGeometry()
  const accents = new Float32Array(count * 3)
  SHAPES.forEach((shape, s) => {
    const { position, normal, accent } = sample(shape(), count)
    geometry.setAttribute(s === 0 ? 'position' : `aPosition${s}`, new BufferAttribute(position, 3))
    geometry.setAttribute(`aNormal${s}`, new BufferAttribute(normal, 3))
    accent.forEach((value, i) => (accents[i * 3 + s] = value))
  })
  geometry.setAttribute('aAccent', new BufferAttribute(accents, 3))
  geometry.setAttribute('aRandom', new BufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4))

  const uniforms = {
    uTime: { value: 0 },
    uWeight: { value: new Vector3(1, 0, 0) }, // seberapa tiap bentuk berlaku
    uForm: { value: reducedMotion ? 1 : 0 }, // 0 = debu berserakan, 1 = berbentuk
    uPointer: { value: new Vector4(0, 0, 0, 0) }, // xy: posisi mouse, z: kekuatan
    uSize: { value: 1 },
    uAccent: { value: new Color().setHex(0xff8a50, LinearSRGBColorSpace) },
  }
  const points = new Points(
    geometry,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aPosition1;
        attribute vec3 aPosition2;
        attribute vec3 aNormal0;
        attribute vec3 aNormal1;
        attribute vec3 aNormal2;
        attribute vec3 aAccent;
        attribute vec4 aRandom;
        uniform float uTime;
        uniform vec3 uWeight;
        uniform float uForm;
        uniform vec4 uPointer;
        uniform float uSize;
        varying float vAlpha;
        varying float vWarm;

        void main() {
          // Tiap partikel berpindah di waktu yang sedikit berbeda
          vec3 w = pow(uWeight, vec3(1.0 + aRandom.x * 3.0)) + 1e-5;
          w /= w.x + w.y + w.z;
          vec3 p = position * w.x + aPosition1 * w.y + aPosition2 * w.z;
          vec3 n = aNormal0 * w.x + aNormal1 * w.y + aNormal2 * w.z;

          // Di tengah perpindahan: buyar dan berputar seperti galaksi
          float form = smoothstep(0.0, 1.0, clamp(uForm * 1.6 - aRandom.y * 0.6, 0.0, 1.0));
          float loose = clamp((1.0 - max(w.x, max(w.y, w.z))) * 2.0, 0.0, 1.0);
          float free = max(loose, 1.0 - form);
          vec3 away = normalize(aRandom.yzw - 0.5 + 1e-3);
          p += away * vec3(1.5, 0.7, 1.5) * free * (0.4 + aRandom.x);
          float a = free * (1.2 + aRandom.z * 1.6);
          p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;

          // Bernapas pelan supaya tidak pernah benar-benar diam
          p += away * 0.018 * sin(uTime * 1.6 + aRandom.w * 6.28);

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          // Partikel menyingkir dari mouse
          vec2 d = mv.xy - uPointer.xy;
          mv.xy += normalize(d + 1e-4) * exp(-dot(d, d) * 2.6) * 0.42 * uPointer.z;
          gl_Position = projectionMatrix * mv;

          vec3 normalView = normalMatrix * n;
          float edge = 1.0 - step(0.3, length(n));
          float facing = smoothstep(-0.15, 0.25, normalView.z);
          float lit = 0.22 + 0.78 * max(dot(normalView, normalize(vec3(-0.5, 0.65, 0.6))), 0.0);
          float solid = mix(0.05 + facing * lit, 0.8, edge);
          vAlpha = mix(solid, 0.5, free) * (0.75 + 0.25 * aRandom.w) * mix(0.35, 1.0, form);
          vWarm = max(dot(aAccent, w), step(0.965, aRandom.z) * loose);
          vAlpha = max(vAlpha, vWarm * 0.75);
          gl_PointSize = uSize * (0.75 + aRandom.w * 0.6 + vWarm * 0.3) * (${CAMERA_Z.toFixed(1)} / -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uAccent;
        varying float vAlpha;
        varying float vWarm;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(mix(vec3(1.0), uAccent, vWarm), smoothstep(0.5, 0.25, d) * vAlpha);
        }
      `,
    })
  )
  points.frustumCulled = false
  const body = new Group()
  body.add(points)
  scene.add(body)

  let current = 0
  let started = false
  let hover = 0
  const pointer = new Vector2()
  let worldPerPixel = 1

  const draw = (dt) => {
    uniforms.uTime.value += dt
    const time = uniforms.uTime.value
    if (started) uniforms.uForm.value = Math.min(1, uniforms.uForm.value + dt / 1.8)
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.4)
    const weight = uniforms.uWeight.value
    for (let i = 0; i < 3; i++) {
      weight.setComponent(i, weight.getComponent(i) + ((i === current ? 1 : 0) - weight.getComponent(i)) * ease)
    }
    const follow = uniforms.uPointer.value
    follow.x += (pointer.x - follow.x) * ease * 2
    follow.y += (pointer.y - follow.y) * ease * 2
    follow.z += (hover - follow.z) * ease
    body.rotation.set(weight.dot(TILT) + Math.sin(time * 0.37) * 0.07, Math.sin(time * 0.5) * 0.55, 0)
    renderer.render(scene, camera)
  }

  const resize = () => {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    worldPerPixel = (HALF_HEIGHT * 2) / height
    const scale = clamp((HALF_HEIGHT * Math.min(1, camera.aspect)) / HALF_SIZE, 0.4, 1.4)
    body.scale.setScalar(scale)
    uniforms.uSize.value = clamp((scale / worldPerPixel) * 0.031, 1.7, 3.4) * pixelRatio
    draw(0)
  }
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return
    const rect = host.getBoundingClientRect()
    pointer.set(
      (e.clientX - rect.left - rect.width / 2) * worldPerPixel,
      (rect.top + rect.height / 2 - e.clientY) * worldPerPixel
    )
    hover = 1
  }
  const onLeave = () => {
    hover = 0
  }

  const sizeObserver = new ResizeObserver(resize)
  const stopLoop = reducedMotion ? null : createLoop({ renderer, scene, camera, host, draw, threshold: 0.1 })
  sizeObserver.observe(host)
  canvas.addEventListener('webglcontextlost', onLost)
  if (!reducedMotion) {
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerleave', onLeave)
  }

  return {
    // Ganti bentuk; `visible` menandai pengunjung sudah sampai, jadi debunya boleh menyatu
    show(index, visible) {
      current = index
      started ||= visible
      if (reducedMotion) draw(0)
    },
    dispose() {
      stopLoop?.()
      sizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
      geometry.dispose()
      points.material.dispose()
      renderer.dispose()
    },
  }
}
