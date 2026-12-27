import {
  AdditiveBlending,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createGlow } from './shared'

/* Astronot yang menggambar rasi bintang di About Me.
   Kepala di +Y, wajah menghadap +Z. Titik nol grupnya ada di cahaya di ujung tangan kanan,
   jadi memindahkan grup = memindahkan "pena"-nya. */

const HAND = [0.37, 0.75, 0.05]

export const createAstronaut = () => {
  const astronaut = new Group()
  const body = new Group()
  body.position.set(-HAND[0], -HAND[1], -HAND[2])
  astronaut.add(body)

  const add = (geometry, material, position = [0, 0, 0], parent = body) => {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(...position)
    parent.add(mesh)
    return mesh
  }
  const pivot = (position, parent = body) => {
    const group = new Group()
    group.position.set(...position)
    parent.add(group)
    return group
  }

  const suit = new MeshPhysicalMaterial({ color: 0xf1f1f5, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4 })
  const shell = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 })
  const grey = new MeshStandardMaterial({ color: 0x5b5d68, roughness: 0.6 })
  const chrome = new MeshStandardMaterial({ color: 0xd4d7de, metalness: 1, roughness: 0.18 })
  const accent = new MeshStandardMaterial({ color: 0xff5a36, roughness: 0.45 })
  const visor = new MeshPhysicalMaterial({
    color: 0x15161f,
    metalness: 0.6,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  })

  // Badan, sabuk, panel dada
  add(new CapsuleGeometry(0.225, 0.2, 10, 32), suit).scale.z = 0.86
  add(new TorusGeometry(0.205, 0.024, 12, 48), grey, [0, -0.17, 0]).rotation.x = Math.PI / 2
  add(new RoundedBoxGeometry(0.2, 0.13, 0.06, 4, 0.02), grey, [0, 0.03, 0.19])
  add(new SphereGeometry(0.018, 12, 8), new MeshBasicMaterial({ color: 0xff8a50 }), [-0.05, 0.045, 0.222])
  add(new SphereGeometry(0.018, 12, 8), new MeshBasicMaterial({ color: 0xffffff }), [0.0, 0.045, 0.222])
  add(new RoundedBoxGeometry(0.1, 0.02, 0.01, 2, 0.004), chrome, [0, 0.0, 0.222])

  // Ransel oksigen
  add(new RoundedBoxGeometry(0.44, 0.52, 0.2, 5, 0.06), shell, [0, 0.06, -0.25])
  add(new RoundedBoxGeometry(0.45, 0.05, 0.205, 3, 0.02), accent, [0, 0.16, -0.25])

  // Helm
  const head = pivot([0, 0.3, 0])
  add(new TorusGeometry(0.165, 0.032, 14, 48), chrome, [0, 0, 0], head).rotation.x = Math.PI / 2
  add(new SphereGeometry(0.27, 48, 32), shell, [0, 0.2, 0], head)
  add(new SphereGeometry(0.24, 48, 32), visor, [0, 0.2, 0.07], head).scale.set(0.95, 0.76, 0.92)
  for (const side of [-1, 1]) {
    const ear = add(new CylinderGeometry(0.07, 0.08, 0.05, 32), grey, [side * 0.265, 0.2, 0], head)
    ear.rotation.z = Math.PI / 2
  }

  // Lengan & kaki: dua ruas dengan sendi, supaya bisa diayun
  const limb = (position, radius, length, end) => {
    const upper = pivot(position)
    add(new CapsuleGeometry(radius, length, 8, 24), suit, [0, -length / 2, 0], upper)
    const lower = pivot([0, -length - radius * 0.55, 0], upper)
    add(new CapsuleGeometry(radius * 0.94, length, 8, 24), suit, [0, -length / 2, 0], lower)
    const band = add(new CylinderGeometry(radius * 1.02, radius * 1.02, 0.035, 28), accent, [0, -length * 0.45, 0], lower)
    band.scale.z = 1.01
    end(lower, -length - radius * 0.7)
    return { upper, lower }
  }
  const glove = (parent, y) => add(new SphereGeometry(0.088, 24, 16), grey, [0, y, 0], parent)
  const boot = (parent, y) => {
    add(new CylinderGeometry(0.108, 0.115, 0.08, 28), grey, [0, y + 0.02, 0], parent)
    add(new SphereGeometry(0.118, 24, 16), grey, [0, y - 0.04, 0.04], parent).scale.set(0.95, 0.62, 1.3)
  }
  const reach = limb([0.25, 0.16, 0], 0.082, 0.17, glove)
  const rest = limb([-0.25, 0.16, 0], 0.082, 0.17, glove)
  const legs = [-1, 1].map((side) => limb([side * 0.115, -0.25, 0], 0.102, 0.17, boot))

  // Tangan kanan lurus ke depan, membawa cahaya yang menggambar garis
  reach.upper.rotation.z = Math.PI - 0.2
  reach.lower.rotation.z = 0.04

  const sprite = (color, position, parent, scale) => {
    const mesh = new Sprite(
      new SpriteMaterial({ map: createGlow(color), blending: AdditiveBlending, depthWrite: false, transparent: true })
    )
    mesh.position.set(...position)
    mesh.scale.set(...scale)
    mesh.renderOrder = 3
    parent.add(mesh)
    return mesh
  }
  const light = sprite([255, 170, 110], [0, 0, 0], astronaut, [0.6, 0.6, 1])
  add(new SphereGeometry(0.035, 16, 12), new MeshBasicMaterial({ color: 0xffffff }), [0, 0, 0], astronaut)

  const animate = (t) => {
    // Kaki & tangan kiri mengayun pelan seperti berenang tanpa gravitasi
    legs.forEach(({ upper, lower }, i) => {
      const swing = Math.sin(t * 2.6 + i * Math.PI)
      upper.rotation.x = -0.12 + swing * 0.38
      upper.rotation.z = i ? 0.1 : -0.1
      lower.rotation.x = 0.45 - swing * 0.28
    })
    rest.upper.rotation.z = -0.75 + Math.sin(t * 1.7) * 0.22
    rest.upper.rotation.x = Math.sin(t * 1.3) * 0.25
    rest.lower.rotation.z = -0.4 + Math.sin(t * 1.7 + 0.8) * 0.2
    head.rotation.set(Math.sin(t * 0.9) * 0.08, Math.sin(t * 0.7) * 0.25, -0.1)
    light.material.opacity = 0.85 + 0.15 * Math.sin(t * 11)
  }
  animate(0)

  return { astronaut, animate }
}
