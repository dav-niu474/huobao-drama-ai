import { useCallback, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { ACCEPTED_TYPES, MAX_FILE_SIZE } from './constants'
import type { ParsedCharacter, ParsedEpisode, ParsedProp, ParsedResult, ParsedScene } from './types'

export function useScriptUploadDialog(
  onOpenChange: (open: boolean) => void,
  onSuccess: () => void,
) {
  const { toast } = useToast()

  // Step: 0=upload, 1=parsing, 2=confirm
  const [step, setStep] = useState(0)
  const [uploadingText, setUploadingText] = useState('')
  const [fileName, setFileName] = useState('')
  const [charCount, setCharCount] = useState(0)
  const [parsing, setParsing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [uploading, setUploading] = useState(false)  // 文件上传中状态
  const [parseProgress, setParseProgress] = useState('')  // AI解析进度文字

  // Parsed result (editable)
  const [title, setTitle] = useState('')
  const [genre, setGenre] = useState('都市')
  const [style, setStyle] = useState('realistic')
  const [episodes, setEpisodes] = useState<ParsedEpisode[]>([])
  const [summary, setSummary] = useState('')
  const [autoPipeline, setAutoPipeline] = useState(true)
  const [characters, setCharacters] = useState<ParsedCharacter[]>([])
  const [scenes, setScenes] = useState<ParsedScene[]>([])
  const [props, setProps] = useState<ParsedProp[]>([])

  // Drag state
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // ── Reset state ──
  const reset = useCallback(() => {
    setStep(0)
    setUploadingText('')
    setFileName('')
    setCharCount(0)
    setParsing(false)
    setCreating(false)
    setUploading(false)
    setParseProgress('')
    setTitle('')
    setGenre('都市')
    setStyle('realistic')
    setEpisodes([])
    setSummary('')
    setAutoPipeline(true)
    setDragging(false)
    setCharacters([])
    setScenes([])
    setProps([])
  }, [])

  const handleClose = (open: boolean) => {
    if (!open) {
      reset()
    }
    onOpenChange(open)
  }

  // ── Process file ──
  const processFile = useCallback(async (file: File) => {
    // Validate type
    const ext = '.' + file.name.split('.').pop()?.toLowerCase()
    if (!ACCEPTED_TYPES.includes(ext)) {
      toast({ title: '不支持的文件格式', description: `请上传 ${ACCEPTED_TYPES.join('/')} 格式的文件`, variant: 'destructive' })
      return
    }
    // Validate size
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: '文件过大', description: '文件大小不能超过 10MB', variant: 'destructive' })
      return
    }

    setUploading(true)  // 立即显示上传状态
    setFileName(file.name)

    try {
      const result = await api.upload.script(file)
      setUploadingText(result.text)
      setCharCount(result.charCount)

      // Auto-parse with simple heuristics
      const parsed = simpleParse(result.text, result.fileName)
      setTitle(parsed.title)
      setGenre(parsed.genre)
      setStyle(parsed.style)
      setEpisodes(parsed.episodes)
      setSummary(parsed.summary)

      setUploading(false)
      setStep(1) // Move to AI parsing step
    } catch (err) {
      setUploading(false)
      setFileName('')
      toast({ title: '上传失败', description: String(err), variant: 'destructive' })
    }
  }, [toast])

  // ── Simple client-side parse (no AI needed for basic splitting) ──
  function simpleParse(text: string, fName: string): ParsedResult {
    // Try to detect episode boundaries
    const episodePatterns = [
      /第[一二三四五六七八九十百\d]+[集章幕部]/g,
      /Episode\s+\d+/gi,
      /EP\.?\s*\d+/gi,
    ]

    let splits: { index: number; title: string }[] = []

    for (const pattern of episodePatterns) {
      let match
      while ((match = pattern.exec(text)) !== null) {
        // Extract a bit more context for the title (up to 30 chars after the marker)
        const afterText = text.slice(match.index, match.index + 30).split('\n')[0].trim()
        splits.push({ index: match.index, title: afterText })
      }
      if (splits.length > 0) break
    }

    // Sort by position
    splits.sort((a, b) => a.index - b.index)

    let episodes: ParsedEpisode[]
    if (splits.length >= 2) {
      // Multi-episode detected
      episodes = splits.map((s, i) => {
        const start = s.index
        const end = i < splits.length - 1 ? splits[i + 1].index : text.length
        return {
          title: s.title.length > 20 ? s.title.slice(0, 20) + '...' : s.title,
          rawContent: text.slice(start, end).trim(),
        }
      })
    } else {
      // Single episode
      episodes = [{
        title: '第1集',
        rawContent: text.trim(),
      }]
    }

    // Infer genre from keywords
    const genreKeywords: Record<string, string[]> = {
      '甜宠': ['总裁', '霸总', '甜', '宠', '恋爱', '爱情', '告白', '吻'],
      '都市': ['公司', '职场', '城市', '公寓', '地铁', '咖啡'],
      '古装': ['朝', '皇宫', '太后', '将军', '武功', '江湖', '帝', '宫'],
      '悬疑': ['案件', '凶手', '侦探', '线索', '尸体', '谋杀', '真相'],
      '科幻': ['未来', '机器人', 'AI', '太空', '星际', '时间旅行', '宇宙'],
      '复仇': ['复仇', '报仇', '陷害', '背叛', '反击'],
      '励志': ['梦想', '奋斗', '逆袭', '坚持', '成长'],
      '校园': ['学校', '同学', '老师', '考试', '校园', '教室', '社团'],
    }

    let detectedGenre = '都市'
    let maxHits = 0
    for (const [g, keywords] of Object.entries(genreKeywords)) {
      const hits = keywords.filter(kw => text.includes(kw)).length
      if (hits > maxHits) {
        maxHits = hits
        detectedGenre = g
      }
    }

    // Infer title from filename
    const inferredTitle = fName.replace(/\.(txt|md|docx|pdf)$/i, '').replace(/[_-]/g, ' ')

    return {
      title: inferredTitle || '新短剧项目',
      genre: detectedGenre,
      style: 'realistic',
      totalEpisodes: episodes.length,
      episodes,
      characters: [],
      scenes: [],
      props: [],
      summary: `${episodes.length}集剧本，共${text.length.toLocaleString()}字`,
    }
  }

  // ── AI Parse (using script_parser agent with streaming) ──
  const handleAiParse = useCallback(async () => {
    if (!uploadingText.trim()) return
    setParsing(true)
    setParseProgress('正在启动AI解析...')

    try {
      // Use the streaming agent API for real-time progress
      const result = await api.ai.agentStream(
        'script_parser',
        '__upload__',  // dummy episodeId
        '__upload__',  // dummy dramaId
        `请分析以下剧本文本，识别剧本结构，拆分集数，推断题材和风格：\n\n${uploadingText.slice(0, 30000)}${uploadingText.length > 30000 ? '\n\n[文本已截断，共' + uploadingText.length + '字]' : ''}`,
        (data) => {
          // Update progress text from SSE events
          if (data.step === 'thinking') {
            setParseProgress('AI正在思考分析策略...')
          } else if (data.step === 'tool_call') {
            const toolName = data.toolName || data.tool || ''
            if (toolName === 'read_uploaded_text') {
              setParseProgress('正在读取剧本文本...')
            } else if (toolName === 'save_parsed_script') {
              setParseProgress('正在保存解析结果...')
            } else {
              setParseProgress(`正在执行: ${toolName}...`)
            }
          } else if (data.step === 'tool_result') {
            setParseProgress('正在处理工具返回结果...')
          } else if (data.step === 'text') {
            setParseProgress('AI正在生成分析...')
          } else if (data.message) {
            setParseProgress(data.message)
          }
        }
      )

      // Extract parsed data from toolCalls
      const toolCalls = result.toolCalls as Array<{ name: string; arguments: Record<string, unknown>; result: unknown }> | undefined
      const saveCall = toolCalls?.find(
        (tc) => tc.name === 'save_parsed_script'
      )
      if (saveCall && saveCall.result && !((saveCall.result as Record<string, unknown>)?.error)) {
        const data = saveCall.result as Record<string, any>
        if (data.title) setTitle(data.title)
        if (data.genre) setGenre(data.genre)
        if (data.style) setStyle(data.style)
        if (data.episodes?.length) {
          setEpisodes(data.episodes.map((ep: any, i: number) => ({
            title: ep.title || `第${i + 1}集`,
            rawContent: ep.content || ep.rawContent || '',
          })))
        }
        if (data.summary) setSummary(data.summary)
        if (data.characters?.length) setCharacters(data.characters)
        if (data.scenes?.length) setScenes(data.scenes)
        if (data.props?.length) setProps(data.props)
      }

      setParseProgress('')
      setStep(2) // Move to confirm step
    } catch (err) {
      // Fallback: even if AI parse fails, we still have simpleParse results
      setParseProgress('')
      toast({ title: 'AI解析未成功，已使用基础解析', description: '你可以手动调整信息后创建', variant: 'default' })
      setStep(2)
    } finally {
      setParsing(false)
    }
  }, [uploadingText, toast])

  // AI parse is user-triggered only (no auto-trigger)

  // ── Create project ──
  const handleCreate = useCallback(async () => {
    if (!title.trim()) return
    setCreating(true)
    try {
      await api.createFromScript({
        title: title.trim(),
        genre,
        style,
        episodes: episodes.filter(ep => ep.rawContent.trim()),
        characters: characters.length > 0 ? characters : undefined,
        scenes: scenes.length > 0 ? scenes : undefined,
        props: props.length > 0 ? props : undefined,
        autoStartPipeline: autoPipeline,
      })
      toast({ title: '项目创建成功', description: `已创建「${title}」项目，包含${episodes.length}集内容` })
      handleClose(false)
      onSuccess()
    } catch (err) {
      toast({ title: '创建失败', description: String(err), variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }, [title, genre, style, episodes, characters, scenes, props, autoPipeline, toast, handleClose, onSuccess])

  // ── Drop handlers ──
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(true)
  }
  const handleDragLeave = () => setDragging(false)
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) processFile(file)
  }
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
  }

  // ── Episode title edit ──
  const updateEpisodeTitle = (index: number, newTitle: string) => {
    setEpisodes(prev => prev.map((ep, i) => i === index ? { ...ep, title: newTitle } : ep))
  }

  return {
    step,
    setStep,
    fileName,
    charCount,
    parsing,
    creating,
    uploading,
    parseProgress,
    title,
    setTitle,
    genre,
    setGenre,
    style,
    setStyle,
    episodes,
    autoPipeline,
    setAutoPipeline,
    characters,
    scenes,
    props,
    dragging,
    setDragging,
    fileInputRef,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleFileSelect,
    handleAiParse,
    handleCreate,
    updateEpisodeTitle,
    processFile,
    handleClose,
  }
}

export type ScriptUploadDialogState = ReturnType<typeof useScriptUploadDialog>
