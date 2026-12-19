import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import {
  parseCharacterBible,
  parseSceneBible,
  parsePropBible,
  parseColorScript,
  assessCharacterBible,
  assessSceneBible,
  assessPropBible,
  bibleSummary,
} from '@/lib/asset-bible'

// POST /api/ai/complete-bible { kind: 'character' | 'scene', id }
// 一键补全圣经：仅用户点击触发（进页面绝不自动跑）。用现有描述 + 剧风格 +
// 色彩脚本让 LLM 填结构化圣经字段，normalize 后落库 bibleVersion+1，
// 返回 bible + assessment。上游错误原文透传，不吞成 generic。

const CHARACTER_FIELDS =
  'identity（身份/年龄感/气质一句话）, face（脸型五官标记）, hair（发型发色）, body（体型身高感）, wardrobe（标志性服装，含颜色款式）, materials（服装/配饰材质）, palette（角色专属配色）, performance（表情姿态习惯）, anchorWords（3-5 个锚点词的字符串数组，下游提示词逐字引用）, taboos（禁忌：绝不能出现的特征）, voice（音色描述）'
const SCENE_FIELDS =
  'space（空间布局/尺度）, setDressing（标志性陈设道具）, materials（主要材质）, timeLight（时间与光线方向质感）, colorTemp（色温）, mood（氛围）, lens（镜头语言：景别/焦段感）, taboos（禁忌：绝不能出现的元素）'

