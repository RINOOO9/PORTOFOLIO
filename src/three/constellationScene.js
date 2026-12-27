import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { createAstronaut } from './astronaut'
import { clamp, createLoop, createReflections, MAX_PIXEL_RATIO, orient } from './shared'

/* Rasi bintang skill di About Me.
   Dilihat dari depan, ketujuh bintang membentuk huruf R. Kedalamannya berbeda-beda,
   jadi hurufnya buyar saat diputar dan menyatu lagi saat dilepas.
   Astronot melayang menelusuri hurufnya: putaran pertama menggambar garisnya,
   putaran berikutnya hanya menyalakan bintang yang dilewati. */

const CAMERA_Z = 10
const FOV = 30
const HALF_HEIGHT = Math.tan((FOV * Math.PI) / 360) * CAMERA_Z
const LETTER_HEIGHT = 3.7
const ORANGE = '#ff8a50'

// x & y: posisi di huruf R (0-1), z: kedalaman, order: urutan dilewati cahaya
const STARS = [
  { x: 0, y: 0, z: 0.9, size: 0.8, order: 0 }, // kaki kiri
  { x: 0, y: 0.52, z: -0.7, size: 0.9, order: 1 }, // tengah kiri
  { x: 0, y: 1, z: 0.6, size: 1, order: 2 }, // kiri atas
  { x: 0.68, y: 0.97, z: -1, size: 1.2, order: 3 }, // kanan atas
  { x: 1, y: 0.74, z: 0.8, size: 1.1, order: 4 }, // lengkung kanan
  { x: 0.64, y: 0.5, z: -0.2, size: 1, order: 5 }, // lengkung bawah
  { x: 1.02, y: 0, z: -0.9, size: 0.85, order: 6 }, // kaki kanan
]
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 1]]
const LAST = STARS.length - 1
const ASTRONAUT_SCALE = 0.56
// Muncul & menghilang di dekat huruf, supaya tidak terpotong tepi canvas
const FLIGHT_START = -0.3
const FLIGHT_END = LAST + 0.4
const PAUSE = 4

const rand = (min, max) => min + Math.random() * (max - min)

