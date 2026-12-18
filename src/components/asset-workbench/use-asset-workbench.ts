'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useAppStore, type Character, type DramaDetail } from '@/lib/store'
import { api, type ArtStyleInfo } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import type { AssetType, BatchProgress, SortKey, TypeFilter, UnifiedAsset, ViewMode } from './types'

export function useAssetWorkbench() {
  const navigateToProject = useAppStore((s) => s.navigateToProject)
  const navigateToScriptWorkbench = useAppStore((s) => s.navigateToScriptWorkbench)
  const selectedDramaId = useAppStore((s) => s.selectedDramaId)
  const currentDrama = useAppStore((s) => s.currentDrama)
  const setCurrentDrama = useAppStore((s) => s.setCurrentDrama)
  const { toast } = useToast()

  const [drama, setDrama] = useState<DramaDetail | null>(null)
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [extracting, setExtracting] = useState(false)
  const [assetStatus, setAssetStatus] = useState<{ assetStatus: string; totalCharacters: number; totalScenes: number; totalProps: number; lastExtractionAt?: string } | null>(null)
  const [artStyles, setArtStyles] = useState<ArtStyleInfo[]>([])
  const [selectedStyle, setSelectedStyle] = useState<string | null>(null)
  const [applyingStyle, setApplyingStyle] = useState(false)
  const [polishing, setPolishing] = useState(false)
  const [batchProgress, setBatchProgress] = useState<BatchProgress>({ current: 0, total: 0, active: false })
  const [imageSize, setImageSize] = useState<string>('1:1')
  const [detailAsset, setDetailAsset] = useState<UnifiedAsset | null>(null)
  const [editPrompt, setEditPrompt] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [showAddDialog, setShowAddDialog] = useState(false)
  const [addType, setAddType] = useState<AssetType>('character')
  const [addName, setAddName] = useState('')
  const [addDescription, setAddDescription] = useState('')
  const [showHireDialog, setShowHireDialog] = useState(false)
  const [readyActors, setReadyActors] = useState<Awaited<ReturnType<typeof api.actors.ready>>>([])
  const [selectedActorId, setSelectedActorId] = useState('')
  const [hireRoleName, setHireRoleName] = useState('')
  const [hireRole, setHireRole] = useState('配角')
  const [loadingActors, setLoadingActors] = useState(false)
  const [hiringActor, setHiringActor] = useState(false)

  const loadDrama = useCallback(async () => {
    if (!selectedDramaId) return
    try {
      const d = await api.dramas.get(selectedDramaId)
      setDrama(d)
      setCurrentDrama(d)
      setSelectedStyle(d.artStyle)
    } catch {}
  }, [selectedDramaId, setCurrentDrama])

  const loadExtractStatus = useCallback(async () => {
    if (!selectedDramaId) return
    try { setAssetStatus(await api.dramas.getExtractStatus(selectedDramaId)) } catch {}
  }, [selectedDramaId])

  const loadArtStyles = useCallback(async () => {
    if (!selectedDramaId) return
    try { setArtStyles((await api.artStyle.list(selectedDramaId)).styles) } catch {}
  }, [selectedDramaId])

  useEffect(() => {
    loadDrama()
    loadExtractStatus()
    loadArtStyles()
  }, [loadDrama, loadExtractStatus, loadArtStyles])

  const allAssets = useMemo<UnifiedAsset[]>(() => {
    if (!drama) return []
    const assets: UnifiedAsset[] = []
    for (const c of drama.characters || []) assets.push({ id: c.id, name: c.name, type: 'character', description: c.appearance || c.personality || '', imagePrompt: c.imagePrompt, imageUrl: c.imageUrl, episodeIds: c.episodeIds, createdAt: c.createdAt, raw: c })
    for (const s of drama.scenes || []) assets.push({ id: s.id, name: s.location, type: 'scene', description: s.description || '', imagePrompt: s.prompt || null, imageUrl: s.imageUrl, episodeIds: s.episodeIds, createdAt: s.createdAt, raw: s })
    for (const p of drama.props || []) assets.push({ id: p.id, name: p.name, type: 'prop', description: p.description || '', imagePrompt: p.imagePrompt, imageUrl: p.imageUrl, episodeIds: '', createdAt: p.createdAt, raw: p })
    return assets
  }, [drama])

  const filteredAssets = useMemo(() => {
    let result = allAssets
    if (typeFilter !== 'all') result = result.filter((a) => a.type === typeFilter)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter((a) => a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q))
    }
    result.sort((a, b) => {
      switch (sortKey) {
        case 'name': return a.name.localeCompare(b.name)
        case 'type': return a.type.localeCompare(b.type)
        case 'createdAt': return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        default: return 0
      }
    })
    return result
  }, [allAssets, typeFilter, searchQuery, sortKey])

  const counts = useMemo(() => ({
    all: allAssets.length,
    character: allAssets.filter((a) => a.type === 'character').length,
    scene: allAssets.filter((a) => a.type === 'scene').length,
    prop: allAssets.filter((a) => a.type === 'prop').length,
  }), [allAssets])

  const handleExtractAll = async () => {
    if (!selectedDramaId) return
    setExtracting(true)
    try {
      const result = await api.dramas.extractAssets(selectedDramaId)
      toast({ title: '素材提取完成', description: `角色 ${result.characters} / 场景 ${result.scenes} / 道具 ${result.props}` })
      await loadDrama(); await loadExtractStatus()
    } catch (err: any) { toast({ title: '提取失败', description: err.message, variant: 'destructive' }) } finally { setExtracting(false) }
  }

  const handleReExtract = async () => {
    if (!selectedDramaId) return
    setExtracting(true)
    try {
      const result = await api.dramas.extractAssets(selectedDramaId)
      toast({ title: '重新提取完成', description: `角色 ${result.characters} / 场景 ${result.scenes} / 道具 ${result.props}` })
      await loadDrama(); await loadExtractStatus()
    } catch (err: any) { toast({ title: '重新提取失败', description: err.message, variant: 'destructive' }) } finally { setExtracting(false) }
  }

  const handleApplyStyle = async () => {
    if (!selectedDramaId || !selectedStyle) return
    setApplyingStyle(true)
    try { await api.artStyle.set(selectedDramaId, selectedStyle); toast({ title: '风格已应用', description: `当前风格: ${selectedStyle}` }); await loadDrama() }
    catch (err: any) { toast({ title: '设置风格失败', description: err.message, variant: 'destructive' }) } finally { setApplyingStyle(false) }
  }

  const handlePolishAll = async () => {
    if (!selectedDramaId) return
    setPolishing(true)
    try { const result = await api.dramas.polishPrompts(selectedDramaId, selectedStyle || undefined, true); toast({ title: '提示词润色完成', description: `润色 ${result.polished} 个，跳过 ${result.skipped} 个` }); await loadDrama() }
    catch (err: any) { toast({ title: '润色失败', description: err.message, variant: 'destructive' }) } finally { setPolishing(false) }
  }

  const handleBatchGenerate = async () => {
    if (!selectedDramaId) return
    const assetsToGenerate = filteredAssets.filter((a) => !a.imageUrl)
    if (assetsToGenerate.length === 0) { toast({ title: '没有需要生成的素材', description: '所有筛选结果都已有图片' }); return }
    setBatchProgress({ current: 0, total: assetsToGenerate.length, active: true })
    const concurrencyLimit = 2; let current = 0
    const processAsset = async (asset: UnifiedAsset) => {
      try {
        const style = selectedStyle || undefined
        if (asset.type === 'character') await api.ai.generateCharacterImage(asset.id, style)
        else if (asset.type === 'scene') await api.ai.generateSceneImage(asset.id, style)
        else if (asset.type === 'prop' && asset.imagePrompt) await api.ai.generateImage(asset.imagePrompt, imageSize, undefined, undefined, undefined)
      } catch (err: any) { console.error(`Failed to generate image for ${asset.name}:`, err) }
      finally { current++; setBatchProgress((prev) => ({ ...prev, current })) }
    }
    const queue = [...assetsToGenerate]; const workers: Promise<void>[] = []
    for (let i = 0; i < concurrencyLimit; i++) workers.push((async () => { while (queue.length > 0) { const asset = queue.shift(); if (asset) await processAsset(asset) } })())
    await Promise.all(workers)
    setBatchProgress((prev) => ({ ...prev, active: false }))
    toast({ title: '批量生成完成', description: `已处理 ${assetsToGenerate.length} 个素材` }); await loadDrama()
  }

  const handleGenerateSingle = async (asset: UnifiedAsset) => {
    const style = selectedStyle || undefined
    try {
      if (asset.type === 'character') await api.ai.generateCharacterImage(asset.id, style)
      else if (asset.type === 'scene') await api.ai.generateSceneImage(asset.id, style)
      else if (asset.type === 'prop' && asset.imagePrompt) await api.ai.generateImage(asset.imagePrompt, imageSize, undefined, undefined, undefined)
      toast({ title: '图片生成完成' }); await loadDrama()
    } catch (err: any) { toast({ title: '生成失败', description: err.message, variant: 'destructive' }) }
  }

  const handleDeleteAsset = async (asset: UnifiedAsset) => {
    try {
      if (asset.type === 'character') { toast({ title: '角色暂不支持删除' }); return }
      if (asset.type === 'scene') { toast({ title: '场景暂不支持删除' }); return }
      if (asset.type === 'prop') { await api.props.delete(asset.id); toast({ title: '道具已删除' }) }
      await loadDrama()
    } catch (err: any) { toast({ title: '删除失败', description: err.message, variant: 'destructive' }) }
  }

  const handleAddManual = async () => {
    if (!selectedDramaId || !addName.trim()) return
    try {
      if (addType === 'character') await api.characters.create(selectedDramaId, { name: addName, appearance: addDescription, role: 'supporting', gender: 'unknown' })
      else if (addType === 'scene') await api.scenes.create(selectedDramaId, { location: addName, description: addDescription })
      else if (addType === 'prop') await api.props.create(selectedDramaId, { name: addName, description: addDescription, category: 'other' })
      toast({ title: '素材已添加' }); setShowAddDialog(false); setAddName(''); setAddDescription(''); await loadDrama()
    } catch (err: any) { toast({ title: '添加失败', description: err.message, variant: 'destructive' }) }
  }

  const handleOpenDetail = (asset: UnifiedAsset) => { setDetailAsset(asset); setEditPrompt(asset.imagePrompt || ''); setIsEditing(false) }

  const handleSavePrompt = async () => {
    if (!detailAsset || !selectedDramaId) return
    try {
      if (detailAsset.type === 'character') {
        const char = detailAsset.raw as Character
        await fetch(`/api/dramas/${selectedDramaId}/characters`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...char, imagePrompt: editPrompt }) })
      } else if (detailAsset.type === 'scene') {
        // Scene updates through scene images API or patch
      } else if (detailAsset.type === 'prop') {
        await api.props.update(detailAsset.id, { imagePrompt: editPrompt })
      }
      toast({ title: '提示词已保存' }); setIsEditing(false); await loadDrama()
    } catch (err: any) { toast({ title: '保存失败', description: err.message, variant: 'destructive' }) }
  }

  const openHireDialog = async () => {
    setShowHireDialog(true); setLoadingActors(true)
    try { const actors = await api.actors.ready(); setReadyActors(actors); setSelectedActorId(actors[0]?.id ?? '') }
    catch (err) { toast({ title: '演员列表加载失败', description: err instanceof Error ? err.message : String(err), variant: 'destructive' }) }
    finally { setLoadingActors(false) }
  }

  const hireActor = async () => {
    if (!selectedDramaId || !selectedActorId) return
    setHiringActor(true)
    try { await api.actors.hire(selectedDramaId, { actorId: selectedActorId, roleName: hireRoleName.trim() || undefined, role: hireRole }); toast({ title: '演员已雇佣' }); setShowHireDialog(false); await loadDrama() }
    catch (err) { toast({ title: '雇佣失败', description: err instanceof Error ? err.message : String(err), variant: 'destructive' }) }
    finally { setHiringActor(false) }
  }

  return {
    navigateToProject, navigateToScriptWorkbench, selectedDramaId, currentDrama,
    leftCollapsed, setLeftCollapsed, typeFilter, setTypeFilter, searchQuery, setSearchQuery, viewMode, setViewMode, sortKey, setSortKey,
    extracting, assetStatus, artStyles, selectedStyle, setSelectedStyle, applyingStyle, polishing, batchProgress, imageSize, setImageSize,
    detailAsset, setDetailAsset, editPrompt, setEditPrompt, isEditing, setIsEditing, showAddDialog, setShowAddDialog, addType, setAddType, addName, setAddName, addDescription, setAddDescription,
    showHireDialog, setShowHireDialog, readyActors, selectedActorId, setSelectedActorId, hireRoleName, setHireRoleName, hireRole, setHireRole, loadingActors, hiringActor,
    counts, filteredAssets, loadDrama, loadExtractStatus, handleExtractAll, handleReExtract, handleApplyStyle, handlePolishAll, handleBatchGenerate, handleGenerateSingle, handleDeleteAsset, handleAddManual, handleOpenDetail, handleSavePrompt, openHireDialog, hireActor,
  }
}

export type AssetWorkbenchModel = ReturnType<typeof useAssetWorkbench>
