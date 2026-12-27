import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { createRocket, createStreak } from './rocket'
import { createReflections, MAX_PIXEL_RATIO } from './shared'

const PLANET_RADIUS = 1.25
const ORBIT_RADIUS = 1.95
const ROCKET_SCALE = 0.66
const CAMERA_Z = 9
const CAMERA_FOV = 35
const HALF_HEIGHT = Math.tan((CAMERA_FOV * Math.PI) / 360) * CAMERA_Z

const rand = (min, max) => min + Math.random() * (max - min)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

/* ---------- Partikel ---------- */

const pointVertex = /* glsl */ `
  attribute vec3 aScatter;
  attribute vec3 aStyle; // x: ukuran, y: alpha, z: jeda animasi
  uniform float uForm;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform float uLit;
  uniform float uHover;
  uniform float uAspect;
  uniform vec2 uPointer;
  varying float vAlpha;

  void main() {
    // uForm 0 = berserakan di angkasa, 1 = menyatu jadi planet
    float form = smoothstep(0.0, 1.0, clamp(uForm * 1.5 - aStyle.z * 0.5, 0.0, 1.0));
    vec4 mv = modelViewMatrix * vec4(mix(aScatter, position, form), 1.0);
    gl_Position = projectionMatrix * mv;

    // Partikel menyingkir dari kursor
    vec2 aspect = vec2(uAspect, 1.0);
    vec2 away = (gl_Position.xy / gl_Position.w - uPointer) * aspect;
    float push = exp(-dot(away, away) * 45.0) * 0.09 * uHover;
    gl_Position.xy += away / (length(away) + 0.001) / aspect * push * gl_Position.w;

    vec3 n = normalize(normalMatrix * position);
    float light = max(dot(n, normalize(vec3(-0.6, 0.65, 0.5))), 0.0);
    vAlpha = aStyle.y * mix(1.0, 0.1 + 1.1 * light, uLit * form) * mix(0.35, 1.0, form);
    gl_PointSize = aStyle.x * uPixelRatio * uScale * (${CAMERA_Z.toFixed(1)} / -mv.z);
  }
`

const pointFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(uColor, smoothstep(0.5, 0.25, d) * vAlpha * uOpacity);
  }
`

const buildPoints = (count, place) => {
  const position = new Float32Array(count * 3)
  const scatter = new Float32Array(count * 3)
  const style = new Float32Array(count * 3)
  const p = new Vector3()
  const s = new Vector3()

  for (let i = 0; i < count; i++) {
    const [size, alpha] = place(i, p)
    p.toArray(position, i * 3)
    s.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2.5, 7))
    s.toArray(scatter, i * 3)
    style.set([size, alpha, Math.random()], i * 3)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('aScatter', new BufferAttribute(scatter, 3))
  geometry.setAttribute('aStyle', new BufferAttribute(style, 3))
  return geometry
}

const planetPoints = (count) =>
  buildPoints(count, (i, p) => {
    const y = 1 - (2 * (i + 0.5)) / count
    const r = Math.sqrt(1 - y * y)
    const a = i * Math.PI * (3 - Math.sqrt(5))
    p.set(Math.cos(a) * r, y, Math.sin(a) * r)
    // Pola "benua" sederhana dari gabungan gelombang sinus
    const noise =
      Math.sin(p.x * 3.1 + 1.3) * Math.cos(p.y * 4.2 + p.z * 1.7) +
      0.6 * Math.sin(p.z * 5.3 + p.x * 3.7 + 2.1) +
      0.3 * Math.sin(p.y * 11 + p.x * 6)
    p.multiplyScalar(PLANET_RADIUS)
    return noise > 0.15 ? [rand(2.4, 3.3), 1] : [rand(1.2, 1.7), 0.4]
  })

const ringPoints = (count) =>
  buildPoints(count, (_, p) => {
    // Dua pita dengan celah di tengah, seperti Saturnus
    const inner = Math.random() < 0.62
    const r = inner ? rand(1.62, 2.06) : rand(2.18, 2.45)
    const a = rand(0, Math.PI * 2)
    p.set(Math.cos(a) * r, rand(-0.012, 0.012), Math.sin(a) * r)
    return [rand(1.3, 2.7), rand(0.35, inner ? 1 : 0.65)]
  })

/* ---------- Bola inti & atmosfer ---------- */

const rimMaterial = (options, body) =>
  new ShaderMaterial({
    transparent: true,
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float light = clamp(dot(vNormal, normalize(vec3(-0.6, 0.65, 0.5))) + 0.25, 0.0, 1.0);
        float facing = abs(dot(vNormal, vView));
        ${body}
      }
    `,
    ...options,
  })

/* ---------- Scene ---------- */

