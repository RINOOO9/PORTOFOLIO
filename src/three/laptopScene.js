import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  QuadraticBezierCurve3,
  Raycaster,
  Scene,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { clamp, createLoop, createReflections, MAX_PIXEL_RATIO, smooth } from './shared'

/* Laptop di bagian Projects: tiap proyek berupa ikon aplikasi yang melayang di sekitarnya.
   Ikon yang dipilih terbang masuk ke layar, dan ikon sebelumnya keluar lagi ke tempatnya. */

const FOV = 28
const WIDTH = 3.5
const DEPTH = 2.35
const LID = 2.3
const SCREEN = [3.3, 2.0625] // 16:10
const TILE = 0.94
const FLIGHT = 1.15 // detik
const OPEN = -0.24 // sudut layar saat terbuka

/* ---------- Bentuk dasar ---------- */

const roundedShape = (w, h, r) => {
  const x = w / 2
  const y = h / 2
  const shape = new Shape()
  shape.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
  shape.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
  shape.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r)
  shape.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
  return shape
}

// Lempeng bersudut bulat, tebalnya di sumbu Z dan berpusat di 0
const slab = (w, h, depth, radius, bevel) => {
  const geometry = new ExtrudeGeometry(roundedShape(w - bevel * 2, h - bevel * 2, radius), {
    depth: depth - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  })
  return geometry.translate(0, 0, -depth / 2 + bevel)
}

/* ---------- Gambar logo ---------- */

const toTexture = (canvas, renderer) => {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  return texture
}

const makeCanvas = (width, height) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return [canvas, canvas.getContext('2d')]
}

const contain = (ctx, { image, box }, x, y, w, h) => {
  const scale = Math.min(w / box.w, h / box.h)
  const width = box.w * scale
  const height = box.h * scale
  ctx.drawImage(image, box.x, box.y, box.w, box.h, x + (w - width) / 2, y + (h - height) / 2, width, height)
}

// Baca logo: warna latarnya (dari pojok) dan letak isinya, supaya ruang kosong di pinggir gambar
// tidak membuat logonya terlihat kecil
const readLogo = (image) => {
  const scale = Math.min(1, 240 / image.width)
  const width = Math.round(image.width * scale)
  const height = Math.round(image.height * scale)
  const [, ctx] = makeCanvas(width, height)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(image, 0, 0, width, height)
  const { data } = ctx.getImageData(0, 0, width, height)
  const at = (x, y) => (y * width + x) * 4
  const inset = Math.round(width * 0.04) // tepi gambar dilewati: sering ada sisa garis tangkapan layar
  const [r, g, b] = data.slice(at(inset, inset))
  let [left, top, right, bottom] = [width, height, 0, 0]
  for (let y = inset; y < height - inset; y++) {
    for (let x = inset; x < width - inset; x++) {
      const i = at(x, y)
      if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 70) continue
      left = Math.min(left, x)
      right = Math.max(right, x + 1)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y + 1)
    }
  }
  if (right <= left) [left, top, right, bottom] = [0, 0, width, height]
  return {
    image,
    box: { x: left / scale, y: top / scale, w: (right - left) / scale, h: (bottom - top) / scale },
    css: `rgb(${r}, ${g}, ${b})`,
    dark: r + g + b < 380,
  }
}

const drawTile = (logo) => {
  const [canvas, ctx] = makeCanvas(256, 256)
  ctx.beginPath()
  ctx.roundRect(0, 0, 256, 256, 56)
  ctx.clip()
  ctx.fillStyle = logo.css
  ctx.fillRect(0, 0, 256, 256)
  contain(ctx, logo, 26, 26, 204, 204)
  return canvas
}

