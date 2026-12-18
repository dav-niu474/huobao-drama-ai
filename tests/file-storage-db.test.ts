import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  deleteMediaFile,
  getStorageBackend,
  getUploadDir,
  isFileStorageUrl,
  readMediaFile,
  saveDataUrl,
  saveMediaFile,
} from '@/lib/file-storage'
import { GET } from '@/app/api/files/[...path]/route'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  deleteMany: vi.fn(),
  put: vi.fn(),
  existsSync: vi.fn(),
  mkdir: vi.fn(),
  writeFile: vi.fn(),
  readFile: vi.fn(),
  unlink: vi.fn(),
  stat: vi.fn(),
  dbLoaded: vi.fn(),
}))

vi.mock('@/lib/db', () => {
  mocks.dbLoaded()
  return { db: { mediaFile: { create: mocks.create, findUnique: mocks.findUnique, deleteMany: mocks.deleteMany } } }
})
vi.mock('@vercel/blob', () => ({ put: mocks.put }))
vi.mock('fs', async (importOriginal) => ({
  ...await importOriginal<typeof import('fs')>(),
  existsSync: mocks.existsSync,
}))
vi.mock('fs/promises', () => ({
  mkdir: mocks.mkdir,
  writeFile: mocks.writeFile,
  readFile: mocks.readFile,
  unlink: mocks.unlink,
  stat: mocks.stat,
}))

const id = 'cmfile1234567890'
const url = `/api/files/db/${id}.png`
const bytes = Buffer.from([0, 1, 127, 128, 255])
const createdAt = new Date('2026-12-18T00:00:00.000Z')
const options = { mimeType: 'image/png', category: 'characters', dramaId: 'drama-1', filename: 'portrait' }

function storedFile(overrides = {}) {
  return { id, ...options, filename: 'portrait.png', size: bytes.length, data: new Uint8Array(bytes), createdAt, ...overrides }
}

function expectNoFilesystemAccess() {
  for (const name of ['existsSync', 'mkdir', 'writeFile', 'readFile', 'unlink', 'stat'] as const) {
    expect(mocks[name], name).not.toHaveBeenCalled()
  }
}

