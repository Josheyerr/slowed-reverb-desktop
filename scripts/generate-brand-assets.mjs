/**
 * Generates icon.ico + installerSidebar.bmp from build/logo-source.png (or icon.png).
 * Regenerate the source art with: python scripts/make-icon.py build/logo-source.png
 * Run: npm run assets:brand
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { PNG } from 'pngjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const buildDir = join(root, 'build')
const rendererAssets = join(root, 'src', 'renderer', 'src', 'assets')

mkdirSync(buildDir, { recursive: true })
mkdirSync(rendererAssets, { recursive: true })

const sourceCandidates = [
  join(buildDir, 'logo-source.png'),
  join(buildDir, 'icon.png')
]
const sourcePath = sourceCandidates.find((p) => existsSync(p))
if (!sourcePath) {
  console.error('Missing build/logo-source.png — place a 512+ PNG logo first.')
  process.exit(1)
}

const src = PNG.sync.read(readFileSync(sourcePath))

/** Area-average (box filter) downscale with premultiplied alpha — clean small icons. */
function resizeArea(srcPng, size) {
  const out = new PNG({ width: size, height: size })
  const sx = srcPng.width / size
  const sy = srcPng.height / size
  for (let y = 0; y < size; y++) {
    const y0 = Math.floor(y * sy)
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy))
    for (let x = 0; x < size; x++) {
      const x0 = Math.floor(x * sx)
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx))
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (srcPng.width * yy + xx) << 2
          const al = srcPng.data[i + 3]
          r += srcPng.data[i] * al
          g += srcPng.data[i + 1] * al
          b += srcPng.data[i + 2] * al
          a += al
          n++
        }
      }
      const di = (size * y + x) << 2
      out.data[di] = a ? Math.round(r / a) : 0
      out.data[di + 1] = a ? Math.round(g / a) : 0
      out.data[di + 2] = a ? Math.round(b / a) : 0
      out.data[di + 3] = Math.round(a / n)
    }
  }
  return out
}

function pngToIco(pngBuffers) {
  // ICO with PNG-compressed images (Vista+)
  const count = pngBuffers.length
  const headerSize = 6 + count * 16
  let offset = headerSize
  const entries = []
  for (const buf of pngBuffers) {
    const png = PNG.sync.read(buf)
    const w = png.width >= 256 ? 0 : png.width
    const h = png.height >= 256 ? 0 : png.height
    entries.push({ w, h, size: buf.length, offset, buf })
    offset += buf.length
  }
  const out = Buffer.alloc(offset)
  out.writeUInt16LE(0, 0)
  out.writeUInt16LE(1, 2)
  out.writeUInt16LE(count, 4)
  let entryAt = 6
  for (const e of entries) {
    out.writeUInt8(e.w, entryAt)
    out.writeUInt8(e.h, entryAt + 1)
    out.writeUInt8(0, entryAt + 2)
    out.writeUInt8(0, entryAt + 3)
    out.writeUInt16LE(1, entryAt + 4)
    out.writeUInt16LE(32, entryAt + 6)
    out.writeUInt32LE(e.size, entryAt + 8)
    out.writeUInt32LE(e.offset, entryAt + 12)
    e.buf.copy(out, e.offset)
    entryAt += 16
  }
  return out
}

function writeBmp24(path, width, height, getPixel) {
  const rowSize = Math.floor((width * 3 + 3) / 4) * 4
  const pixelSize = rowSize * height
  const fileSize = 54 + pixelSize
  const buf = Buffer.alloc(fileSize)
  buf.write('BM', 0)
  buf.writeUInt32LE(fileSize, 2)
  buf.writeUInt32LE(54, 10)
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(width, 18)
  buf.writeInt32LE(height, 22)
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(0, 30)
  buf.writeUInt32LE(pixelSize, 34)
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y
    for (let x = 0; x < width; x++) {
      const [r, g, b] = getPixel(x, srcY)
      const i = 54 + y * rowSize + x * 3
      buf[i] = b
      buf[i + 1] = g
      buf[i + 2] = r
    }
  }
  writeFileSync(path, buf)
}

// icon.png (512) for electron-builder + renderer
const icon512 = resizeArea(src, 512)
const icon512Buf = PNG.sync.write(icon512)
writeFileSync(join(buildDir, 'icon.png'), icon512Buf)
copyFileSync(join(buildDir, 'icon.png'), join(rendererAssets, 'logo.png'))

const sizes = [16, 24, 32, 48, 64, 128, 256]
const pngs = sizes.map((s) => PNG.sync.write(resizeArea(src, s)))
writeFileSync(join(buildDir, 'icon.ico'), pngToIco(pngs))

// NSIS sidebar: 164×314, branded background + centered logo
const SW = 164
const SH = 314
const logo = resizeArea(src, 120)
writeBmp24(join(buildDir, 'installerSidebar.bmp'), SW, SH, (x, y) => {
  // deep plum vertical gradient with a lilac glow behind the logo
  const t = y / SH
  let r = 34 + (11 - 34) * t
  let g = 24 + (9 - 24) * t
  let b = 56 + (18 - 56) * t
  const cx = SW / 2
  const cy = SH * 0.28 + 60
  const dx = (x - cx) / SW
  const dy = (y - cy) / SH
  const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 2.6)
  r += glow * 40
  g += glow * 30
  b += glow * 60

  const lx = Math.floor((SW - logo.width) / 2)
  const ly = Math.floor(SH * 0.28)
  if (x >= lx && x < lx + logo.width && y >= ly && y < ly + logo.height) {
    const li = (logo.width * (y - ly) + (x - lx)) << 2
    const a = logo.data[li + 3] / 255
    r = r * (1 - a) + logo.data[li] * a
    g = g * (1 - a) + logo.data[li + 1] * a
    b = b * (1 - a) + logo.data[li + 2] * a
  }

  // lilac → peach accent bar at the bottom
  if (y > SH - 6) {
    const u = x / SW
    r = 182 + (255 - 182) * u
    g = 156 + (179 - 156) * u
    b = 255 + (138 - 255) * u
  }
  return [Math.round(r), Math.round(g), Math.round(b)]
})

console.log('Wrote build/icon.png, build/icon.ico, build/installerSidebar.bmp, src/renderer/src/assets/logo.png')
