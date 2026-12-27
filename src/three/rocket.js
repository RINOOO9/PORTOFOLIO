import {
  AdditiveBlending,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PointLight,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  SplineCurve,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { createGlow } from './shared'

/* Roket di Hero. Sumbu panjangnya = Y, hidung di atas, mesin di bawah. */

const BASE_Y = -0.56
const TIP_Y = 0.9
const NOZZLE_Y = -0.74

/* ---------- Siluet badan ---------- */

const silhouette = new SplineCurve(
  [
    [0.125, BASE_Y],
    [0.165, -0.42],
    [0.2, -0.2],
    [0.212, 0.05],
    [0.195, 0.3],
    [0.15, 0.53],
    [0.085, 0.73],
    [0.035, 0.85],
    [0, TIP_Y],
  ].map(([x, y]) => new Vector2(x, y))
).getPoints(400)

const radiusAt = (y) => {
  const i = silhouette.findIndex((p) => p.y >= y)
  if (i <= 0) return silhouette[i === 0 ? 0 : silhouette.length - 1].x
  const a = silhouette[i - 1]
  const b = silhouette[i]
  return Math.max(0, a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1))
}

/* ---------- Cat badan: garis panel, paku keling, pita warna ---------- */

const paintHull = (anisotropy) => {
  const S = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const ctx = canvas.getContext('2d')
  const toY = (y) => (1 - (y - BASE_Y) / (TIP_Y - BASE_Y)) * S
  const band = (from, to, color) => {
    ctx.fillStyle = color
    ctx.fillRect(0, toY(to), S, toY(from) - toY(to))
  }

  band(BASE_Y, TIP_Y, '#f4f4f7')
  band(0.5, TIP_Y, '#ff5a36') // hidung
  band(0.475, 0.5, '#1b1b22')
  band(-0.3, -0.27, '#1b1b22')
  band(-0.36, -0.3, '#ff5a36')
  band(BASE_Y, -0.47, '#2a2a33')

  // Garis panel melingkar & memanjang
  ctx.fillStyle = 'rgba(40, 44, 60, 0.32)'
  for (const y of [0.34, -0.1, -0.2]) ctx.fillRect(0, toY(y), S, 2.5)
  for (let i = 0; i < 8; i++) {
    const x = ((i + 0.5) / 8) * S
    ctx.fillRect(x, toY(0.34), 2.5, toY(-0.2) - toY(0.34))
  }
  // Paku keling
  ctx.fillStyle = 'rgba(40, 44, 60, 0.4)'
  for (const y of [0.322, -0.118, -0.182]) {
    for (let i = 0; i < 64; i++) ctx.fillRect((i / 64) * S + 6, toY(y), 3, 3)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

/* ---------- Api mesin ---------- */

const flameMaterial = (time, { inner, outer, power, strength }) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: {
      uTime: time,
      uInner: { value: new Color(inner) },
      uOuter: { value: new Color(outer) },
      uPower: { value: power },
      uStrength: { value: strength },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vAlong;
      varying float vFacing;
      void main() {
        vAlong = 1.0 - uv.y; // 0 di mulut mesin, 1 di ujung api
        vec3 p = position;
        // Ujung api meliuk dan memanjang-memendek
        float wave = vAlong * vAlong;
        p.x += (sin(uTime * 23.0 + p.y * 9.0) + sin(uTime * 37.0 + 1.7)) * 0.018 * wave;
        p.z += (cos(uTime * 19.0 + p.y * 8.0) + sin(uTime * 41.0 + 0.4)) * 0.018 * wave;
        p.y -= (0.5 + 0.5 * sin(uTime * 31.0) * sin(uTime * 17.0 + 2.0)) * 0.16 * wave;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uInner;
      uniform vec3 uOuter;
      uniform float uPower;
      uniform float uStrength;
      varying float vAlong;
      varying float vFacing;
      void main() {
        float fade = pow(1.0 - vAlong, 1.4) * smoothstep(0.0, 0.05, vAlong);
        float pulse = 0.88 + 0.12 * sin(vAlong * 34.0 - uTime * 26.0);
        vec3 color = mix(uInner, uOuter, smoothstep(0.0, 0.7, vAlong));
        gl_FragColor = vec4(color, fade * pow(vFacing, uPower) * pulse * uStrength);
      }
    `,
  })

const flameGeometry = (radius, length) =>
  new LatheGeometry(
    // Dari ujung api ke mulut mesin, mengembung sedikit setelah keluar
    Array.from({ length: 41 }, (_, i) => {
      const along = 1 - i / 40
      const r = radius * Math.pow(1 - along, 0.75) * (0.82 + 1.1 * along * (1 - along))
      return new Vector2(Math.max(r, 0.0001), -along * length)
    }),
    32
  )

/* ---------- Roket ---------- */

export const createRocket = (time, anisotropy) => {
  const rocket = new Group()
  const add = (geometry, material, position = [0, 0, 0], parent = rocket) => {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(...position)
    parent.add(mesh)
    return mesh
  }

  const hull = new MeshPhysicalMaterial({
    map: paintHull(anisotropy),
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  })
  const paint = new MeshPhysicalMaterial({
    color: 0xff5a36,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  })
  const chrome = new MeshStandardMaterial({ color: 0xd4d7de, metalness: 1, roughness: 0.18 })
  const steel = new MeshStandardMaterial({ color: 0x565965, metalness: 1, roughness: 0.32, side: DoubleSide })
  const glass = new MeshPhysicalMaterial({
    color: 0x0d2438,
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    emissive: 0x3f9fd8,
    emissiveIntensity: 0.55,
  })

  // Badan
  const steps = 140
  const profile = Array.from({ length: steps + 1 }, (_, i) => {
    const y = BASE_Y + ((TIP_Y - BASE_Y) * i) / steps
    return new Vector2(i === steps ? 0 : radiusAt(y), y)
  })
  add(new LatheGeometry(profile, 72), hull)

  // Cincin logam di pangkal hidung & ekor
  for (const y of [0.487, -0.47]) {
    add(new TorusGeometry(radiusAt(y) + 0.002, 0.009, 12, 72), chrome, [0, y, 0]).rotation.x = Math.PI / 2
  }

  // Jendela: satu besar + satu kecil, di dua sisi supaya selalu ada yang terlihat
  for (const side of [1, -1]) {
    for (const [y, size] of [[0.2, 0.082], [0.0, 0.046]]) {
      const porthole = new Group()
      porthole.position.set(0, y, side * (radiusAt(y) - size * 0.12))
      if (side < 0) porthole.rotation.y = Math.PI
      add(new TorusGeometry(size, size * 0.22, 16, 48), chrome, [0, 0, 0], porthole)
      add(new SphereGeometry(size, 32, 20), glass, [0, 0, 0], porthole).scale.z = 0.35
      rocket.add(porthole)
    }
  }

  // Sirip berlekuk dengan tepi membulat
  const fin = new Shape()
  fin.moveTo(0.13, -0.12)
  fin.bezierCurveTo(0.27, -0.2, 0.4, -0.36, 0.42, -0.72)
  fin.bezierCurveTo(0.42, -0.76, 0.39, -0.77, 0.37, -0.74)
  fin.bezierCurveTo(0.31, -0.62, 0.22, -0.54, 0.1, -0.52)
  fin.lineTo(0.13, -0.12)
  const finGeometry = new ExtrudeGeometry(fin, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 24,
  })
  finGeometry.translate(0, 0, -0.007)
  for (let i = 0; i < 4; i++) add(finGeometry, paint).rotation.y = (i * Math.PI) / 2 + Math.PI / 4

  // Corong mesin
  const bell = [[0.07, -0.53], [0.062, -0.58], [0.078, -0.63], [0.105, -0.69], [0.122, NOZZLE_Y]]
  add(new LatheGeometry(new SplineCurve(bell.reverse().map(([x, y]) => new Vector2(x, y))).getPoints(24), 48), steel)
  add(new TorusGeometry(0.122, 0.007, 10, 48), chrome, [0, NOZZLE_Y, 0]).rotation.x = Math.PI / 2
  const throat = add(new CircleGeometry(0.1, 32), new MeshBasicMaterial({ color: 0xffd9a0 }), [0, -0.69, 0])
  throat.rotation.x = Math.PI / 2

  // Api luar (oranye) + inti panas (putih kebiruan)
  const outer = add(
    flameGeometry(0.15, 0.95),
    flameMaterial(time, { inner: '#ffb04a', outer: '#ff3d14', power: 1.5, strength: 0.95 }),
    [0, NOZZLE_Y + 0.02, 0]
  )
  const inner = add(
    flameGeometry(0.085, 0.5),
    flameMaterial(time, { inner: '#ffffff', outer: '#ffd27a', power: 0.8, strength: 1 }),
    [0, NOZZLE_Y + 0.02, 0]
  )
  const glow = new Sprite(
    new SpriteMaterial({ map: createGlow([255, 150, 70]), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })
  )
  glow.position.y = NOZZLE_Y - 0.08
  glow.scale.setScalar(0.85)
  rocket.add(glow)
  outer.renderOrder = inner.renderOrder = glow.renderOrder = 3

  // Cahaya mesin yang memantul di sirip & ekor
  const light = new PointLight(0xff8a40, 1.4, 1.6, 1.6)
  light.position.y = NOZZLE_Y - 0.12
  rocket.add(light)

  const flicker = (t) => {
    const f = 0.86 + 0.09 * Math.sin(t * 29) + 0.05 * Math.sin(t * 47 + 1.3)
    light.intensity = 1.4 * f
    glow.material.opacity = 0.8 * f
  }

  return { rocket, flicker }
}

/* ---------- Pita cahaya di belakang roket ---------- */

export const createStreak = (radius, from, to) => {
  const thickness = 0.02
  const arc = Array.from({ length: 48 }, (_, i) => {
    const a = from + ((to - from) * i) / 47
    return new Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)
  })
  const streak = new Mesh(
    new TubeGeometry(new CatmullRomCurve3(arc), 96, thickness, 10),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: /* glsl */ `
        varying float vAlong;
        void main() {
          vAlong = uv.x;
          // Menipis ke arah ekor
          vec3 p = position - normal * ${thickness.toFixed(3)} * uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vAlong;
        void main() {
          vec3 color = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.3, 0.12), vAlong);
          gl_FragColor = vec4(color, pow(1.0 - vAlong, 2.2) * smoothstep(0.0, 0.06, vAlong) * 0.5 * uOpacity);
        }
      `,
    })
  )
  streak.renderOrder = 2
  return streak
}
