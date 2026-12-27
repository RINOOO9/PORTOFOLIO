import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CubicBezierCurve3,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { createPaperPlane } from './paperPlane'
import { clamp, createLoop, createReflections, MAX_PIXEL_RATIO, orient, smooth } from './shared'

/* Peta perjalanan di biodata About Me: pesawat kertas terbang antara Tenggarong & Bandung.
   Petanya bidang XY (utara = +Y) yang direbahkan; "atas" bagi pesawat = +Z. */

const CAMERA_Z = 10
const FOV = 30
const HALF_HEIGHT = Math.tan((FOV * Math.PI) / 360) * CAMERA_Z
const DEGREE = 0.42 // satuan 3D per derajat
const CENTER = { lon: 112.4, lat: -3.3 }
const MAP_HALF_WIDTH = 3.75
const TILT = -0.7
const PLANE_SCALE = 0.95
const FLIGHT_SECONDS = 3.6
const STAY_SECONDS = 5
const ORANGE = '#ff8a50'

// Urutannya harus sama dengan `stops` di ProfileJourney.jsx
const CITIES = [
  { lon: 116.99, lat: -0.41 }, // Tenggarong
  { lon: 107.63, lat: -6.97 }, // Bandung
]

// Garis pantai yang disederhanakan [bujur, lintang], cukup untuk peta titik
const ISLANDS = [
  // Kalimantan
  [[109.6, 2], [110.3, 1.7], [111.2, 1.4], [111.2, 2.4], [112, 2.9], [113, 3.2], [114, 4.5], [115, 5], [116, 6.2], [117, 6.9], [118.5, 5.6], [119.2, 5.2], [118.2, 4.5], [117.6, 4], [117.9, 3], [118, 2.2], [119, 1], [117.9, 0.8], [117.5, 0.2], [117.5, -0.6], [116.6, -1.5], [116.3, -2.2], [116.5, -3], [116, -3.9], [114.7, -4.1], [114.5, -3.5], [113.7, -3.3], [113, -3.1], [112, -3.4], [111.7, -3], [110.9, -3], [110.2, -2.7], [110.1, -1.7], [109.9, -1.2], [109.2, -0.6], [109.1, 0.3], [108.9, 0.9], [109.1, 1.6]],
  // Jawa
  [[105.2, -6.8], [106, -5.9], [106.8, -6.1], [107.4, -6], [108.3, -6.3], [108.6, -6.7], [109.5, -6.85], [110.4, -6.9], [110.7, -6.4], [111.1, -6.5], [111.6, -6.7], [112.6, -6.9], [112.8, -7.5], [113.5, -7.75], [114.4, -7.75], [114.5, -8.6], [113.3, -8.35], [112, -8.3], [110.8, -8.2], [110, -7.9], [109, -7.7], [108, -7.8], [107, -7.45], [106.4, -7.4], [106.4, -6.95]],
  // Madura, Bali, Lombok, Sumbawa
  [[112.7, -7.05], [113.9, -6.85], [114.1, -7.05], [113, -7.25]],
  [[114.5, -8.15], [115.2, -8.05], [115.7, -8.4], [115.1, -8.8]],
  [[115.9, -8.5], [116.4, -8.25], [116.7, -8.5], [116.4, -8.9], [115.9, -8.85]],
  [[116.8, -8.6], [118.2, -8.3], [119.1, -8.4], [119, -8.7], [118.3, -8.8], [117, -9.05]],
  // Sumatra bagian selatan, Bangka, Belitung
  [[102, 0.5], [103.1, 0.5], [103.8, -1], [104.5, -1.9], [104.9, -2.4], [106, -3], [105.9, -4.2], [105.8, -5.7], [105.3, -5.5], [104.6, -5.8], [103.7, -4.9], [102.3, -3.8], [101.5, -2.8]],
  [[105.2, -2.1], [105.8, -1.55], [106.2, -2.3], [106.7, -2.9], [106.6, -3.1], [105.9, -2.75]],
  [[107.6, -2.6], [108.2, -2.6], [108.2, -3.2], [107.7, -3.2]],
  // Sulawesi bagian barat
  [[119.4, -5.5], [120.4, -5.6], [120.3, -4], [120.4, -2.9], [121, -2.7], [121.4, -3.5], [121.5, -4.6], [122.5, -4.5], [122.3, -3.3], [121.5, -2], [121.4, -1], [120.7, -1.4], [120.2, -0.9], [120.1, 0.4], [121, 0.5], [122, 1], [120.8, 1.3], [119.8, 0.7], [119.8, -0.5], [119.3, -1.3], [118.8, -2.7], [119.1, -3.4], [119.6, -3.7]],
]

