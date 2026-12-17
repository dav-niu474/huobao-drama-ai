function gcd(a: number, b: number): number {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b) {
    const t = b
    b = a % b
    a = t
  }
  return a
}

/**
 * Parse a size string like "1920x1080" and compute a simplified
 * aspect ratio string like "16:9".
 * Falls back to "1:1" if parsing fails.
 */
export function sizeToAspectRatio(size?: string): string {
  if (!size) return '1:1'
  const parts = size.toLowerCase().split('x')
  if (parts.length !== 2) return '1:1'
  const w = parseInt(parts[0], 10)
  const h = parseInt(parts[1], 10)
  if (isNaN(w) || isNaN(h) || w === 0 || h === 0) return '1:1'
  const d = gcd(w, h)
  return `${w / d}:${h / d}`
}

/**
 * Parse a size string like "1920x1080" into width/height numbers.
 */
export function parseSize(size?: string): { width: number; height: number } {
  if (!size) return { width: 1024, height: 1024 }
  const parts = size.toLowerCase().split('x')
  if (parts.length !== 2) return { width: 1024, height: 1024 }
  const w = parseInt(parts[0], 10)
  const h = parseInt(parts[1], 10)
  if (isNaN(w) || isNaN(h)) return { width: 1024, height: 1024 }
  return { width: w, height: h }
}