async function serve(path = `db/${id}.png`) {
  return GET(new NextRequest(`http://localhost/api/files/${path}`), {
    params: Promise.resolve({ path: path.split('/') }),
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('VERCEL', undefined)
  vi.stubEnv('STORAGE_MODE', undefined)
  mocks.create.mockResolvedValue({ id })
  mocks.findUnique.mockResolvedValue(storedFile())
  mocks.deleteMany.mockResolvedValue({ count: 1 })
  mocks.existsSync.mockReturnValue(false)
  mocks.mkdir.mockResolvedValue(undefined)
  mocks.writeFile.mockResolvedValue(undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('media storage backend selection and fallback', () => {
  it('does not initialize Prisma when storage and the route are imported', async () => {
    vi.stubEnv('VERCEL', '1')
    vi.resetModules()
    await import('@/lib/file-storage')
    await import('@/app/api/files/[...path]/route')
    expect(mocks.dbLoaded).not.toHaveBeenCalled()
    expectNoFilesystemAccess()
  })

  it('defaults to local storage without initializing the database', async () => {
    expect(getStorageBackend()).toBe('local')
    const saved = await saveMediaFile(bytes, options)

    expect(saved).toEqual({ url: '/api/files/dramas/drama-1/characters/portrait.png', backend: 'local', filename: 'portrait.png', size: bytes.length })
    expect(mocks.mkdir).toHaveBeenCalledWith(`${getUploadDir()}/dramas/drama-1/characters`, { recursive: true })
    expect(mocks.writeFile).toHaveBeenCalledWith(`${getUploadDir()}/dramas/drama-1/characters/portrait.png`, bytes)
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.dbLoaded).not.toHaveBeenCalled()
  })

  it.each([undefined, 'local', 'database'])('saves base64 to DB on Vercel with STORAGE_MODE=%s without touching fs', async (mode) => {
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('STORAGE_MODE', mode)
    expect(getStorageBackend()).toBe('database')

    const saved = await saveMediaFile(bytes.toString('base64'), options)

    expect(saved).toEqual({ url, backend: 'database', filename: 'portrait.png', size: bytes.length })
    expect(mocks.create).toHaveBeenCalledWith({
      data: { ...options, filename: 'portrait.png', size: bytes.length, data: new Uint8Array(bytes) },
      select: { id: true },
    })
    expectNoFilesystemAccess()
  })

  it('treats the presence of even an empty VERCEL variable as serverless', async () => {
    vi.stubEnv('VERCEL', '')
    await saveMediaFile(bytes, options)
    expect(mocks.create).toHaveBeenCalledOnce()
    expectNoFilesystemAccess()
  })

  it('supports explicit database mode and data URLs with optional metadata omitted', async () => {
    vi.stubEnv('STORAGE_MODE', 'database')
    expect(getStorageBackend()).toBe('database')
    const saved = await saveDataUrl(`data:audio/mpeg;base64,${bytes.toString('base64')}`, { category: 'audio' })

    expect(saved.url).toBe(`/api/files/db/${id}.mp3`)
    expect(saved.filename).toMatch(/\.mp3$/)
    expect(mocks.create).toHaveBeenCalledWith({
      data: { mimeType: 'audio/mpeg', category: 'audio', dramaId: undefined, filename: saved.filename, size: bytes.length, data: new Uint8Array(bytes) },
      select: { id: true },
    })
    expectNoFilesystemAccess()
  })

  it.each([undefined, '1'])('falls back to DB when Blob upload fails (VERCEL=%s)', async (vercel) => {
    vi.stubEnv('VERCEL', vercel)
    vi.stubEnv('STORAGE_MODE', 'vercel-blob')
    mocks.put.mockRejectedValue(new Error('Blob upload failed'))

    expect(getStorageBackend()).toBe('vercel-blob')
    expect((await saveMediaFile(bytes, options)).backend).toBe('database')
    expect(mocks.put).toHaveBeenCalledOnce()
    expect(mocks.create).toHaveBeenCalledOnce()
    expectNoFilesystemAccess()
  })

  it('keeps successful explicit Blob uploads on Vercel', async () => {
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('STORAGE_MODE', 'vercel-blob')
    mocks.put.mockResolvedValue({ url: 'https://example.public.blob.vercel-storage.com/portrait.png' })

    const saved = await saveMediaFile(bytes, options)
    expect(saved.backend).toBe('vercel-blob')
    expect(mocks.put).toHaveBeenCalledWith('dramas/drama-1/characters/portrait.png', bytes, { contentType: 'image/png', access: 'public' })
    expect(mocks.create).not.toHaveBeenCalled()
    expectNoFilesystemAccess()
  })

  it.each(['mkdir', 'writeFile'] as const)('falls back to DB for %s permission/path errors', async (operation) => {
    for (const code of ['EROFS', 'ENOENT', 'EACCES']) {
      mocks[operation].mockRejectedValueOnce(Object.assign(new Error(code), { code }))
      expect((await saveMediaFile(bytes, options)).backend).toBe('database')
    }
    expect(mocks.create).toHaveBeenCalledTimes(3)
  })

  it('propagates unrelated filesystem errors', async () => {
    const error = Object.assign(new Error('disk full'), { code: 'ENOSPC' })
    mocks.writeFile.mockRejectedValue(error)
    await expect(saveMediaFile(bytes, options)).rejects.toBe(error)
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it.each(['database', 'vercel-blob'])('propagates DB failures without trying the local disk in %s mode', async (mode) => {
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('STORAGE_MODE', mode)
    mocks.put.mockRejectedValue(new Error('Blob unavailable'))
    const error = new Error('Database unavailable')
    mocks.create.mockRejectedValue(error)
    await expect(saveMediaFile(bytes, options)).rejects.toBe(error)
    expectNoFilesystemAccess()
  })
})

describe('database media URLs', () => {
  it('round-trips save, read, and delete using the ID independently of the current backend', async () => {
    vi.stubEnv('STORAGE_MODE', 'database')
    const saved = await saveMediaFile(bytes, options)
    vi.stubEnv('STORAGE_MODE', 'local')

    expect(isFileStorageUrl(saved.url)).toBe(true)
    expect(await readMediaFile(saved.url)).toEqual(bytes)
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id } })
    await deleteMediaFile(saved.url)
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id } })
    expectNoFilesystemAccess()
  })

  it('accepts extensionless DB URLs and handles missing files and repeated deletion', async () => {
    mocks.findUnique.mockResolvedValue(null)
    mocks.deleteMany.mockResolvedValue({ count: 0 })
    expect(await readMediaFile(`/api/files/db/${id}`)).toBeNull()
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id } })
    await expect(deleteMediaFile(url)).resolves.toBeUndefined()
    await expect(deleteMediaFile(url)).resolves.toBeUndefined()
    expectNoFilesystemAccess()
  })

  it.each(['/api/files/db/', '/api/files/db/../secret.png', '/api/files/db/id/extra.png', '/api/files/db/id.png/extra', '/api/files/db/id..png'])('does not reinterpret malformed DB URLs as local files: %s', async (invalid) => {
    expect(await readMediaFile(invalid)).toBeNull()
    await deleteMediaFile(invalid)
    expect(mocks.findUnique).not.toHaveBeenCalled()
    expect(mocks.deleteMany).not.toHaveBeenCalled()
    expectNoFilesystemAccess()
  })

  it('still reads and deletes existing local URLs when the active backend is database', async () => {
    vi.stubEnv('VERCEL', '1')
    mocks.existsSync.mockReturnValue(true)
    mocks.readFile.mockResolvedValue(bytes)
    const localUrl = '/api/files/dramas/old.png'
    expect(await readMediaFile(localUrl)).toEqual(bytes)
    await deleteMediaFile(localUrl)
    expect(mocks.readFile).toHaveBeenCalledWith(`${getUploadDir()}/dramas/old.png`)
    expect(mocks.unlink).toHaveBeenCalledWith(`${getUploadDir()}/dramas/old.png`)
    expect(mocks.findUnique).not.toHaveBeenCalled()
  })
})

