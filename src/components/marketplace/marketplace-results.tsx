'use client'

import { motion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Users, Star, Download, Eye, Gift, Crown } from 'lucide-react'
import { Template } from './types'
import { safeJsonParse } from './utils'

type Props = { loading: boolean; templates: Template[]; tm: (key: string) => string; setPublishOpen: (open: boolean) => void; handleViewDetail: (id: string) => void }
export function MarketplaceResults({ loading, templates, tm, setPublishOpen, handleViewDetail }: Props) {
  return (
    <>
        {loading && templates.length === 0 ? (
          /* Loading skeleton */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="overflow-hidden py-0 gap-0">
                <div className="h-40 shimmer" />
                <CardContent className="p-3 space-y-2">
                  <div className="h-4 w-3/4 shimmer rounded" />
                  <div className="h-3 w-1/2 shimmer rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : templates.length === 0 ? (
          /* Empty state */
          <div className="flex items-center justify-center py-24">
            <Card className="w-full max-w-sm border-dashed border-2 border-border/50 hover:border-primary/40 transition-colors cursor-pointer py-0 gap-0"
              onClick={() => setPublishOpen(true)}
            >
              <CardContent className="p-8 flex flex-col items-center gap-4 text-muted-foreground">
                <div className="size-14 rounded-full bg-muted flex items-center justify-center">
                  <Users className="size-7 text-primary" />
                </div>
                <p className="text-sm font-medium">{tm('noTemplates')}</p>
                <p className="text-xs opacity-70">{tm('publishTemplate')}</p>
              </CardContent>
            </Card>
          </div>
        ) : (
          /* Template grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {templates.map(t => {
              const images = safeJsonParse<string[]>(t.referenceImages, [])
              const thumbnail = images[0] || null
              return (
                <motion.div key={t.id} whileHover={{ y: -4 }} layout>
                  <Card
                    className="cursor-pointer group border-border/60 hover:border-primary/40 hover:shadow-[0_0_16px_oklch(0.72_0.15_75/0.2)] transition-all duration-300 py-0 gap-0 overflow-hidden"
                    onClick={() => handleViewDetail(t.id)}
                  >
                    {/* Thumbnail */}
                    <div className="relative h-40 bg-muted/40 overflow-hidden">
                      {thumbnail ? (
                        <img src={thumbnail} alt={t.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Users className="size-10 text-muted-foreground/30" />
                        </div>
                      )}
                      {/* License badge */}
                      <div className="absolute top-2 right-2">
                        {t.licenseType === 'free' ? (
                          <Badge className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20 backdrop-blur-sm">
                            <Gift className="size-2.5 mr-0.5" />{tm('free')}
                          </Badge>
                        ) : t.licenseType === 'exclusive' ? (
                          <Badge className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/20 backdrop-blur-sm">
                            <Crown className="size-2.5 mr-0.5" />¥{t.price}
                          </Badge>
                        ) : (
                          <Badge className="text-[10px] backdrop-blur-sm">
                            ¥{t.price}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <CardContent className="p-3">
                      {/* Name */}
                      <h4 className="text-sm font-semibold truncate">{t.name}</h4>

                      {/* Description */}
                      {t.description && (
                        <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{t.description}</p>
                      )}

                      {/* Stats */}
                      <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-0.5">
                          <Star className="size-3 text-amber-500" />{t.rating.toFixed(1)}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Download className="size-3" />{t.downloadCount}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Eye className="size-3" />{t._count.purchases}
                        </span>
                      </div>

                      {/* Creator */}
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/30">
                        <div className="flex items-center gap-1.5">
                          <div className="size-5 rounded-full bg-muted flex items-center justify-center">
                            <Users className="size-3 text-muted-foreground" />
                          </div>
                          <span className="text-[11px] text-muted-foreground">{t.creator.name}</span>
                        </div>
                        {t.featured && (
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                            <Crown className="size-2.5 mr-0.5 text-amber-500" />{tm('featured')}
                          </Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}
    </>
  )
}