// Tampilan browser; `shot` = tangkapan layar yang memenuhi halaman, tanpa itu logonya di tengah
const drawScreen = (logo, title, shot) => {
  const [canvas, ctx] = makeCanvas(1024, 640)
  const bar = 52
  ctx.fillStyle = logo.css
  ctx.fillRect(0, 0, 1024, 640)
  if (shot) {
    const scale = Math.max(1024 / shot.width, (640 - bar) / shot.height)
    ctx.drawImage(shot, (1024 - shot.width * scale) / 2, bar, shot.width * scale, shot.height * scale)
  } else {
    contain(ctx, logo, 212, bar + 104, 600, 640 - bar - 208)
  }
  const { dark } = logo
  ctx.fillStyle = dark ? '#1c1c1c' : '#e6e6e6'
  ctx.fillRect(0, 0, 1024, bar)
  ctx.fillStyle = dark ? '#4a4a4a' : '#bcbcbc'
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.arc(30 + i * 24, bar / 2, 7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = dark ? '#2c2c2c' : '#ffffff'
  ctx.beginPath()
  ctx.roundRect(312, 10, 400, bar - 20, 16)
  ctx.fill()
  ctx.fillStyle = dark ? '#d0d0d0' : '#505050'
  ctx.font = '600 18px Montserrat, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 512, bar / 2 + 1)
  return canvas
}

const loadImage = async (src) => {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

/* ---------- Laptop ---------- */

const buildLaptop = (screenMaterial) => {
  const laptop = new Group()
  const metal = new MeshStandardMaterial({ color: '#8d8d90', metalness: 0.9, roughness: 0.36 })
  const black = new MeshStandardMaterial({ color: '#070707', metalness: 0.2, roughness: 0.4 })
  const keycap = new MeshStandardMaterial({ color: '#17171a', metalness: 0.1, roughness: 0.55 })

  const base = new Mesh(slab(WIDTH, DEPTH, 0.13, 0.16, 0.025).rotateX(-Math.PI / 2), metal)
  const well = new Mesh(slab(3.06, 1.16, 0.012, 0.05, 0.003).rotateX(-Math.PI / 2), black)
  well.position.set(0, 0.064, -0.34)
  const trackpad = new Mesh(
    slab(1.24, 0.72, 0.012, 0.05, 0.003).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: '#77777a', metalness: 0.8, roughness: 0.3 })
  )
  trackpad.position.set(0, 0.062, 0.7)

  // Tombol keyboard: [lebar tiap tombol] per baris; semuanya satu kali gambar
  const rows = [
    Array(14).fill(1),
    [1.5, ...Array(12).fill(1), 1.5],
    [1.8, ...Array(11).fill(1), 2.2],
    [2.4, ...Array(10).fill(1), 2.6],
    [1.2, 1.2, 1.4, 6.2, 1.4, 1.2, 1.2, 1.2],
  ]
  const keys = new InstancedMesh(
    slab(1, 1, 0.03, 0.08, 0.006).rotateX(-Math.PI / 2),
    keycap,
    rows.reduce((sum, row) => sum + row.length, 0)
  )
  const unit = 2.96 / 15
  const matrix = new Matrix4()
  let index = 0
  rows.forEach((row, r) => {
    const stretch = 15 / row.reduce((a, b) => a + b, 0)
    let x = -1.48
    row.forEach((size) => {
      const width = size * stretch * unit
      matrix.makeScale(width - 0.028, 1, 0.186).setPosition(x + width / 2, 0.082, -0.78 + r * 0.219)
      keys.setMatrixAt(index++, matrix)
      x += width
    })
  })

  // Tutup laptop dibangun berdiri dari engselnya
  const lid = new Group()
  lid.position.set(0, 0.075, -DEPTH / 2 + 0.05)
  const shell = new Mesh(slab(WIDTH, LID, 0.07, 0.16, 0.02), metal)
  shell.position.set(0, LID / 2, 0)
  const bezel = new Mesh(slab(WIDTH - 0.05, LID - 0.05, 0.012, 0.14, 0.003), black)
  bezel.position.set(0, LID / 2, 0.034)
  const screen = new Mesh(new PlaneGeometry(...SCREEN), screenMaterial)
  screen.position.set(0, LID / 2 + 0.02, 0.0425)
  const light = new PointLight('#ffffff', 0, 5, 1.6)
  light.position.set(0, LID * 0.45, 0.9)
  lid.add(shell, bezel, screen, light)

  laptop.add(base, well, trackpad, keys, lid)
  return { laptop, lid, screen, light }
}

/* ---------- Tempat ikon ---------- */

// [x, y, z] di kiri-kanan laptop (layar lebar) atau di atas-bawahnya (HP & tablet)
const WIDE = [
  [-2.6, 1.1, 0.1], [-3.6, 0.1, -0.4], [-2.65, -0.92, 0.5],
  [2.6, 1.1, 0.1], [3.6, 0.1, -0.4], [2.65, -0.92, 0.5],
]
const TALL = [
  [-1.25, 2.12, 0], [0, 2.32, -0.2], [1.25, 2.12, 0],
  [-1.25, -1.95, 0.3], [0, -2.15, 0.4], [1.25, -1.95, 0.3],
]

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * @param projects [{ title, image, screen? }]; `screen` = tangkapan layar aplikasinya
 * @param onPick   dipanggil dengan urutan proyek saat ikonnya diklik
 * @param onSwipe  dipanggil dengan 1 / -1 saat layar sentuh digeser
 * @param onLost   dipanggil kalau WebGL mati
 */