describe('database file serving', () => {
  it('serves exact bytes, stored MIME type, and caching headers without filesystem access', async () => {
    // The suffix must not override the MIME type in the database.
    mocks.findUnique.mockResolvedValue(storedFile({ mimeType: 'audio/webm' }))
    const response = await serve()

    expect(response.status).toBe(200)
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes)
    expect(response.headers.get('content-type')).toBe('audio/webm')
    expect(response.headers.get('content-length')).toBe(String(bytes.length))
    expect(response.headers.get('cache-control')).toBe('public, max-age=86400, immutable')
    expect(response.headers.get('last-modified')).toBe(createdAt.toUTCString())
    expectNoFilesystemAccess()
  })

  it.each(['image/svg+xml', 'image/svg+xml; charset=utf-8'])('applies SVG safety headers for stored MIME %s even with a png suffix', async (mimeType) => {
    mocks.findUnique.mockResolvedValue(storedFile({ mimeType }))
    const response = await serve()
    expect(response.headers.get('content-type')).toBe(mimeType)
    expect(response.headers.get('content-disposition')).toBe('attachment')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expectNoFilesystemAccess()
  })

  it('serves extensionless DB URLs', async () => {
    expect((await serve(`db/${id}`)).status).toBe(200)
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id } })
    expectNoFilesystemAccess()
  })

  it('returns 404 for a missing DB file', async () => {
    mocks.findUnique.mockResolvedValue(null)
    expect((await serve()).status).toBe(404)
    expectNoFilesystemAccess()
  })

  it('returns 404 for invalid DB paths without querying the database or filesystem', async () => {
    expect((await serve(`db/${id}.png/extra`)).status).toBe(404)
    expect(mocks.findUnique).not.toHaveBeenCalled()
    expectNoFilesystemAccess()
  })

  it('returns 500 when DB reads fail without falling back to local storage', async () => {
    mocks.findUnique.mockRejectedValue(new Error('DB unavailable'))
    expect((await serve()).status).toBe(500)
    expectNoFilesystemAccess()
  })

  it('preserves local file responses and SVG protection', async () => {
    mocks.existsSync.mockReturnValue(true)
    mocks.readFile.mockResolvedValue(bytes)
    mocks.stat.mockResolvedValue({ mtime: createdAt })
    const response = await serve('dramas/existing.svg')
    expect(response.status).toBe(200)
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes)
    expect(response.headers.get('content-type')).toBe('image/svg+xml')
    expect(response.headers.get('content-disposition')).toBe('attachment')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('last-modified')).toBe(createdAt.toUTCString())
    expect(mocks.readFile).toHaveBeenCalledWith(`${getUploadDir()}/dramas/existing.svg`)
    expect(mocks.findUnique).not.toHaveBeenCalled()
  })
})

describe('optional Blob SDK', () => {
  it('falls back to database storage when importing the SDK fails', async () => {
    vi.stubEnv('STORAGE_MODE', 'vercel-blob')
    vi.stubEnv('VERCEL', '1')
    vi.resetModules()
    vi.doMock('@vercel/blob', () => { throw new Error('Cannot find package @vercel/blob') })
    try {
      const storage = await import('@/lib/file-storage')
      expect((await storage.saveMediaFile(bytes, options)).backend).toBe('database')
      expect(mocks.create).toHaveBeenCalledOnce()
      expectNoFilesystemAccess()
    } finally {
      vi.doMock('@vercel/blob', () => ({ put: mocks.put }))
      vi.resetModules()
    }
  })
})