/** LLM 返回里空字段不覆盖已有圣经内容。 */
function nonEmptyEntries(obj: unknown): Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) out[key] = value
    else if (Array.isArray(value) && value.length > 0) out[key] = value
  }
  return out
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
      const { kind, id } = (await request.json()) as { kind?: string; id?: string }
      if (kind !== 'character' && kind !== 'scene' && kind !== 'prop') {
        return NextResponse.json({ error: "kind must be 'character', 'scene' or 'prop'" }, { status: 400 })
      }
      if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

      if (kind === 'character') {
        const character = await db.character.findUnique({ where: { id } })
        if (!character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
        const drama = await (db.drama.findUnique as any)({
          where: { id: character.dramaId },
          select: { title: true, genre: true, style: true, styleTemplate: true, artStyle: true, colorScript: true },
        })
        generationContext.enterWith({ dramaId: character.dramaId })
        const existing = parseCharacterBible((character as any).bible ?? '{}')
        const colorScript = parseColorScript(drama?.colorScript ?? '{}')
        const filled = await aiClient.chatJson<Record<string, unknown>>(
          [
            {
              role: 'system',
              content:
                '你是短剧角色圣经（Character Bible）设计师。只输出 JSON 对象，不要解释。' +
                '字段必须具体、可视化、可逐字复用，避免空泛形容词；与已有描述矛盾时以已有描述为准，' +
                '已有圣经字段非空时保留其含义只做补全。anchorWords 给 3-5 个最具辨识度的锚点词。',
            },
            {
              role: 'user',
              content: [
                `为角色「${character.name}」补全角色圣经，JSON 字段：${CHARACTER_FIELDS}。`,
                `剧目：${drama?.title ?? ''}（${drama?.genre ?? ''}），视觉风格：${drama?.styleTemplate || drama?.artStyle || drama?.style || ''}`,
                `全剧色彩脚本：${JSON.stringify(colorScript)}`,
                `角色现有信息：role=${character.role}，gender=${character.gender}，age=${character.age}，appearance=${character.appearance}，personality=${character.personality}，voiceStyle=${character.voiceStyle}`,
                `已有圣经（保留非空项）：${JSON.stringify(existing)}`,
              ].join('\n'),
            },
          ],
          { temperature: 0.4 },
        )
        const bible = parseCharacterBible({ ...existing, ...nonEmptyEntries(filled) })
        const bibleVersion = (((character as any).bibleVersion as number) || 0) + 1
        const summary = bibleSummary(bible)
        const updated = await (db.character.update as any)({
          where: { id },
          data: {
            bible: JSON.stringify(bible),
            bibleVersion,
            ...(summary ? { appearance: summary } : {}),
            ...(bible.voice ? { voiceStyle: bible.voice } : {}),
          },
        })
        return NextResponse.json({
          kind,
          id,
          bible,
          bibleVersion,
          assessment: assessCharacterBible(bible),
          character: updated,
        })
      }

      if (kind === 'prop') {
        const prop = await db.prop.findUnique({ where: { id } })
        if (!prop) return NextResponse.json({ error: 'Prop not found' }, { status: 404 })
        const drama = await (db.drama.findUnique as any)({ where: { id: prop.dramaId }, select: { title:true, genre:true, style:true, styleTemplate:true, artStyle:true, colorScript:true } })
        generationContext.enterWith({ dramaId: prop.dramaId })
        const existing = parsePropBible((prop as any).bible ?? '{}')
        const filled = await aiClient.chatJson<Record<string, unknown>>([{role:'system',content:'你是道具视觉设定师。只输出具体、可视化的 JSON 对象，已有非空字段保留。字段 type, materials, scale, palette, eraWear, signatureDetails, taboos。'},{role:'user',content:`为道具「${prop.name}」补全圣经。类别=${prop.category}，描述=${prop.description}。已有圣经=${JSON.stringify(existing)}。剧目风格=${drama?.styleTemplate||drama?.artStyle||drama?.style||''}`}],{temperature:0.4})
        const bible = parsePropBible({...existing,...nonEmptyEntries(filled)})
        const bibleVersion = (((prop as any).bibleVersion as number)||0)+1; const summary=bibleSummary(bible)
        const updated=await (db.prop.update as any)({where:{id},data:{bible:JSON.stringify(bible),bibleVersion,...(summary?{description:summary}:{})}})
        return NextResponse.json({kind,id,bible,bibleVersion,assessment:assessPropBible(bible),prop:updated})
      }
      const scene = await db.scene.findUnique({ where: { id } })
      if (!scene) return NextResponse.json({ error: 'Scene not found' }, { status: 404 })
      const drama = await (db.drama.findUnique as any)({
        where: { id: scene.dramaId },
        select: { title: true, genre: true, style: true, styleTemplate: true, artStyle: true, colorScript: true },
      })
      generationContext.enterWith({ dramaId: scene.dramaId })
      const existing = parseSceneBible((scene as any).bible ?? '{}')
      const colorScript = parseColorScript(drama?.colorScript ?? '{}')
      const filled = await aiClient.chatJson<Record<string, unknown>>(
        [
          {
            role: 'system',
            content:
              '你是短剧场景圣经（Scene Bible）设计师。只输出 JSON 对象，不要解释。' +
              '字段必须具体、可视化、可逐字复用；与已有描述矛盾时以已有描述为准，已有圣经字段非空时保留其含义只做补全。',
          },
          {
            role: 'user',
            content: [
              `为场景「${scene.location}」补全场景圣经，JSON 字段：${SCENE_FIELDS}。`,
              `剧目：${drama?.title ?? ''}（${drama?.genre ?? ''}），视觉风格：${drama?.styleTemplate || drama?.artStyle || drama?.style || ''}`,
              `全剧色彩脚本：${JSON.stringify(colorScript)}`,
              `场景现有信息：location=${scene.location}，timeOfDay=${scene.timeOfDay}，description=${scene.description}，prompt=${scene.prompt}`,
              `已有圣经（保留非空项）：${JSON.stringify(existing)}`,
            ].join('\n'),
          },
        ],
        { temperature: 0.4 },
      )
      const bible = parseSceneBible({ ...existing, ...nonEmptyEntries(filled) })
      const bibleVersion = (((scene as any).bibleVersion as number) || 0) + 1
      const summary = bibleSummary(bible)
      const updated = await (db.scene.update as any)({
        where: { id },
        data: {
          bible: JSON.stringify(bible),
          bibleVersion,
          ...(summary ? { description: summary } : {}),
        },
      })
      return NextResponse.json({
        kind,
        id,
        bible,
        bibleVersion,
        assessment: assessSceneBible(bible),
        scene: updated,
      })
    })
  } catch (error) {
    console.error('Failed to complete bible:', error)
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
