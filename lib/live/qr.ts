/**
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, Error Correction Level M,
 * Versions 1..8, supports up to 152 UTF-8 bytes - plenty for grade6hg.com invite URLs).
 * Runs purely in-memory on browser or server with zero external CDN requests (CSP-safe).
 */

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen)
  const buf = new Uint8Array(data.length + ecLen)
  buf.set(data)
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i]
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }
  return buf.slice(data.length)
}

interface VersionSpec {
  version: number
  size: number
  totalData: number
  ecPerBlock: number
  blocks: Array<{ count: number; dataLen: number }>
  align: number[]
}

// Level M specifications for Versions 1..8 (ISO/IEC 18004 Table 9)
const VERSIONS_M: VersionSpec[] = [
  { version: 1, size: 21, totalData: 16, ecPerBlock: 10, blocks: [{ count: 1, dataLen: 16 }], align: [] },
  { version: 2, size: 25, totalData: 28, ecPerBlock: 16, blocks: [{ count: 1, dataLen: 28 }], align: [6, 18] },
  { version: 3, size: 29, totalData: 44, ecPerBlock: 26, blocks: [{ count: 1, dataLen: 44 }], align: [6, 22] },
  { version: 4, size: 33, totalData: 64, ecPerBlock: 18, blocks: [{ count: 2, dataLen: 32 }], align: [6, 26] },
  { version: 5, size: 37, totalData: 86, ecPerBlock: 24, blocks: [{ count: 2, dataLen: 43 }], align: [6, 30] },
  { version: 6, size: 41, totalData: 108, ecPerBlock: 16, blocks: [{ count: 4, dataLen: 27 }], align: [6, 34] },
  {
    version: 7,
    size: 45,
    totalData: 124,
    ecPerBlock: 18,
    blocks: [
      { count: 4, dataLen: 31 },
    ],
    align: [6, 22, 38],
  },
  {
    version: 8,
    size: 49,
    totalData: 154,
    ecPerBlock: 22,
    blocks: [
      { count: 2, dataLen: 38 },
      { count: 2, dataLen: 39 },
    ],
    align: [6, 24, 42],
  },
]

function encodeCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = []
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }
  push(0b0100, 4) // Byte mode
  push(bytes.length, 8) // Char count (versions 1..9 use 8 bits)
  for (const b of bytes) push(b, 8)

  const capBits = spec.totalData * 8
  const term = Math.min(4, capBits - bits.length)
  for (let i = 0; i < term; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const data = new Uint8Array(spec.totalData)
  for (let i = 0; i < bits.length / 8; i++) {
    let v = 0
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b]
    data[i] = v
  }
  let idx = bits.length / 8
  let padToggle = 0
  while (idx < spec.totalData) {
    data[idx++] = padToggle % 2 === 0 ? 0xec : 0x11
    padToggle++
  }

  // Split into blocks & compute RS EC
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (const grp of spec.blocks) {
    for (let i = 0; i < grp.count; i++) {
      const blk = data.slice(offset, offset + grp.dataLen)
      offset += grp.dataLen
      dataBlocks.push(blk)
      ecBlocks.push(rsRemainder(blk, spec.ecPerBlock))
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length))
  const out: number[] = []
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i])
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) out.push(ec[i])
  }
  return new Uint8Array(out)
}

function formatBits(mask: number): number {
  // EC Level M = 0b00
  const data = (0b00 << 3) | mask
  let rem = data << 10
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10)
  }
  return ((data << 10) | rem) ^ 0x5412
}

function versionBits(version: number): number {
  let rem = version << 12
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12)
  }
  return (version << 12) | rem
}

function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0
    case 1: return r % 2 === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  }
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text)
  const spec = VERSIONS_M.find((v) => v.totalData >= bytes.length + 2)
  if (!spec) throw new Error("QR payload too long")

  const size = spec.size
  const codewords = encodeCodewords(bytes, spec)
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size))
  const base = Array.from({ length: size }, () => new Uint8Array(size))

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      isFunc[r][c] = 1
      base[r][c] = dark ? 1 : 0
    }
  }

  // Finder patterns + 1-module white separators
  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const dark =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
        setFn(tr + dr, tc + dc, dark)
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Alignment patterns
  for (const r of spec.align) {
    for (const c of spec.align) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
          setFn(r + dr, c + dc, dark)
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0)
    setFn(i, 6, i % 2 === 0)
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFn(8, i, false)
      setFn(i, 8, false)
    }
  }
  for (let i = size - 8; i < size; i++) {
    setFn(8, i, false)
    setFn(i, 8, false)
  }
  setFn(4 * spec.version + 9, 8, true)

  // Version info for Version >= 7
  if (spec.version >= 7) {
    const vb = versionBits(spec.version)
    for (let i = 0; i < 18; i++) {
      const dark = Boolean((vb >>> i) & 1)
      const r = Math.floor(i / 3)
      const c = size - 11 + (i % 3)
      setFn(r, c, dark)
      setFn(c, r, dark)
    }
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0
  const totalBits = codewords.length * 8
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    const upward = ((size - 1 - right) >> 1) % 2 === 0
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step
      for (let j = 0; j < 2; j++) {
        const c = right - j
        if (!isFunc[r][c]) {
          let dark = false
          if (bitIdx < totalBits) {
            dark = Boolean((codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1)
            bitIdx++
          }
          base[r][c] = dark ? 1 : 0
        }
      }
    }
  }

  // Pick mask with lowest penalty score
  let bestGrid: Uint8Array[] | null = null
  let bestPenalty = Infinity

  for (let mask = 0; mask < 8; mask++) {
    const grid = base.map((row, r) => {
      const copy = new Uint8Array(row)
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskBit(mask, r, c)) copy[c] ^= 1
      }
      return copy
    })
    const fb = formatBits(mask)
    for (let i = 0; i <= 5; i++) grid[8][i] = (fb >>> (14 - i)) & 1
    grid[8][7] = (fb >>> 8) & 1
    grid[8][8] = (fb >>> 7) & 1
    grid[7][8] = (fb >>> 6) & 1
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = (fb >>> (5 - i)) & 1
    for (let i = 0; i < 8; i++) grid[8][size - 8 + i] = (fb >>> (7 - i)) & 1
    for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fb >>> (14 - i)) & 1

    const pen = penaltyScore(grid, size)
    if (pen < bestPenalty) {
      bestPenalty = pen
      bestGrid = grid
    }
  }

  return bestGrid!.map((row) => Array.from(row, (v) => v === 1))
}

function penaltyScore(grid: Uint8Array[], size: number): number {
  let pen = 0
  // Rule 1: runs of 5+
  for (let r = 0; r < size; r++) {
    let runH = 1
    let runV = 1
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) runH++
      else {
        if (runH >= 5) pen += runH - 2
        runH = 1
      }
      if (grid[c][r] === grid[c - 1][r]) runV++
      else {
        if (runV >= 5) pen += runV - 2
        runV = 1
      }
    }
    if (runH >= 5) pen += runH - 2
    if (runV >= 5) pen += runV - 2
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c]
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) pen += 3
    }
  }
  // Rule 4: dark ratio balance
  let dark = 0
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += grid[r][c]
  const k = Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5)
  pen += k * 10
  return pen
}

/** Build an inline SVG string for the QR code (4-module quiet zone). */
export function generateQrSvg(text: string, darkColor = "#1e1b4b"): string {
  const matrix = generateQrMatrix(text)
  const quiet = 4
  const total = matrix.length + quiet * 2
  const parts: string[] = []
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${parts.join("")}" fill="${darkColor}"/></svg>`
}
