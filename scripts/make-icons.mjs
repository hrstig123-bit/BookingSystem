// Tegner Wokrs app-ikoner (hvidt W på sort) til public/. Kør: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const INK = [17, 17, 17]
const WHITE = [255, 255, 255]

// W som en tyk streg gennem fem punkter (enheder: 0–1 i bredde og højde).
const W_POINTS = [
  [0, 0],
  [0.23, 1],
  [0.5, 0.22],
  [0.77, 1],
  [1, 0],
]
const W_ASPECT = 1.32 // bredde / højde
const STROKE = 0.17 // stregtykkelse i forhold til højden

function distToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function inW(x, y, box) {
  const h = box.size
  const w = h * W_ASPECT
  // Koordinater i et system hvor højden er 1 (så stregen har samme tykkelse overalt).
  const u = (x - (box.cx - w / 2)) / h
  const v = (y - (box.cy - h / 2)) / h
  if (v < 0 || v > 1) return false
  const pts = W_POINTS.map(([px, py]) => [px * W_ASPECT, py])
  for (let i = 0; i < pts.length - 1; i++) {
    if (distToSegment(u, v, pts[i], pts[i + 1]) < STROKE / 2) return true
  }
  return false
}

function inRoundedRect(x, y, size, radius) {
  if (radius <= 0) return true
  const cx = Math.min(Math.max(x, radius), size - radius)
  const cy = Math.min(Math.max(y, radius), size - radius)
  return Math.hypot(x - cx, y - cy) <= radius
}

function render(size, { radius = 0, glyph = 0.36 }) {
  const ss = 4 // kantudglatning
  const px = Buffer.alloc(size * size * 4)
  const box = { cx: size / 2, cy: size / 2, size: size * glyph }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bg = 0
      let fg = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const fx = x + (sx + 0.5) / ss
          const fy = y + (sy + 0.5) / ss
          if (!inRoundedRect(fx, fy, size, radius * size)) continue
          bg++
          if (inW(fx, fy, box)) fg++
        }
      }
      const n = ss * ss
      const alpha = bg / n
      const mix = bg ? fg / bg : 0
      const i = (y * size + x) * 4
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(INK[c] + (WHITE[c] - INK[c]) * mix)
      px[i + 3] = Math.round(alpha * 255)
    }
  }
  return png(size, px)
}

function crc32(buf) {
  let c
  let crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // bitdybde
  header[9] = 6 // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = new URL('../public/', import.meta.url)
const icons = {
  'icon-192.png': render(192, { radius: 0.22 }),
  'icon-512.png': render(512, { radius: 0.22 }),
  // Android beskærer selv ikonet til en cirkel eller firkant: hold W inden for midten.
  'icon-maskable-512.png': render(512, { glyph: 0.3 }),
  // iPhone runder selv hjørnerne.
  'apple-touch-icon.png': render(180, {}),
}
for (const [name, data] of Object.entries(icons)) {
  writeFileSync(new URL(name, out), data)
  console.log(`public/${name}`)
}