export async function createLaptop({ canvas, host, projects, onPick, onSwipe, onLost }) {
  const images = await Promise.all(
    projects.map(async ({ image, screen }) => [await loadImage(image), screen ? await loadImage(screen) : null])
  )
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60)
  const reflections = createReflections(renderer)
  scene.environment = reflections.texture
  const sun = new DirectionalLight('#ffffff', 1.6)
  sun.position.set(-3, 5, 5)
  scene.add(sun, new AmbientLight('#ffffff', 0.35))

  const blank = toTexture(makeCanvas(2, 2)[0], renderer)
  const uniforms = {
    uFrom: { value: blank },
    uTo: { value: blank },
    uMix: { value: 1 },
    uPower: { value: 0 },
  }
  const { laptop, lid, screen, light } = buildLaptop(
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      // Proyek baru menyebar dari tengah layar seperti riak air
      fragmentShader: /* glsl */ `
        uniform sampler2D uFrom;
        uniform sampler2D uTo;
        uniform float uMix;
        uniform float uPower;
        varying vec2 vUv;
        void main() {
          vec2 c = (vUv - 0.5) * vec2(1.6, 1.0);
          float r = length(c);
          float edge = uMix * 1.2;
          float ring = exp(-pow((r - edge) * 11.0, 2.0)) * (1.0 - uMix);
          vec2 uv = vUv - normalize(c + 1e-4) * ring * 0.06;
          float inside = 1.0 - smoothstep(edge - 0.03, edge, r);
          vec3 color = mix(texture2D(uFrom, uv).rgb, texture2D(uTo, uv).rgb, inside);
          color = mix(color, vec3(1.0, 0.36, 0.12), ring * 0.55);
          color *= 0.9 + 0.1 * smoothstep(0.9, 0.2, r);
          gl_FragColor = vec4(color * uPower, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  )
  const rig = new Group()
  rig.add(laptop)
  scene.add(rig)

  const tileGeometry = slab(TILE, TILE, 0.16, 0.19, 0.03)
  const faceGeometry = new PlaneGeometry(TILE - 0.05, TILE - 0.05)
  const tiles = projects.map(({ title }, i) => {
    const [image, shot] = images[i]
    const logo = readLogo(image)
    const group = new Group()
    const body = new Mesh(
      tileGeometry,
      new MeshStandardMaterial({ color: new Color(logo.css), roughness: 0.35, metalness: 0.05 })
    )
    const face = new MeshBasicMaterial({ map: toTexture(drawTile(logo), renderer), transparent: true })
    face.color.setScalar(0.94)
    const front = new Mesh(faceGeometry, face)
    front.position.z = 0.083
    const back = new Mesh(faceGeometry, face)
    back.position.z = -0.083
    back.rotation.y = Math.PI
    group.add(body, front, back)
    group.userData.index = i
    scene.add(group)
    return {
      group,
      home: new Vector3(),
      face: 0, // arah hadap di tempatnya
      flight: 0, // 0 = di tempatnya, 1 = di dalam layar
      hover: 0,
      page: toTexture(drawScreen(logo, title, shot), renderer),
      glow: logo.dark ? 0.8 : 3.2,
    }
  })

  let target = 0
  let shown = -1
  let hovered = -1
  let time = 0
  let intro = reducedMotion ? 1 : 0
  const pointer = new Vector2()
  const look = new Vector2()
  const path = new QuadraticBezierCurve3()
  const normal = new Vector3()

  const draw = (dt) => {
    time += dt
    intro = Math.min(1, intro + dt / 2)
    const follow = 1 - Math.exp(-dt * 4)
    look.lerp(pointer, follow)

    // Laptop melayang pelan dan sedikit menoleh ke mouse
    const opened = smooth(0.1, 0.85, intro)
    lid.rotation.x = Math.PI / 2 + (OPEN - Math.PI / 2) * opened
    rig.position.y = Math.sin(time * 0.9) * 0.05
    rig.rotation.set(
      0.2 + (1 - opened) * 0.3 + Math.sin(time * 0.6) * 0.015 - look.y * 0.08,
      Math.sin(time * 0.45) * 0.07 + look.x * 0.22,
      Math.sin(time * 0.7) * 0.012
    )
    rig.updateMatrixWorld()
    screen.getWorldPosition(path.v2)
    normal.set(0, 0, 1).transformDirection(screen.matrixWorld)
    path.v1.copy(path.v2).addScaledVector(normal, 2.4)

    tiles.forEach((tile, i) => {
      const { group } = tile
      const goal = i === target && intro > 0.7 ? 1 : 0
      const step = reducedMotion ? 1 : dt / FLIGHT
      tile.flight = clamp(tile.flight + clamp(goal - tile.flight, -step, step), 0, 1)
      tile.hover += ((i === hovered ? 1 : 0) - tile.hover) * follow * 1.6
      const t = easeInOut(tile.flight)
      const rest = 1 - t

      path.v0.copy(tile.home)
      path.v0.y += Math.sin(time * 0.8 + i * 1.7) * 0.07
      path.getPoint(t, group.position)
      group.rotation.set(
        (Math.sin(time * 0.7 + i) * 0.08 + 0.05) * rest,
        (tile.face * (1 - tile.hover) + Math.sin(time * 0.5 + i * 2.1) * 0.12) * rest + t * Math.PI * 2,
        Math.sin(time * 0.6 + i * 1.3) * 0.05 * rest
      )
      const appear = smooth(0.25 + i * 0.05, 0.6 + i * 0.05, intro)
      group.scale.setScalar(appear * (1 + tile.hover * 0.14) * (1 - smooth(0.72, 1, t)) + 1e-4)
      group.visible = tile.flight < 0.999
    })

    // Layar berganti tepat saat ikonnya sampai
    if (shown !== target && tiles[target].flight > 0.8) {
      uniforms.uFrom.value = uniforms.uTo.value
      uniforms.uTo.value = tiles[target].page
      uniforms.uMix.value = reducedMotion ? 1 : 0
      shown = target
    }
    uniforms.uMix.value = Math.min(1, uniforms.uMix.value + dt / 0.9)
    uniforms.uPower.value = smooth(0.35, 0.7, intro)
    const glow = shown < 0 ? 0 : tiles[shown].glow
    light.intensity += (glow - light.intensity) * (reducedMotion ? 1 : follow)

    renderer.render(scene, camera)
  }

  const resize = () => {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const aspect = width / height
    const wide = aspect > 1.75
    const visible = wide ? Math.max(3.55, 8.3 / aspect) : Math.max(5.9, 3.95 / aspect)
    camera.aspect = aspect
    camera.position.set(0, 0, visible / 2 / Math.tan((FOV * Math.PI) / 360))
    camera.updateProjectionMatrix()
    laptop.position.set(0, wide ? -1.05 : -0.85, 0.35)
    const places = wide ? WIDE : TALL
    tiles.forEach((tile, i) => {
      tile.home.set(...places[i % places.length])
      tile.face = wide ? -Math.sign(tile.home.x) * 0.42 : -tile.home.x * 0.2
    })
    draw(0)
  }

  /* ---------- Mouse & sentuhan ---------- */
  const raycaster = new Raycaster()
  const spot = new Vector2()
  const tileAt = (e) => {
    const rect = canvas.getBoundingClientRect()
    spot.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2)
    raycaster.setFromCamera(spot, camera)
    const [hit] = raycaster.intersectObjects(tiles.map(({ group }) => group).filter((group) => group.visible))
    return hit ? hit.object.parent.userData.index : -1
  }
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return
    hovered = tileAt(e)
    pointer.copy(spot)
    canvas.style.cursor = hovered < 0 ? '' : 'pointer'
  }
  const onLeave = () => {
    hovered = -1
    pointer.set(0, 0)
  }
  let startX = null
  const onDown = (e) => {
    startX = e.pointerType === 'mouse' ? null : e.clientX
  }
  const onUp = (e) => {
    const moved = startX === null ? 0 : e.clientX - startX
    startX = null
    if (Math.abs(moved) > 40) {
      onSwipe(moved < 0 ? 1 : -1)
      return
    }
    const index = tileAt(e)
    if (index >= 0) onPick(index)
  }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('webglcontextlost', onLost)

  const sizeObserver = new ResizeObserver(resize)
  sizeObserver.observe(host)
  // Gambar halaman dikirim ke GPU lebih dulu supaya pergantian pertama tidak tersendat
  tiles.forEach(({ page }) => renderer.initTexture(page))
  const stopLoop = reducedMotion ? null : createLoop({ renderer, scene, camera, host, draw, threshold: 0.25 })

  return {
    show(index) {
      target = index
      if (reducedMotion) draw(0)
    },
    dispose() {
      stopLoop?.()
      sizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      scene.traverse(({ geometry, material }) => {
        geometry?.dispose()
        material?.map?.dispose()
        material?.dispose()
      })
      tiles.forEach(({ page }) => page.dispose())
      blank.dispose()
      reflections.dispose()
      renderer.dispose()
    },
  }
}
