import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Eye, ImageIcon, Pencil, Trash2 } from 'lucide-react'
import { TYPE_COLORS, TYPE_LABELS, type UnifiedAsset } from './types'

// ── Asset Card (Grid View) ────────────────────────────────

export function AssetCard({
  asset,
  onOpen,
  onGenerate,
  onDelete,
}: {
  asset: UnifiedAsset
  onOpen: (a: UnifiedAsset) => void
  onGenerate: (a: UnifiedAsset) => void
  onDelete: (a: UnifiedAsset) => void
}) {
  const colors = TYPE_COLORS[asset.type]
  const Icon = colors.icon

  return (
    <Card
      className="border-border/50 hover:border-border transition-colors cursor-pointer group"
      onClick={() => onOpen(asset)}
    >
      <CardContent className="p-3 space-y-2">
        {/* Image / Placeholder */}
        <div className="aspect-square rounded-md overflow-hidden bg-muted/30 relative">
          {asset.imageUrl ? (
            <img
              src={asset.imageUrl}
              alt={asset.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className={`w-full h-full flex items-center justify-center ${colors.bg}`}>
              <Icon className={`size-8 ${colors.text} opacity-50`} />
            </div>
          )}
          {/* Hover overlay */}
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
            <Eye className="size-5 text-white" />
          </div>
        </div>

        {/* Info */}
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium truncate flex-1">{asset.name}</span>
            <Badge
              variant="outline"
              className={`text-[9px] px-1 py-0 shrink-0 ${colors.text} ${colors.border}`}
            >
              {TYPE_LABELS[asset.type]}
            </Badge>
          </div>
          <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">
            {asset.description}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 pt-1">
          <Button
            variant="ghost"
            size="sm"
            className="size-6 p-0"
            onClick={(e) => { e.stopPropagation(); onGenerate(asset) }}
            title="生成图片"
          >
            <ImageIcon className="size-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="size-6 p-0"
            onClick={(e) => { e.stopPropagation(); onOpen(asset) }}
            title="编辑"
          >
            <Pencil className="size-3" />
          </Button>
          {asset.type === 'prop' && (
            <Button
              variant="ghost"
              size="sm"
              className="size-6 p-0 text-destructive hover:text-destructive"
              onClick={(e) => { e.stopPropagation(); onDelete(asset) }}
              title="删除"
            >
              <Trash2 className="size-3" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

// ── Asset List Item (List View) ───────────────────────────

export function AssetListItem({
  asset,
  onOpen,
  onGenerate,
  onDelete,
}: {
  asset: UnifiedAsset
  onOpen: (a: UnifiedAsset) => void
  onGenerate: (a: UnifiedAsset) => void
  onDelete: (a: UnifiedAsset) => void
}) {
  const colors = TYPE_COLORS[asset.type]
  const Icon = colors.icon

  return (
    <div
      className="flex items-center gap-3 p-2.5 rounded-lg border border-border/50 hover:bg-muted/30 cursor-pointer transition-colors"
      onClick={() => onOpen(asset)}
    >
      {/* Thumbnail */}
      <div className="size-12 rounded-md overflow-hidden bg-muted/30 shrink-0">
        {asset.imageUrl ? (
          <img src={asset.imageUrl} alt={asset.name} className="w-full h-full object-cover" />
        ) : (
          <div className={`w-full h-full flex items-center justify-center ${colors.bg}`}>
            <Icon className={`size-4 ${colors.text} opacity-50`} />
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium truncate">{asset.name}</span>
          <Badge
            variant="outline"
            className={`text-[9px] px-1 py-0 shrink-0 ${colors.text} ${colors.border}`}
          >
            {TYPE_LABELS[asset.type]}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground truncate mt-0.5">
          {asset.description}
        </p>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          className="size-7 p-0"
          onClick={(e) => { e.stopPropagation(); onGenerate(asset) }}
          title="生成图片"
        >
          <ImageIcon className="size-3.5" />
        </Button>
        {asset.type === 'prop' && (
          <Button
            variant="ghost"
            size="sm"
            className="size-7 p-0 text-destructive hover:text-destructive"
            onClick={(e) => { e.stopPropagation(); onDelete(asset) }}
            title="删除"
          >
            <Trash2 className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  )
}
