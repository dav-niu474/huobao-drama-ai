'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useAppStore, type Asset } from '@/lib/store'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog'
import { Library, UserCircle, MapPin, Package, Search, Plus, ArrowLeft, X, Store } from 'lucide-react'
import { UserMenu } from '@/components/user-menu'
import { AssetCard, AssetDetailDialog, CreateAssetDialog } from './asset-library/asset-library-parts'
import { useAssetLibrary } from './asset-library/use-asset-library'

// ── Main AssetLibraryView ────────────────────────────────────

export function AssetLibraryView() {
  const ta = useTranslations('assetLibrary')
  const tc = useTranslations('common')
  const { navigateToProjects, navigateToMarketplace } = useAppStore()
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const { assets, total, loading, category, setCategory, search, setSearch, page, setPage, fetchAssets, handleApply, handleDelete, dramaList, deleting, deleteTarget, setDeleteTarget } = useAssetLibrary()
  const handleSelectAsset = (asset: Asset) => {
    setSelectedAsset(asset)
    setDetailOpen(true)
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={navigateToProjects}>
              <ArrowLeft className="size-4" />
            </Button>
            <Library className="size-6 text-primary" />
            <h1 className="text-xl sm:text-2xl font-bold">{ta('title')}</h1>
            {total > 0 && (
              <Badge variant="secondary" className="text-xs">
                {ta('assetCount', { count: total })}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={navigateToMarketplace}>
              <Store className="size-4" />
              <span className="hidden sm:inline">角色市场</span>
            </Button>
            <Button
              onClick={() => setCreateOpen(true)}
              className="amber-glow"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">{ta('newAsset')}</span>
            </Button>
            <UserMenu />
          </div>
        </div>
      </header>

      {/* Filters */}
      <div className="border-b border-border/30 bg-background/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
          {/* Category tabs */}
          <Tabs value={category} onValueChange={setCategory}>
            <TabsList className="h-8">
              <TabsTrigger value="all" className="text-xs px-3">{ta('all')}</TabsTrigger>
              <TabsTrigger value="character" className="text-xs px-3">
                <UserCircle className="size-3.5 mr-1" />
                {ta('character')}
              </TabsTrigger>
              <TabsTrigger value="scene" className="text-xs px-3">
                <MapPin className="size-3.5 mr-1" />
                {ta('scene')}
              </TabsTrigger>
              <TabsTrigger value="prop" className="text-xs px-3">
                <Package className="size-3.5 mr-1" />
                {ta('prop')}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder={ta('searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-xs pl-8"
            />
            {search && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 size-6 p-0"
                onClick={() => setSearch('')}
              >
                <X className="size-3" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6">
        {loading && assets.length === 0 ? (
          /* Loading skeleton */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="overflow-hidden py-0 gap-0">
                <div className="h-32 shimmer" />
                <CardContent className="p-3 space-y-2">
                  <div className="h-4 w-3/4 shimmer rounded" />
                  <div className="h-3 w-1/2 shimmer rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : assets.length === 0 ? (
          /* Empty state */
          <div className="flex items-center justify-center py-24">
            <Card className="w-full max-w-sm border-dashed border-2 border-border/50 hover:border-primary/40 transition-colors cursor-pointer py-0 gap-0"
              onClick={() => setCreateOpen(true)}
            >
              <CardContent className="p-8 flex flex-col items-center gap-4 text-muted-foreground">
                <div className="size-14 rounded-full bg-muted flex items-center justify-center">
                  <Plus className="size-7 text-primary" />
                </div>
                <p className="text-sm font-medium">{ta('emptyTitle')}</p>
                <p className="text-xs opacity-70">{ta('emptyDescription')}</p>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Asset grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {assets.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
                onSelect={() => handleSelectAsset(asset)}
                onDelete={() => setDeleteTarget(asset)}
                onApply={(dramaId) => handleApply(asset.id, dramaId)}
                dramas={dramaList}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {total > 20 && (
          <div className="flex items-center justify-center gap-2 mt-6">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              {ta('previousPage')}
            </Button>
            <span className="text-xs text-muted-foreground">
              {ta('pageInfo', { page, totalPages: Math.ceil(total / 20) })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= Math.ceil(total / 20)}
              onClick={() => setPage(page + 1)}
            >
              {ta('nextPage')}
            </Button>
          </div>
        )}
      </main>

      {/* Asset Detail Dialog */}
      <AssetDetailDialog
        asset={selectedAsset}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onDelete={() => {
          if (selectedAsset) {
            setDeleteTarget(selectedAsset)
            setDetailOpen(false)
          }
        }}
        onApply={(dramaId) => {
          if (selectedAsset) {
            handleApply(selectedAsset.id, dramaId)
          }
        }}
        dramas={dramaList}
      />

      {/* Create Asset Dialog */}
      <CreateAssetDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={fetchAssets}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ta('deleteConfirm')}</AlertDialogTitle>
            <AlertDialogDescription>
              {ta('deleteWarning', { name: deleteTarget?.name || '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? ta('deleting') : ta('confirmDelete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
