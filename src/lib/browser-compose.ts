export function buildConcatList(names: string[]): string {
  return names.map((name) => `file '${name.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n') + '\n'
}

export function buildConcatArgs(listName: string, outName: string): string[] {
  return [
    '-f', 'concat', '-safe', '0', '-i', listName,
    '-vf', 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p',
    '-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', outName,
  ]
}

export function extensionForUrl(url: string): string {
  try {
    const pathname = new URL(url, typeof window === 'undefined' ? 'https://localhost' : window.location.href).pathname
    const match = pathname.match(/\.([a-zA-Z0-9]+)$/)
    return match ? match[1].toLowerCase() : 'mp4'
  } catch {
    return 'mp4'
  }
}

export async function mergeVideosInBrowser(
  urls: string[],
  onProgress?: (ratio: number, stage: string) => void,
): Promise<Blob> {
  if (typeof window === 'undefined') throw new Error('浏览器合成只能在浏览器中运行')
  if (!urls.length) throw new Error('没有可合成的视频镜头')
  try {
    onProgress?.(0, '正在加载浏览器合成组件')
    const ffmpegModuleUrl = 'https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js'
    const utilModuleUrl = 'https://unpkg.com/@ffmpeg/util@0.12.1/dist/esm/index.js'
    const [ffmpegModule, utilModule] = await Promise.all([
      import(/* webpackIgnore: true */ ffmpegModuleUrl) as Promise<any>,
      import(/* webpackIgnore: true */ utilModuleUrl) as Promise<any>,
    ])
    const ffmpeg = new ffmpegModule.FFmpeg() as any
    const { fetchFile, toBlobURL } = utilModule as any
    ffmpeg.on('progress', ({ progress }: { progress: number }) => {
      onProgress?.(Math.max(0, Math.min(1, progress)), '正在合成视频')
    })
    const coreBase = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm'
    await ffmpeg.load({
      coreURL: await toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm'),
    })
    const inputNames: string[] = []
    for (let i = 0; i < urls.length; i++) {
      onProgress?.(i / urls.length, `正在读取第 ${i + 1}/${urls.length} 个镜头`)
      const response = await fetch(urls[i])
      if (!response.ok) throw new Error(`第 ${i + 1} 个镜头下载失败（HTTP ${response.status}）`)
      const data = await response.arrayBuffer()
      const name = `input-${String(i).padStart(4, '0')}.${extensionForUrl(urls[i])}`
      await ffmpeg.writeFile(name, new Uint8Array(data))
      inputNames.push(name)
    }
    await ffmpeg.writeFile('concat-list.txt', await fetchFile(new Blob([buildConcatList(inputNames)])))
    onProgress?.(0, '正在合成视频')
    await ffmpeg.exec(buildConcatArgs('concat-list.txt', 'episode.mp4'))
    const output = await ffmpeg.readFile('episode.mp4')
    onProgress?.(1, '合成完成')
    return new Blob([output], { type: 'video/mp4' })
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('第 ')) throw error
    throw new Error(`浏览器合成失败：${error instanceof Error ? error.message : '请检查网络后重试'}`)
  }
}