export function createPlanetScene(canvas, host) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const small = window.innerWidth <= 768

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  // Hanya berpengaruh ke roket; partikel & planet memakai shader sendiri
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)

  const scene = new Scene()
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 40)
  camera.position.z = CAMERA_Z

  const shared = {
    uForm: { value: 0 },
    uPixelRatio: { value: 1 },
    uScale: { value: 1 },
    uHover: { value: 0 },
    uAspect: { value: 1 },
    uPointer: { value: new Vector2(9, 9) },
    uOpacity: { value: 1 },
  }
  const pointMaterial = (color, lit) =>
    new ShaderMaterial({
      uniforms: { ...shared, uColor: { value: new Color(color) }, uLit: { value: lit } },
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      transparent: true,
      depthWrite: false,
    })

  const root = new Group() // posisi di layar + kemiringan mengikuti mouse
  const system = new Group() // kemiringan sumbu planet
  system.rotation.set(0.32, 0, -0.38)
  root.add(system)
  scene.add(root)

  const planet = new Points(planetPoints(small ? 3200 : 7000), pointMaterial('#ffffff', 1))
  const ring = new Points(ringPoints(small ? 1800 : 4200), pointMaterial('#e4e4ee', 0))
  planet.renderOrder = ring.renderOrder = 2
  // Partikel bergerak di shader, jadi batas aslinya tidak berlaku untuk culling
  planet.frustumCulled = ring.frustumCulled = false
  system.add(planet, ring)

  // Bola gelap di dalam: menutupi partikel sisi belakang supaya planet terasa padat
  const core = new Mesh(
    new SphereGeometry(PLANET_RADIUS * 0.985, 48, 32),
    rimMaterial({}, `
      float rim = pow(1.0 - facing, 3.0) * light;
      gl_FragColor = vec4(vec3(0.02 + 0.05 * light + rim * 0.55), uOpacity);
    `)
  )
  core.renderOrder = 1
  const atmosphere = new Mesh(
    new SphereGeometry(PLANET_RADIUS * 1.16, 48, 32),
    rimMaterial({ side: BackSide, depthWrite: false, blending: AdditiveBlending }, `
      float back = clamp(dot(-vNormal, normalize(vec3(-0.6, 0.65, 0.5))) * -1.0 + 0.45, 0.0, 1.0);
      gl_FragColor = vec4(vec3(1.0), pow(facing, 3.0) * back * 0.9 * uOpacity);
    `)
  )
  system.add(core, atmosphere)

  // Orbit roket: poros diputar, jadi roket + ekornya ikut berkeliling
  const orbitPlane = new Group()
  orbitPlane.rotation.set(-0.5, 0, 0.62)
  const orbit = new Group()
  orbitPlane.add(orbit)
  root.add(orbitPlane)
  const flameTime = { value: 0 }
  const { rocket, flicker } = createRocket(flameTime, Math.min(8, renderer.capabilities.getMaxAnisotropy()))
  rocket.position.x = ORBIT_RADIUS
  rocket.rotation.x = -Math.PI / 2
  orbit.add(rocket)

  const streak = createStreak(ORBIT_RADIUS, 0.3, 1.5)
  orbit.add(streak)

  const TRAIL = small ? 90 : 170
  const trail = new Points(
    buildPoints(TRAIL, (i, p) => {
      const k = i / TRAIL
      const a = 0.42 + k * 1.15
      const spread = 0.012 + k * 0.06
      p.set(
        Math.cos(a) * ORBIT_RADIUS + rand(-spread, spread),
        rand(-spread, spread),
        Math.sin(a) * ORBIT_RADIUS + rand(-spread, spread)
      )
      return [rand(1.2, 3.2) * (1 - k * 0.5), (1 - k) ** 2 * rand(0.4, 1)]
    }),
    pointMaterial('#ffa864', 0)
  )
  trail.renderOrder = 2
  trail.frustumCulled = false
  orbit.add(trail)

  const reflections = createReflections(renderer)
  scene.environment = reflections.texture
  scene.add(new HemisphereLight(0xffffff, 0x30304a, 0.5))
  const sun = new DirectionalLight(0xffffff, 2.8)
  sun.position.set(-4, 4.5, 4)
  scene.add(sun)

  /* ---------- Interaksi ---------- */
  const pointer = new Vector2(9, 9)
  const tilt = new Vector2()
  let hoverTarget = 0
  let dragging = false
  let lastX = 0
  let spin = 0
  let rect = host.getBoundingClientRect()
  let scrollFade = 0

  const updateScroll = () => {
    rect = host.getBoundingClientRect()
    scrollFade = clamp01(-rect.top / (rect.height * 0.85))
  }

  const resize = () => {
    updateScroll()
    const { width, height } = rect
    const aspect = width / height
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    const halfWidth = HALF_HEIGHT * aspect
    // Lebar: planet di ruang kosong sebelah kanan. Sempit: kecil di pojok kanan atas.
    const wide = aspect > 1.05
    const scale = wide ? Math.min(1, halfWidth / 4.1) : 0.42
    root.position.set(wide ? halfWidth * 0.49 : halfWidth * 0.5, wide ? 0.05 : HALF_HEIGHT * 0.54, 0)
    root.scale.setScalar(scale)
    shared.uScale.value = (height / 900) * (wide ? scale : 0.72)
    shared.uPixelRatio.value = pixelRatio
    shared.uAspect.value = aspect
    if (reducedMotion) renderer.render(scene, camera)
  }

  const isNearPlanet = () => {
    const x = (pointer.x * HALF_HEIGHT * camera.aspect - root.position.x) / root.scale.x
    const y = (pointer.y * HALF_HEIGHT - root.position.y) / root.scale.x
    return Math.hypot(x, y) < 2.3
  }

  const onPointerMove = (e) => {
    if (e.pointerType !== 'mouse') return
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2)
    hoverTarget = 1
    if (dragging) {
      spin += (e.clientX - lastX) * 0.004
      lastX = e.clientX
    }
  }
  const onMouseDown = (e) => {
    if (e.button !== 0 || e.target.closest('a, button') || !isNearPlanet()) return
    e.preventDefault() // supaya teks tidak ikut terseleksi saat planet diputar
    dragging = true
    lastX = e.clientX
  }
  const onMouseUp = () => {
    dragging = false
  }
  const onLeave = () => {
    hoverTarget = 0
  }

  /* ---------- Loop ---------- */
  let raf = null
  let last = 0
  let elapsed = 0
  let intro = reducedMotion ? 1 : 0
  let slowFrames = 0

  const draw = (dt) => {
    elapsed += dt
    intro = Math.min(1, intro + dt / 2.4)
    // Menyatu saat halaman dibuka, buyar lagi jadi bintang saat di-scroll
    const form = (1 - (1 - intro) ** 3) * (1 - scrollFade)
    shared.uForm.value = form
    shared.uOpacity.value = 1 - scrollFade * 0.6
    const solid = clamp01((form - 0.7) / 0.2)
    // Roket baru muncul setelah planet padat, supaya tidak tembus pandang dari baliknya
    const launch = clamp01((form - 0.9) / 0.1)
    core.material.uniforms.uOpacity.value = solid
    atmosphere.material.uniforms.uOpacity.value = solid
    core.visible = atmosphere.visible = solid > 0

    spin *= Math.exp(-dt * 2.5)
    planet.rotation.y += dt * 0.12 + spin * Math.min(1, dt * 14)
    ring.rotation.y += dt * 0.05 + spin * Math.min(1, dt * 7)

    const ease = 1 - Math.exp(-dt * 4)
    tilt.x += ((hoverTarget ? pointer.x : 0) - tilt.x) * ease
    tilt.y += ((hoverTarget ? pointer.y : 0) - tilt.y) * ease
    root.rotation.set(-tilt.y * 0.16, tilt.x * 0.22, 0)
    shared.uPointer.value.copy(pointer)
    shared.uHover.value += (hoverTarget - shared.uHover.value) * ease

    orbit.rotation.y = 0.6 + elapsed * 0.42
    rocket.rotation.y = elapsed * 0.6
    rocket.rotation.z = Math.sin(elapsed * 1.3) * 0.06
    rocket.scale.setScalar(Math.max(0.001, ROCKET_SCALE * launch))
    rocket.visible = trail.visible = streak.visible = launch > 0
    streak.material.uniforms.uOpacity.value = launch
    flameTime.value = elapsed
    flicker(elapsed)

    renderer.render(scene, camera)
  }

  const loop = (now) => {
    raf = requestAnimationFrame(loop)
    const delta = now - last
    if (delta < 10) return // layar 120/144 Hz tidak perlu digambar tiap frame
    last = now
    // Perangkat lambat: turunkan resolusi, bukan kelancarannya
    slowFrames = delta > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    if (slowFrames > 40 && pixelRatio > 0.8) {
      slowFrames = 0
      pixelRatio = Math.max(0.75, pixelRatio * 0.75)
      resize()
    }
    draw(Math.min(delta / 1000, 0.05))
  }

  let inView = false
  const sync = () => {
    cancelAnimationFrame(raf)
    if (inView && !document.hidden && !reducedMotion) {
      last = performance.now()
      raf = requestAnimationFrame(loop)
    }
  }
  const viewObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    sync()
  })
  const sizeObserver = new ResizeObserver(resize)

  resize()
  draw(0)
  viewObserver.observe(host)
  sizeObserver.observe(host)
  document.addEventListener('visibilitychange', sync)
  if (!reducedMotion) {
    window.addEventListener('scroll', updateScroll, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('mouseleave', onLeave)
    host.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)
  }

  return () => {
    cancelAnimationFrame(raf)
    viewObserver.disconnect()
    sizeObserver.disconnect()
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('scroll', updateScroll)
    window.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('mouseleave', onLeave)
    host.removeEventListener('mousedown', onMouseDown)
    window.removeEventListener('mouseup', onMouseUp)
    scene.traverse((object) => {
      object.geometry?.dispose()
      object.material?.map?.dispose()
      object.material?.dispose()
    })
    reflections.dispose()
    renderer.dispose()
  }
}
