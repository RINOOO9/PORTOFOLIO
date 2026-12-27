import { BufferAttribute, BufferGeometry, DoubleSide, Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial } from 'three'

/* Pesawat kertas untuk peta di biodata About Me. Hidungnya di +Y, atasnya +Z. */

const NOSE = [0, 0.62, 0]
const KEEL_FRONT = [0, 0.3, -0.07]
const KEEL_BACK = [0, -0.44, -0.17]
const side = (s) => ({
  root: [s * 0.045, -0.48, 0.05], // lipatan sayap di dekat badan
  crease: [s * 0.28, -0.46, 0.1], // lipatan tengah sayap
  tip: [s * 0.5, -0.36, 0.05],
})

const paper = (color, triangles) => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(triangles.flat(2)), 3))
  geometry.computeVertexNormals()
  return new Mesh(
    geometry,
    // Sedikit menyala sendiri supaya sisi yang gelap tidak hilang di latar hitam
    new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.14, roughness: 0.75, side: DoubleSide })
  )
}

export const createPaperPlane = () => {
  const plane = new Group()
  const wings = []
  const body = []
  const folds = []
  for (const s of [-1, 1]) {
    const { root, crease, tip } = side(s)
    wings.push([NOSE, crease, root], [NOSE, tip, crease])
    body.push([NOSE, root, KEEL_FRONT], [KEEL_FRONT, root, KEEL_BACK])
    folds.push(NOSE, crease, NOSE, root)
  }
  plane.add(paper(0xf6f6fa, wings), paper(0xd9dae2, body))

  const lines = new BufferGeometry()
  lines.setAttribute('position', new BufferAttribute(new Float32Array(folds.flat()), 3))
  const crease = new LineSegments(lines, new LineBasicMaterial({ color: 0x8a8c98, transparent: true, opacity: 0.7 }))
  crease.position.z = 0.004
  plane.add(crease)
  return plane
}
