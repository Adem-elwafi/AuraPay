// Génère les icônes PWA (PNG valides) référencées par le manifest de vite.config.ts.
// Aucun module externe : rasterisation + encodage PNG faits à la main (zlib natif).
// Usage : node scripts/generate-pwa-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const BG = [21, 82, 99] // #155263 (plein bord : zéro anneau sombre sur l'icône maskable)
const WHITE = [255, 255, 255]

// Monogramme "V" géométrique, coordonnées normalisées 0..1, centré dans la zone
// sûre maskable (60 %–70 % de la largeur totale).
const V_LEFT = [0.22, 0.2365]
const V_APEX = [0.5, 0.7635]
const V_RIGHT = [0.78, 0.2365]
const HALF_STROKE = 0.055 // épaisseur totale 0.11 (≈ 3.6 / 32 comme dans le SVG)

const distanceToSegment = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
  const cx = ax + t * dx
  const cy = ay + t * dy
  return Math.hypot(px - cx, py - cy)
}

// Prolonge une extrémité de `d` dans l'axe du segment (bouchons "square").
const extendSegment = (ax, ay, bx, by, d) => {
  const len = Math.hypot(bx - ax, by - ay) || 1
  const ux = ((bx - ax) / len) * d
  const uy = ((by - ay) / len) * d
  return [ax - ux, ay - uy, bx + ux, by + uy]
}

const V_STROKES = [
  extendSegment(V_LEFT[0], V_LEFT[1], V_APEX[0], V_APEX[1], HALF_STROKE),
  extendSegment(V_APEX[0], V_APEX[1], V_RIGHT[0], V_RIGHT[1], HALF_STROKE),
]

const isInk = (x, y) =>
  V_STROKES.some(([ax, ay, bx, by]) => distanceToSegment(x, y, ax, ay, bx, by) <= HALF_STROKE)

// Couleur d'un point : fond plein #155263 + "V" blanc anti-crénelé.
const shade = (x, y) => (isInk(x, y) ? WHITE : BG)

const render = (size, samples = 6) => {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1)
    raw[row] = 0 // filtre PNG : aucun
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0]
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const c = shade((px + (sx + 0.5) / samples) / size, (py + (sy + 0.5) / samples) / size)
          acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]
        }
      }
      const n = samples * samples
      const o = row + 1 + px * 4
      raw[o] = Math.round(acc[0] / n)
      raw[o + 1] = Math.round(acc[1] / n)
      raw[o + 2] = Math.round(acc[2] / n)
      raw[o + 3] = 255
    }
  }
  return raw
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

const encodePng = (size) => {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // profondeur 8 bits
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(render(size), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(PUBLIC_DIR, { recursive: true })
for (const [name, size] of [
  ['pwa-192x192.png', 192],
  ['pwa-512x512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  writeFileSync(join(PUBLIC_DIR, name), encodePng(size))
  console.log(`✔ public/${name} (${size}x${size})`)
}
