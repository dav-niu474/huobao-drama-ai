import { ToolExecutor, ParsedScriptResult, consumeUploadedText, uploadContext } from './shared'

// ============================================================

export const readUploadedText: ToolExecutor = async (_params, _context) => {
  const tempId = uploadContext.getStore()
  if (!tempId) {
    throw new Error('No uploaded text available. The upload temp ID was not set.')
  }
  const text = consumeUploadedText(tempId)
  if (!text) {
    throw new Error('Uploaded text not found or has expired. Please re-upload the file.')
  }
  return {
    text,
    charCount: text.length,
    message: `成功读取上传文本，共${text.length}个字符`,
  }
}

export const saveParsedScript: ToolExecutor = async (params, _context) => {
  const title = params.title as string
  const genre = params.genre as string
  const style = params.style as string
  const totalEpisodes = params.totalEpisodes as number
  const episodes = params.episodes as Array<{
    title: string
    content: string
    scenes?: Array<{
      sceneNumber: number
      location: string
      timeOfDay?: string
      description?: string
      content: string
    }>
  }>
  const characters = params.characters as Array<{
    name: string
    role?: string
    gender?: string
    description?: string
  }>
  const scenes = params.scenes as Array<{
    location: string
    timeOfDay?: string
    description?: string
  }>
  const props = params.props as Array<{
    name: string
    description?: string
  }>
  const summary = params.summary as string

  // Validate required fields
  if (!title) throw new Error('title is required')
  if (!genre) throw new Error('genre is required')
  if (!style) throw new Error('style is required')
  if (!totalEpisodes || totalEpisodes < 1) throw new Error('totalEpisodes must be >= 1')
  if (!episodes || !Array.isArray(episodes) || episodes.length === 0) {
    throw new Error('episodes must be a non-empty array')
  }
  if (!summary) throw new Error('summary is required')

  // Validate genre enum
  const validGenres = ['都市', '古装', '悬疑', '科幻', '甜宠', '复仇', '励志', '校园']
  if (!validGenres.includes(genre)) {
    throw new Error(`Invalid genre "${genre}". Must be one of: ${validGenres.join('/')}`)
  }

  // Validate style enum
  const validStyles = ['realistic', 'anime', 'cinematic', 'comic', 'watercolor', '3d']
  if (!validStyles.includes(style)) {
    throw new Error(`Invalid style "${style}". Must be one of: ${validStyles.join('/')}`)
  }

  // Validate each episode
  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i]
    if (!ep.title) throw new Error(`Episode ${i + 1} is missing title`)
    if (!ep.content) throw new Error(`Episode ${i + 1} is missing content`)
    // Validate episode scenes if provided
    if (ep.scenes && Array.isArray(ep.scenes)) {
      for (let j = 0; j < ep.scenes.length; j++) {
        const sc = ep.scenes[j]
        if (!sc.location) throw new Error(`Episode ${i + 1} Scene ${j + 1} is missing location`)
        if (!sc.content) throw new Error(`Episode ${i + 1} Scene ${j + 1} is missing content`)
      }
    }
  }

  // Normalize characters: default to empty array, fill defaults
  const normalizedCharacters = Array.isArray(characters)
    ? characters.map((c) => ({
        name: c.name,
        role: c.role || 'supporting',
        gender: c.gender || 'unknown',
        description: c.description || '',
      }))
    : []

  // Normalize scenes: default to empty array, fill defaults
  const normalizedScenes = Array.isArray(scenes)
    ? scenes.map((s) => ({
        location: s.location,
        timeOfDay: s.timeOfDay || 'day',
        description: s.description || '',
      }))
    : []

  // Normalize props: default to empty array, fill defaults
  const normalizedProps = Array.isArray(props)
    ? props.map((p) => ({
        name: p.name,
        description: p.description || '',
      }))
    : []

  // Normalize episode scenes
  const normalizedEpisodes = episodes.map((ep) => ({
    title: ep.title,
    content: ep.content,
    scenes: Array.isArray(ep.scenes)
      ? ep.scenes.map((sc) => ({
          sceneNumber: typeof sc.sceneNumber === 'number' ? sc.sceneNumber : 0,
          location: sc.location,
          timeOfDay: sc.timeOfDay || 'day',
          description: sc.description || '',
          content: sc.content,
        }))
      : [],
  }))

  const result: ParsedScriptResult = {
    title,
    genre,
    style,
    totalEpisodes,
    episodes: normalizedEpisodes,
    characters: normalizedCharacters,
    scenes: normalizedScenes,
    props: normalizedProps,
    summary,
  }

  return {
    success: true,
    data: result,
    message: `剧本解析完成："${title}"，${genre}题材，共${totalEpisodes}集，检测到${normalizedCharacters.length}个角色、${normalizedScenes.length}个场景、${normalizedProps.length}个道具`,
  }
}