const starMaterial = (uniforms) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aHot;    // 0-1: sedang disorot
      attribute float aFlare;  // 0-1: baru dilewati cahaya
      attribute float aShow;   // 0-1: animasi muncul
      uniform float uPixelRatio;
      uniform float uScale;
      varying float vHot;
      varying float vFlare;
      varying float vShow;
      void main() {
        vHot = aHot;
        vFlare = aFlare;
        vShow = aShow;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 98.0 * aSize * (1.0 + aHot * 0.7 + aFlare * 0.35) * uScale * uPixelRatio;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      varying float vHot;
      varying float vFlare;
      varying float vShow;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float d = length(p);
        float core = smoothstep(0.13, 0.07, d);
        float halo = exp(-d * 7.0) * (0.55 + 0.6 * vFlare + 0.6 * vHot);
        // Sinar silang tipis seperti foto teleskop
        float spikes = exp(-abs(p.x) * 55.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 55.0) * exp(-abs(p.x) * 5.0);
        spikes *= 0.5 + 0.5 * vFlare + 0.5 * vHot;
        float edge = smoothstep(1.0, 0.6, d);
        vec3 color = mix(vec3(1.0), uAccent, clamp(vHot + vFlare * 0.6, 0.0, 1.0) * (1.0 - core * 0.7));
        gl_FragColor = vec4(color, (core + halo + spikes) * edge * vShow);
      }
    `,
  })

// Garis berupa pita tipis setebal piksel layar, supaya tetap halus di semua layar
const lineMaterial = (uniforms) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aOther;
      attribute vec3 aInfo; // x: 0 awal / 1 akhir, y: sisi pita, z: urutan
      attribute float aHot;
      uniform vec2 uResolution;
      varying float vAlong;
      varying float vSide;
      varying float vOrder;
      varying float vHot;
      varying float vLength;
      void main() {
        vec4 here = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 there = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0);
        vec2 delta = (there.xy / there.w - here.xy / here.w) * uResolution * 0.5;
        delta *= aInfo.x > 0.5 ? -1.0 : 1.0;
        vLength = length(delta);
        vec2 dir = delta / max(vLength, 0.001);
        here.xy += vec2(-dir.y, dir.x) * aInfo.y * 2.5 / (uResolution * 0.5) * here.w;
        vAlong = aInfo.x;
        vSide = aInfo.y;
        vOrder = aInfo.z;
        vHot = aHot;
        gl_Position = here;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      uniform float uReveal;
      uniform float uPulse;
      varying float vAlong;
      varying float vSide;
      varying float vOrder;
      varying float vHot;
      varying float vLength;
      void main() {
        // Garis berhenti sebelum menyentuh bintang, seperti di peta bintang
        float px = vAlong * vLength;
        float gap = smoothstep(13.0, 17.0, px) * smoothstep(13.0, 17.0, vLength - px);
        float at = vOrder + vAlong;
        float drawn = smoothstep(0.0, 0.03, uReveal - at);
        float behind = uPulse - at;
        float comet = behind > 0.0 ? exp(-behind * 2.6) : 0.0;
        float across = abs(vSide) * 2.5;
        float hair = smoothstep(1.1, 0.3, across);
        float glow = exp(-across * 1.1) * (comet + vHot * 0.5);
        float alpha = hair * (0.5 + 0.6 * comet + 0.55 * vHot) + glow * 0.6;
        vec3 color = mix(vec3(1.0), uAccent, clamp(comet * 1.2 + vHot, 0.0, 1.0));
        gl_FragColor = vec4(color, alpha * gap * drawn);
      }
    `,
  })

