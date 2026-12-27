// Menggambar isi kartu lanyard (depan, belakang, tali) ke canvas.
// Sengaja minim tulisan: depan hanya nama, belakang & tali tanpa teks.
const W = 1024
const H = 1440

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Gagal memuat ${src}`))
    image.src = src
  })

const createCanvas = (width, height, background) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  return [canvas, ctx]
}

const fillGradient = (ctx, y, height, from, to) => {
  const gradient = ctx.createLinearGradient(0, y, 0, y + height)
  gradient.addColorStop(0, from)
  gradient.addColorStop(1, to)
  ctx.fillStyle = gradient
  ctx.fillRect(0, y, W, height)
}

const drawFront = (photo) => {
  const [canvas, ctx] = createCanvas(W, H, '#0b0b0b')
  // profile_pltgu.webp sudah dipotong dengan rasio kartu, jadi langsung memenuhi kartu
  ctx.drawImage(photo, 0, 0, W, H)
  fillGradient(ctx, H - 520, 520, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.88)')

  ctx.font = '800 92px Montserrat, sans-serif'
  ctx.letterSpacing = '-2px'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('Rifqi Nauval', W / 2, H - 92)
  return canvas
}

const drawBack = (photo) => {
  const [canvas, ctx] = createCanvas(W, H, '#0b0b0b')
  fillGradient(ctx, 0, H, '#333333', '#0b0b0b')
  const height = H * 0.76
  const width = (photo.naturalWidth / photo.naturalHeight) * height
  ctx.drawImage(photo, (W - width) / 2, H - height, width, height)
  return canvas
}

const drawStrap = () => {
  const [canvas, ctx] = createCanvas(420, 192, '#181818')
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
  ctx.fillRect(0, 14, 420, 4)
  ctx.fillRect(0, 174, 420, 4)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(210, 96, 14, 0, Math.PI * 2)
  ctx.fill()
  return canvas
}

export async function createBadgeImages() {
  const [front, back] = await Promise.all([
    loadImage('/profile_pltgu.webp'),
    loadImage('/pototgg.webp'),
    // Tunggu font supaya nama di canvas tidak jatuh ke font bawaan
    document.fonts.load('800 92px Montserrat').catch(() => {}),
  ])
  return {
    frontImage: drawFront(front).toDataURL('image/webp', 0.92),
    backImage: drawBack(back).toDataURL('image/webp', 0.92),
    strapImage: drawStrap().toDataURL('image/png'),
  }
}