const toMap = ({ lon, lat }) => new Vector3((lon - CENTER.lon) * DEGREE, (lat - CENTER.lat) * DEGREE, 0)

const isInside = (lon, lat, ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

const buildMap = () => {
  const position = []
  const style = []
  const STEP = 0.29
  let row = 0
  for (let lat = -9.2; lat < 4.6; lat += STEP * 0.87) {
    row++
    for (let lon = 103 + (row % 2) * STEP * 0.5; lon < 121.8; lon += STEP) {
      if (!ISLANDS.some((ring) => isInside(lon, lat, ring))) continue
      const p = toMap({ lon, lat })
      // Memudar di tepi, supaya petanya tidak terpotong lurus
      const fade = smooth(103, 104.8, lon) * (1 - smooth(119.6, 121.8, lon)) * (1 - smooth(1.6, 4.6, lat))
      position.push(p.x, p.y, 0)
      style.push(fade, Math.random())
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('aStyle', new BufferAttribute(new Float32Array(style), 2))
  return geometry
}

/**
 * @param host      pembungkus; ukuran & posisi mouse dibaca dari sini
 * @param labels    elemen HTML nama kota, urutannya sama dengan CITIES
 * @param callbacks onDepart(tujuan), onLost()
 */
export function createJourney(canvas, host, labels, { onDepart, onLost }) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40)
  camera.position.z = CAMERA_Z

  const map = new Group()
  scene.add(map)
  const cities = CITIES.map(toMap)
  const time = { value: 0 }
  const reveal = { value: reducedMotion ? 1 : 0 }
  const accent = { value: new Color(ORANGE) }

  /* ---------- Peta titik ---------- */
  const ripple = { value: new Vector3(cities[0].x, cities[0].y, 99) } // xy: pusat, z: umur gelombang
  const glow = { value: new Vector2(1, 0) } // seberapa menyala daerah tiap kota
  const land = new Points(
    buildMap(),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: time,
        uReveal: reveal,
        uRipple: ripple,
        uGlow: glow,
        uAccent: accent,
        uCityA: { value: cities[0] },
        uCityB: { value: cities[1] },
        uPixelRatio: { value: pixelRatio },
        uScale: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aStyle;
        uniform float uTime;
        uniform float uReveal;
        uniform vec3 uRipple;
        uniform vec2 uGlow;
        uniform vec3 uCityA;
        uniform vec3 uCityB;
        uniform float uPixelRatio;
        uniform float uScale;
        varying float vAlpha;
        varying float vWarm;
        void main() {
          vec3 p = position;
          // Gelombang dari kota tempat pesawat mendarat / lepas landas
          float d = distance(p.xy, uRipple.xy);
          float wave = exp(-pow((d - uRipple.z * 2.6) * 2.6, 2.0)) * exp(-uRipple.z * 0.9);
          p.z += wave * 0.32;
          // Titik-titik turun ke tempatnya saat pertama terlihat
          float show = smoothstep(0.0, 1.0, clamp(uReveal * 1.7 - aStyle.y * 0.7, 0.0, 1.0));
          p.z += (1.0 - show) * (0.6 + aStyle.y * 1.6);
          float near = exp(-pow(distance(p.xy, uCityA.xy), 2.0) * 1.6) * uGlow.x
                     + exp(-pow(distance(p.xy, uCityB.xy), 2.0) * 1.6) * uGlow.y;
          float twinkle = 0.85 + 0.15 * sin(uTime * 1.6 + aStyle.y * 40.0);
          vAlpha = aStyle.x * show * twinkle * (0.46 + near * 0.54 + wave * 0.9);
          vWarm = clamp(near * 0.35 + wave * 0.8, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (2.7 + near * 0.9 + wave * 1.6) * uScale * uPixelRatio * (${CAMERA_Z.toFixed(1)} / -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uAccent;
        varying float vAlpha;
        varying float vWarm;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(mix(vec3(1.0), uAccent, vWarm), smoothstep(0.5, 0.3, d) * vAlpha);
        }
      `,
    })
  )
  land.frustumCulled = false
  map.add(land)

  /* ---------- Rute ---------- */
  const above = (t, z) => new Vector3().lerpVectors(cities[0], cities[1], t).setZ(z)
  const route = new CubicBezierCurve3(cities[0], above(0.2, 2.1), above(0.8, 2.1), cities[1])
  const path = new Mesh(
    new TubeGeometry(route, 90, 0.013, 6),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uReveal: reveal, uAccent: accent, uHead: { value: 0 }, uSide: { value: 1 }, uHeat: { value: 0 } },
      vertexShader: /* glsl */ `
        varying float vAlong;
        void main() {
          vAlong = uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uReveal;
        uniform vec3 uAccent;
        uniform float uHead; // posisi pesawat di rute
        uniform float uSide; // arah terbang: 1 ke Bandung, -1 ke Tenggarong
        uniform float uHeat;
        varying float vAlong;
        void main() {
          float dash = smoothstep(0.42, 0.5, abs(fract(vAlong * 34.0) - 0.5) + 0.2);
          float behind = (uHead - vAlong) * uSide;
          float trail = behind > 0.0 ? exp(-behind * 5.0) * uHeat : 0.0;
          vec3 color = mix(vec3(1.0), uAccent, clamp(trail * 2.0, 0.0, 1.0));
          gl_FragColor = vec4(color, (dash * 0.3 + trail) * uReveal);
        }
      `,
    })
  )
  path.renderOrder = 2
  map.add(path)

  /* ---------- Kota ---------- */
  const rings = cities.map((city) => {
    const group = new Group()
    group.position.copy(city)
    group.position.z = 0.01
    const material = () =>
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })
    const pad = new Mesh(new RingGeometry(0.15, 0.172, 48), material())
    const pulse = new Mesh(new RingGeometry(0.93, 1, 64), material())
    group.add(pad, pulse)
    map.add(group)
    return { pad, pulse }
  })

  /* ---------- Pesawat kertas ---------- */
  const reflections = createReflections(renderer)
  scene.environment = reflections.texture
  const sun = new DirectionalLight(0xffffff, 2.8)
  sun.position.set(-4, 4.5, 4)
  scene.add(sun, new HemisphereLight(0xffffff, 0x30304a, 0.5))
  const plane = createPaperPlane()
  const heading = new Group() // arah terbang; pesawatnya sendiri oleng di dalamnya
  heading.add(plane)
  map.add(heading)

  const Z = new Vector3(0, 0, 1)
  const flat = new Vector3().subVectors(cities[1], cities[0]) // arah Tenggarong -> Bandung di tanah
  const forward = new Vector3()
  const aim = new Quaternion()
  orient(heading.quaternion, flat, Z)

  /* ---------- Penerbangan ---------- */
  let at = 0 // kota terakhir disinggahi
  let target = 0
  let progress = 1 // 1 = sedang parkir
  let stay = 1.6
  let auto = true
  let queued = -1

  const depart = (to) => {
    target = to
    progress = 0
    ripple.value.set(cities[at].x, cities[at].y, 0)
    onDepart(to)
  }

  const placePlane = (dt) => {
    const eased = smooth(0, 1, progress)
    const flying = at !== target
    const t = flying ? (target === 1 ? eased : 1 - eased) : at
    route.getPoint(t, heading.position)
    heading.position.z += 0.2 * PLANE_SCALE // lunasnya yang menyentuh tanah
    if (flying) {
      route.getTangent(clamp(t, 0.001, 0.999), forward).multiplyScalar(target === 1 ? 1 : -1)
      forward.z *= smooth(0, 0.12, eased) * (1 - smooth(0.8, 0.98, eased)) // mendatar saat lepas landas & mendarat
      plane.rotation.y = Math.sin(eased * Math.PI * 2) * 0.3 + Math.sin(time.value * 3) * 0.06 * smooth(0, 0.2, eased) * (1 - smooth(0.8, 1, eased))
    } else {
      // Parkir: pelan-pelan berputar menghadap kota berikutnya
      forward.copy(flat).multiplyScalar(at === 0 ? 1 : -1)
      plane.rotation.y *= Math.exp(-dt * 6)
    }
    orient(aim, forward, Z)
    heading.quaternion.slerp(aim, reducedMotion ? 1 : 1 - Math.exp(-dt * (flying ? 9 : 2.2)))
    path.material.uniforms.uHead.value = t
    path.material.uniforms.uSide.value = target === 1 ? 1 : -1
    path.material.uniforms.uHeat.value = flying ? smooth(0, 0.08, progress) * (1 - smooth(0.88, 1, progress)) : 0
  }

  const fly = (dt) => {
    if (at === target) {
      stay -= dt
      if (queued >= 0 && queued !== at) {
        depart(queued)
        queued = -1
      } else if (auto && stay <= 0) depart(1 - at)
      return
    }
    progress = Math.min(1, progress + dt / FLIGHT_SECONDS)
    if (progress === 1) {
      at = target
      stay = STAY_SECONDS
      ripple.value.set(cities[at].x, cities[at].y, 0)
    }
  }

  /* ---------- Tata letak ---------- */
  let width = 1
  let height = 1
  let labelWidths = []
  const projected = new Vector3()

  const setLabels = () => {
    map.updateMatrixWorld()
    labels.forEach((label, i) => {
      projected.copy(cities[i]).applyMatrix4(map.matrixWorld).project(camera)
      const half = labelWidths[i] / 2
      const x = clamp((projected.x * 0.5 + 0.5) * width, half, width - half)
      const y = (0.5 - projected.y * 0.5) * height
      label.style.transform = `translate(${(x - half).toFixed(1)}px, ${(y + 6).toFixed(1)}px)`
      label.style.opacity = reveal.value
    })
  }

  const resize = () => {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    labelWidths = labels.map((label) => label.offsetWidth) // sekali saja; membacanya tiap frame itu berat
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    const scale = Math.min(1.1, (HALF_HEIGHT * camera.aspect) / MAP_HALF_WIDTH)
    map.scale.setScalar(scale)
    map.position.y = -0.42 * scale
    land.material.uniforms.uScale.value = clamp((scale * height) / 290, 0.8, 1.2)
    if (reducedMotion) draw(0)
  }

  /* ---------- Gambar ---------- */
  const pointer = new Vector2()
  const lean = new Vector2()
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return
    const rect = host.getBoundingClientRect()
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, ((e.clientY - rect.top) / rect.height) * 2 - 1)
  }
  const onLeave = () => pointer.set(0, 0)

  function draw(dt) {
    time.value += dt
    reveal.value = Math.min(1, reveal.value + dt / 1.5)
    ripple.value.z += dt
    if (!reducedMotion) fly(dt)
    placePlane(dt)
    plane.scale.setScalar(PLANE_SCALE * smooth(0.4, 1, reveal.value))

    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 4)
    const here = at === target ? at : -1
    rings.forEach(({ pad, pulse }, i) => {
      const lit = here === i ? 1 : 0
      const value = i === 0 ? 'x' : 'y'
      glow.value[value] += (lit - glow.value[value]) * ease
      const g = glow.value[value]
      pad.material.color.set(0xffffff).lerp(accent.value, g)
      pad.material.opacity = (0.45 + 0.55 * g) * reveal.value
      const beat = (time.value * 0.5 + i * 0.5) % 1
      pulse.scale.setScalar(0.17 + beat * 0.42)
      pulse.material.color.copy(pad.material.color)
      pulse.material.opacity = reducedMotion ? 0 : (1 - beat) ** 2 * (0.25 + 0.5 * g) * reveal.value
    })

    lean.lerp(pointer, ease)
    map.rotation.set(TILT + lean.y * 0.12, 0, Math.sin(time.value * 0.4) * 0.035 + lean.x * 0.16)
    renderer.render(scene, camera)
    setLabels()
  }

  const sizeObserver = new ResizeObserver(resize)

  resize()
  setLabels()
  const stopLoop = reducedMotion ? null : createLoop({ renderer, scene, camera, host, draw, threshold: 0.3 })
  sizeObserver.observe(host)
  canvas.addEventListener('webglcontextlost', onLost)
  if (!reducedMotion) {
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerleave', onLeave)
  }

  return {
    // Pengunjung memilih kota: pesawat ke sana, lalu berhenti bolak-balik sendiri
    travelTo(i) {
      auto = false
      onDepart(i) // langsung menyala, walau pesawat masih harus mendarat dulu
      if (reducedMotion) {
        at = target = i
        draw(0)
      } else if (at !== target) queued = i === target ? -1 : i
      else if (i !== at) depart(i)
      else ripple.value.set(cities[i].x, cities[i].y, 0)
    },
    dispose() {
      stopLoop?.()
      sizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
      scene.traverse((object) => {
        object.geometry?.dispose()
        object.material?.map?.dispose()
        object.material?.dispose()
      })
      reflections.dispose()
      renderer.dispose()
      for (const label of labels) label?.removeAttribute('style')
    },
  }
}
