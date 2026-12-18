import { useState } from 'react'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import type { ExtractPanelProps } from '../types'

export function useExtractPanelActions({ episode, onRefresh, onUpdateCharacter, onUpdateScene }: Pick<ExtractPanelProps, 'episode' | 'onRefresh' | 'onUpdateCharacter' | 'onUpdateScene'>) {
  const { toast } = useToast()
  const [savingToLibrary, setSavingToLibrary] = useState<string | null>(null)
  const [lockingStyle, setLockingStyle] = useState<string | null>(null)
  const [extractingAssets, setExtractingAssets] = useState(false)

  // AI asset extraction (direct asset_extractor agent call, no agent UI)
  const handleAiExtractAssets = async () => {
    if (!episode) return
    setExtractingAssets(true)
    try {
      const result = await api.ai.extractAssets(episode.id)
      toast({
        title: 'AI 资产提取完成',
        description: `共提取 ${result.extracted} 项，新增角色 ${result.created.characters}、场景 ${result.created.scenes}、道具 ${result.created.props}`,
      })
      // Trigger parent refresh
      if (onRefresh) await onRefresh()
    } catch (err: any) {
      toast({
        title: 'AI 资产提取失败',
        description: err.message || '请稍后重试',
        variant: 'destructive',
      })
    } finally {
      setExtractingAssets(false)
    }
  }

  // Save entity to asset library
  const handleSaveToLibrary = async (type: 'character' | 'scene' | 'prop', id: string, name: string) => {
    const key = `${type}-${id}`
    setSavingToLibrary(key)
    try {
      await api.assets.create({
        name,
        category: type,
        sourceType: type,
        sourceId: id,
      })
      toast({ title: '已保存到资产库', description: `「${name}」已添加为可复用模板` })
    } catch (err: any) {
      toast({ title: '保存失败', description: err.message, variant: 'destructive' })
    } finally {
      setSavingToLibrary(null)
    }
  }

  // Toggle character style lock
  const handleToggleCharacterStyleLock = async (char: any) => {
    setLockingStyle(char.id)
    try {
      if (char.styleLock) {
        await api.ai.unlockCharacterStyle(char.id)
        toast({ title: '风格已解锁', description: `「${char.name}」的形象风格不再锁定` })
      } else {
        const result = await api.ai.lockCharacterStyle(char.id)
        toast({
          title: '风格已锁定',
          description: `「${char.name}」的形象已锁定，后续生成将保持一致性`,
        })
      }
      // Refresh data if callback available
      if (onUpdateCharacter) {
        onUpdateCharacter(char.id, 'styleLock', String(!char.styleLock))
      }
    } catch (err: any) {
      toast({ title: '操作失败', description: err.message, variant: 'destructive' })
    } finally {
      setLockingStyle(null)
    }
  }

  // Toggle scene style lock
  const handleToggleSceneStyleLock = async (scene: any) => {
    setLockingStyle(scene.id)
    try {
      if (scene.styleLock) {
        await api.ai.unlockSceneStyle(scene.id)
        toast({ title: '场景风格已解锁', description: `「${scene.location}」的场景风格不再锁定` })
      } else {
        await api.ai.lockSceneStyle(scene.id)
        toast({
          title: '场景风格已锁定',
          description: `「${scene.location}」的场景已锁定，后续生成将保持一致性`,
        })
      }
      if (onUpdateScene) {
        onUpdateScene(scene.id, 'styleLock', String(!scene.styleLock))
      }
    } catch (err: any) {
      toast({ title: '操作失败', description: err.message, variant: 'destructive' })
    } finally {
      setLockingStyle(null)
    }
  }
  return { savingToLibrary, lockingStyle, extractingAssets, handleAiExtractAssets, handleSaveToLibrary, handleToggleCharacterStyleLock, handleToggleSceneStyleLock }
}