const dustMaterial = (uniforms) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aStyle; // ukuran, terang, fase kedip
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uFade;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vAlpha = aStyle.y * (0.65 + 0.35 * sin(uTime * 1.4 + aStyle.z)) * uFade;
        gl_PointSize = aStyle.x * uPixelRatio * (${CAMERA_Z.toFixed(1)} / -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.2, d) * vAlpha);
      }
    `,
  })

/**
 * @param canvas  elemen canvas
 * @param host    pembungkus; ukuran & sentuhan dibaca dari sini
 * @param labels  elemen HTML nama skill, urutannya sama dengan STARS
 * @param onLost  dipanggil kalau WebGL mati, supaya daftar biasa ditampilkan lagi
 */
export function createConstellation(canvas, host, labels, onLost) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  // Hanya berpengaruh ke astronot
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40)
  camera.position.z = CAMERA_Z
  const sky = new Group()
  scene.add(sky)

  const accent = { value: new Color(ORANGE) }
  const time = { value: 0 }
  const ratio = { value: pixelRatio }

  const count = STARS.length
  const starGeometry = new BufferGeometry()
  const starAttr = (size) => new BufferAttribute(new Float32Array(count * size), size)
  const starPosition = starAttr(3)
  const starHot = starAttr(1)
  const starFlare = starAttr(1)
  const starShow = starAttr(1)
  starGeometry.setAttribute('position', starPosition)
  starGeometry.setAttribute('aSize', new BufferAttribute(new Float32Array(STARS.map((s) => s.size)), 1))
  starGeometry.setAttribute('aHot', starHot)
  starGeometry.setAttribute('aFlare', starFlare)
  starGeometry.setAttribute('aShow', starShow)
  const starScale = { value: 1 }
  const stars = new Points(starGeometry, starMaterial({ uAccent: accent, uPixelRatio: ratio, uScale: starScale }))
  stars.renderOrder = 2

  const lineGeometry = new BufferGeometry()
  const vertices = EDGES.length * 4
  const linePosition = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const lineOther = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const lineInfo = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const lineHot = new BufferAttribute(new Float32Array(vertices), 1)
  const index = []
  EDGES.forEach(([from], e) => {
    const v = e * 4
    ;[[0, -1], [0, 1], [1, -1], [1, 1]].forEach(([end, side], i) => {
      lineInfo.setXYZ(v + i, end, side, STARS[from].order)
    })
    index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
  })
  lineGeometry.setIndex(index)
  lineGeometry.setAttribute('position', linePosition)
  lineGeometry.setAttribute('aOther', lineOther)
  lineGeometry.setAttribute('aInfo', lineInfo)
  lineGeometry.setAttribute('aHot', lineHot)
  const lineUniforms = {
    uAccent: accent,
    uResolution: { value: new Vector2(1, 1) },
    uReveal: { value: 0 },
    uPulse: { value: -1 },
  }
  const lines = new Mesh(lineGeometry, lineMaterial(lineUniforms))
  lines.renderOrder = 1

  // Debu bintang di sekeliling, supaya kedalamannya terasa saat diputar
  const DUST = 170
  const dustGeometry = new BufferGeometry()
  const dustPosition = new Float32Array(DUST * 3)
  const dustStyle = new Float32Array(DUST * 3)
  for (let i = 0; i < DUST; i++) {
    const a = rand(0, Math.PI * 2)
    const r = Math.sqrt(Math.random()) * 2.5
    dustPosition.set([Math.cos(a) * r * 1.1, Math.sin(a) * r, rand(-2.2, 1.6)], i * 3)
    dustStyle.set([rand(1, 2.6), rand(0.12, 0.6), rand(0, 6.28)], i * 3)
  }
  dustGeometry.setAttribute('position', new BufferAttribute(dustPosition, 3))
  dustGeometry.setAttribute('aStyle', new BufferAttribute(dustStyle, 3))
  const dustFade = { value: 0 }
  const dust = new Points(dustGeometry, dustMaterial({ uTime: time, uPixelRatio: ratio, uFade: dustFade }))
  stars.frustumCulled = lines.frustumCulled = dust.frustumCulled = false
  sky.add(dust, lines, stars)

  const reflections = createReflections(renderer)
  scene.environment = reflections.texture
  const sun = new DirectionalLight(0xffffff, 2.8)
  sun.position.set(-4, 4.5, 4)
  scene.add(sun, new HemisphereLight(0xffffff, 0x30304a, 0.5))
  const { astronaut, animate } = createAstronaut()
  astronaut.visible = false
  const heading = new Group() // arah melayang; astronotnya sendiri bergoyang di dalamnya
  heading.add(astronaut)
  sky.add(heading)

  /* ---------- Tata letak ---------- */
  const points = STARS.map(() => new Vector3())
  let width = 1
  let height = 1
  let labelWidths = []

  const resize = () => {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    lineUniforms.uResolution.value.set(width, height)
    labelWidths = labels.map((label) => label.offsetWidth)

    const perPixel = (HALF_HEIGHT * 2) / height
    // Lebar huruf menyesuaikan ruang yang tersisa setelah nama skill di kiri & kanan
    const side = (test) => Math.max(...labelWidths.filter((_, i) => test(STARS[i].x)))
    const left = side((x) => x === 0) - 22
    const right = side((x) => x >= 1) - 22
    const room = width - left - right - 24
    const letterWidth = clamp(room, 110, height * 0.52)
    const start = -width / 2 + left + (width - left - right - letterWidth) / 2
    starScale.value = width < 420 ? 0.85 : 1

    // Huruf yang sempit dibuat lebih dangkal, kalau tidak bentuknya cepat hilang saat bergoyang
    const flatten = clamp((letterWidth * perPixel) / 2.4, 0.4, 1)
    STARS.forEach((s, i) => {
      const z = s.z * flatten
      // Dibagi perspektif supaya dari depan hurufnya tetap pas walau kedalamannya beda
      const depth = (CAMERA_Z - z) / CAMERA_Z
      points[i].set((start + s.x * letterWidth) * perPixel * depth, (s.y - 0.5) * LETTER_HEIGHT * depth, z)
      starPosition.setXYZ(i, points[i].x, points[i].y, points[i].z)
    })
    EDGES.forEach(([a, b], e) => {
      for (let i = 0; i < 4; i++) {
        const [here, there] = i < 2 ? [points[a], points[b]] : [points[b], points[a]]
        linePosition.setXYZ(e * 4 + i, here.x, here.y, here.z)
        lineOther.setXYZ(e * 4 + i, there.x, there.y, there.z)
      }
    })
    starPosition.needsUpdate = linePosition.needsUpdate = lineOther.needsUpdate = true
    if (reducedMotion) draw(0)
  }

  /* ---------- Interaksi ---------- */
  let hot = -1
  let yaw = 0
  let pitch = 0
  let yawSpeed = 0
  let pitchSpeed = 0
  let pointerId = null
  let dragging = false
  let startX = 0
  let startY = 0
  let lastX = 0
  let lastY = 0
  let moved = false

  const onDown = (e) => {
    if (e.button !== 0 || pointerId !== null) return
    pointerId = e.pointerId
    startX = lastX = e.clientX
    startY = lastY = e.clientY
    moved = false
  }
  const onMove = (e) => {
    if (e.pointerId !== pointerId) return
    if (!dragging) {
      // Geseran kecil tetap dihitung sebagai ketukan
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < 6) return
      dragging = moved = true
      host.setPointerCapture(pointerId)
      host.classList.add('is-dragging')
    }
    yawSpeed = (e.clientX - lastX) * 0.4
    pitchSpeed = (e.clientY - lastY) * 0.3
    yaw = clamp(yaw + (e.clientX - lastX) * 0.007, -1.25, 1.25)
    pitch = clamp(pitch + (e.clientY - lastY) * 0.005, -0.7, 0.7)
    lastX = e.clientX
    lastY = e.clientY
  }
  const onUp = (e) => {
    if (e.pointerId !== pointerId) return
    pointerId = null
    dragging = false
    host.classList.remove('is-dragging')
  }
  // Selesai memutar bukan berarti memilih bintang
  const onClick = (e) => {
    if (!moved) return
    e.stopPropagation()
    e.preventDefault()
    moved = false
  }

  /* ---------- Gambar ---------- */
  const euler = new Euler()
  const projected = new Vector3()
  let elapsed = 0
  let reveal = 0
  let flight = FLIGHT_START
  let firstFlight = true

  const FRONT = new Vector3(0, 0, 1) // wajahnya selalu ke arah pengunjung
  const from = new Vector3()
  const to = new Vector3()
  const direction = new Vector3()
  const aim = new Quaternion()

  const fly = (dt) => {
    flight += dt * (firstFlight ? 1.7 : 1)
    if (flight >= FLIGHT_END) {
      // Astronot hilang, tapi `flight` jalan terus supaya jejak cahayanya memudar
      firstFlight = false
      astronaut.visible = false
      if (flight >= FLIGHT_END + PAUSE) flight = FLIGHT_START
      return
    }
    // Sebelum bintang pertama & sesudah bintang terakhir: lanjut lurus keluar dari huruf
    const step = clamp(Math.floor(flight), 0, LAST - 1)
    from.copy(points[step])
    to.copy(points[step + 1])
    direction.subVectors(to, from).normalize()
    heading.position.lerpVectors(from, to, flight - step)
    heading.position.z += 0.3 // di depan garis & bintang
    orient(aim, direction, FRONT)
    if (astronaut.visible) heading.quaternion.slerp(aim, 1 - Math.exp(-dt * 5))
    else heading.quaternion.copy(aim)
    astronaut.visible = true
    astronaut.rotation.y = Math.sin(elapsed * 1.1) * 0.55
    const size = clamp(Math.min((flight - FLIGHT_START) * 2.2, (FLIGHT_END - flight) * 2.2), 0.001, 1)
    astronaut.scale.setScalar(ASTRONAUT_SCALE * starScale.value * size)
    animate(elapsed)
  }

  const setLabels = () => {
    sky.updateMatrixWorld()
    labels.forEach((label, i) => {
      projected.copy(points[i]).applyMatrix4(sky.matrixWorld)
      const near = clamp((projected.z + 1.6) / 3.2, 0, 1)
      projected.project(camera)
      const x = (projected.x * 0.5 + 0.5) * width
      const y = (0.5 - projected.y * 0.5) * height
      // Tiap tombol menutupi bintangnya juga (22px), jadi bintang bisa langsung disentuh
      const wanted = STARS[i].x === 0 ? x - labelWidths[i] + 22 : x - 22
      const left = clamp(wanted, 0, Math.max(0, width - labelWidths[i]))
      label.style.transform = `translate(${left.toFixed(1)}px, ${(y - 22).toFixed(1)}px)`
      label.style.opacity = (starShow.getX(i) * (hot === i ? 1 : 0.62 + 0.38 * near)).toFixed(3)
    })
  }

  function draw(dt) {
    elapsed += dt
    time.value = elapsed
    if (!reducedMotion && dt) fly(dt)
    reveal = reducedMotion || !firstFlight ? LAST + 2 : Math.max(0, flight)
    lineUniforms.uReveal.value = reveal
    dustFade.value = reducedMotion ? 1 : Math.min(1, elapsed)
    const pulse = reducedMotion ? -1 : flight
    lineUniforms.uPulse.value = pulse

    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 9)
    STARS.forEach((s, i) => {
      starHot.setX(i, starHot.getX(i) + ((hot === i ? 1 : 0) - starHot.getX(i)) * ease)
      const since = pulse - s.order
      starFlare.setX(i, since > 0 ? Math.exp(-since * 2.2) : 0)
      starShow.setX(i, clamp((reveal - s.order) * 4, 0, 1))
    })
    EDGES.forEach(([a, b], e) => {
      for (let i = 0; i < 4; i++) lineHot.setX(e * 4 + i, Math.max(starHot.getX(a), starHot.getX(b)))
    })
    starHot.needsUpdate = starFlare.needsUpdate = starShow.needsUpdate = lineHot.needsUpdate = true

    if (!dragging && dt) {
      // Lanjut berputar sedikit, lalu pelan-pelan kembali membentuk huruf R
      yaw += yawSpeed * dt
      pitch += pitchSpeed * dt
      yawSpeed *= Math.exp(-dt * 4)
      pitchSpeed *= Math.exp(-dt * 4)
      const back = Math.exp(-dt * 1.3)
      yaw = clamp(yaw * back, -1.25, 1.25)
      pitch = clamp(pitch * back, -0.7, 0.7)
    }
    const idle = reducedMotion ? 0 : Math.min(1, elapsed / 3)
    euler.set(pitch + Math.sin(elapsed * 0.43) * 0.08 * idle, yaw + Math.sin(elapsed * 0.55) * 0.26 * idle, 0)
    sky.rotation.copy(euler)
    renderer.render(scene, camera)
    setLabels()
  }

  const sizeObserver = new ResizeObserver(resize)
  const onContextLost = () => onLost()

  resize()
  setLabels()
  const stopLoop = reducedMotion ? null : createLoop({ renderer, scene, camera, host, draw, threshold: 0.15 })
  sizeObserver.observe(host)
  canvas.addEventListener('webglcontextlost', onContextLost)
  host.addEventListener('click', onClick, true)
  if (!reducedMotion) {
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    window.addEventListener('pointerup', onUp)
  }

  return {
    highlight(i) {
      hot = i
      if (reducedMotion) draw(0)
    },
    dispose() {
      stopLoop?.()
      sizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      host.removeEventListener('click', onClick, true)
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      window.removeEventListener('pointerup', onUp)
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
