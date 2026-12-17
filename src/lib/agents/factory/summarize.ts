// ============================================================
// Summarize tool results for display
// ============================================================

export function summarizeToolResult(toolName: string, result: unknown): string {
  if (!result || typeof result !== 'object') return String(result)

  const r = result as Record<string, unknown>

  switch (toolName) {
    case 'read_uploaded_text':
      return `读取到上传文本 (${String(r.charCount || 0)}字符)`
    case 'save_parsed_script':
      return r.success ? `剧本解析完成：${String((r.data as Record<string, unknown>)?.title || '')}，${String((r.data as Record<string, unknown>)?.totalEpisodes || 0)}集` : '解析失败'
    case 'read_episode_script':
      return `读取到剧本内容 (${String(r.rawContent || '').length}字原始内容, ${String(r.scriptContent || '').length}字已改写)`
    case 'save_script':
      return r.success ? '剧本已保存' : '保存失败'
    case 'read_script_for_extraction':
      return `读取到剧本内容 (${String(r.scriptContent || '').length}字)`
    case 'read_existing_characters':
      return `已有 ${Array.isArray(r) ? r.length : 0} 个角色`
    case 'read_existing_scenes':
      return `已有 ${Array.isArray(r) ? r.length : 0} 个场景`
    case 'save_characters': {
      const results = r.results as Array<{ name: string; action: string }> | undefined
      if (results) {
        const created = results.filter(x => x.action === 'created').length
        const merged = results.filter(x => x.action === 'merged').length
        return `处理 ${results.length} 个角色 (新建${created}, 合并${merged})`
      }
      return '角色保存完成'
    }
    case 'save_scenes': {
      const results = r.results as Array<{ location: string; action: string }> | undefined
      if (results) {
        const created = results.filter(x => x.action === 'created').length
        const merged = results.filter(x => x.action === 'merged').length
        return `处理 ${results.length} 个场景 (新建${created}, 合并${merged})`
      }
      return '场景保存完成'
    }
    case 'read_storyboard_context':
      return `读取到剧本、${String((r as any).characters?.length || 0)}个角色、${String((r as any).scenes?.length || 0)}个场景`
    case 'save_storyboards': {
      const count = r.count || 0
      const append = r.append ? '(追加模式)' : '(替换模式)'
      return r.success ? `已保存 ${count} 个分镜镜头${append}` : '保存失败'
    }
    case 'update_storyboard':
      return r.success ? `镜头已更新` : '更新失败'
    case 'get_characters':
      return `获取到 ${Array.isArray(r) ? r.length : 0} 个角色`
    case 'list_available_voices':
      return `可用音色 ${Array.isArray(r) ? r.length : 0} 个`
    case 'assign_voice':
      return r.success ? `已为"${r.character}"分配音色"${r.voiceName}"` : '分配失败'
    case 'read_characters':
      return `读取到 ${Array.isArray(r) ? r.length : 0} 个角色`
    case 'read_scenes':
      return `读取到 ${Array.isArray(r) ? r.length : 0} 个场景`
    case 'read_shots':
      return `读取到 ${Array.isArray(r) ? r.length : 0} 个分镜`
    case 'generate_character_prompt':
      return r.success ? `角色"${r.characterName}"提示词已生成` : '生成失败'
    case 'generate_scene_prompt':
      return r.success ? `场景"${r.sceneLocation}"提示词已生成` : '生成失败'
    case 'generate_grid_prompt':
      return r.success ? `镜头 ${r.shotNumber} 宫格提示词已生成` : '生成失败'
    default:
      return r.success ? '执行成功' : String(r.message || r.error || '完成')
  }
}
