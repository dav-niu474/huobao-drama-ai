'use client'

import { Dispatch, SetStateAction } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import { Star, Download, Users, Loader2, Gift, ShoppingCart, MessageSquare } from 'lucide-react'
import { safeJsonParse } from './utils'
import { TemplateDetail } from './types'

type Props = { detailTemplate: TemplateDetail | null; detailLoading: boolean; purchasing: string | null; reviewRating: number; reviewComment: string; setDetailTemplate: Dispatch<SetStateAction<TemplateDetail | null>>; setReviewRating: (rating: number) => void; setReviewComment: (comment: string) => void; handlePurchase: (id: string) => void; handleReview: () => void; tm: (key: string, values?: Record<string, number>) => string }

export function TemplateDetailDialog({ detailTemplate, detailLoading, purchasing, reviewRating, reviewComment, setDetailTemplate, setReviewRating, setReviewComment, handlePurchase, handleReview, tm }: Props) {
  return (
      <Dialog open={!!detailTemplate} onOpenChange={() => setDetailTemplate(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">{detailTemplate?.name}</DialogTitle>
          </DialogHeader>
          {detailLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          ) : detailTemplate ? (
            <div className="space-y-4">
              {/* Preview images */}
              <div className="grid grid-cols-3 gap-2">
                {safeJsonParse<string[]>(detailTemplate.referenceImages, []).map((url: string, i: number) => (
                  <div key={i} className="aspect-square rounded-md bg-muted/30 overflow-hidden">
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </div>
                ))}
                {safeJsonParse<string[]>(detailTemplate.referenceImages, []).length === 0 && (
                  <div className="col-span-3 h-32 rounded-md bg-muted/30 flex items-center justify-center">
                    <Users className="size-10 text-muted-foreground/30" />
                  </div>
                )}
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground text-xs">{tm('description')}</span>
                  <p className="mt-0.5 text-xs">{detailTemplate.description || '—'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{tm('personality')}</span>
                  <p className="mt-0.5 text-xs">{detailTemplate.personality || '—'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{tm('appearance')}</span>
                  <p className="mt-0.5 text-xs">{detailTemplate.appearance || '—'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">{tm('categoryLabel')}</span>
                  <p className="mt-0.5 text-xs">{detailTemplate.category}</p>
                </div>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1"><Star className="size-3.5 text-amber-500" />{detailTemplate.rating.toFixed(1)}</span>
                <span className="flex items-center gap-1"><Download className="size-3.5" />{detailTemplate.downloadCount} {tm('downloads')}</span>
                <span className="flex items-center gap-1"><Users className="size-3.5" />{detailTemplate.creator.name}</span>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-1">
                {safeJsonParse<string[]>(detailTemplate.tags, []).map((tag: string, i: number) => (
                  <Badge key={i} variant="secondary" className="text-[10px]">{tag}</Badge>
                ))}
              </div>

              <Separator />

              {/* Purchase button */}
              <Button
                className="w-full gap-2"
                onClick={() => handlePurchase(detailTemplate.id)}
                disabled={purchasing === detailTemplate.id}
              >
                {purchasing === detailTemplate.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : detailTemplate.licenseType === 'free' ? (
                  <Gift className="size-4" />
                ) : (
                  <ShoppingCart className="size-4" />
                )}
                {detailTemplate.licenseType === 'free' ? tm('getFree') : tm('purchase', { price: detailTemplate.price })}
              </Button>

              <Separator />

              {/* Reviews */}
              <div>
                <h4 className="text-sm font-medium mb-2 flex items-center gap-1.5">
                  <MessageSquare className="size-4" />{tm('reviews', { count: detailTemplate.reviews.length })}
                </h4>
                {detailTemplate.reviews.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">{tm('noReviews')}</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {detailTemplate.reviews.map(review => (
                      <div key={review.id} className="p-2.5 rounded-md border border-border/50 text-xs">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">{review.user.name}</span>
                          <div className="flex">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} className={`size-2.5 ${i < review.rating ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/30'}`} />
                            ))}
                          </div>
                        </div>
                        {review.comment && <p className="text-muted-foreground">{review.comment}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Add review */}
                <div className="mt-3 p-3 rounded-md border border-border/50 space-y-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs">{tm('rating')}</Label>
                    <div className="flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <button key={i} onClick={() => setReviewRating(i + 1)}>
                          <Star className={`size-4 ${i < reviewRating ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/30'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder={tm('writeReview')}
                      value={reviewComment}
                      onChange={e => setReviewComment(e.target.value)}
                      className="text-xs"
                    />
                    <Button size="sm" onClick={handleReview} className="text-xs shrink-0">{tm('submit')}</Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

  )
}
