import { describe, expect, it } from 'vitest'
import { buildConcatArgs, buildConcatList, extensionForUrl } from '@/lib/browser-compose'

describe('browser compose helpers', () => {
  it('builds a concat demuxer list with escaped names', () => {
    expect(buildConcatList(['clip 1.mp4', "clip'2.webm"])).toBe("file 'clip 1.mp4'\nfile 'clip'\\''2.webm'\n")
  })

  it('builds concat and re-encode arguments for a normalized portrait output', () => {
    const args = buildConcatArgs('inputs.txt', 'episode.mp4')
    expect(args.slice(0, 6)).toEqual(['-f', 'concat', '-safe', '0', '-i', 'inputs.txt'])
    expect(args).toContain('scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p')
    expect(args.slice(-7)).toEqual(['-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', 'episode.mp4'])
  })

  it('detects URL extensions without query strings and falls back to mp4', () => {
    expect(extensionForUrl('https://example.test/a.MOV?token=1')).toBe('mov')
    expect(extensionForUrl('https://example.test/video')).toBe('mp4')
  })
})
