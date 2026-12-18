import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Search, X } from 'lucide-react'
import type { useProjectList } from './use-project-list'
import { ProjectCard } from './project-card'

type ProjectListContentProps = Pick<ReturnType<typeof useProjectList>, 'dramas' | 'loading' | 'resetWizard' | 'tp' | 'tc' | 'visibleDramas' | 'searchQuery' | 'setSearchQuery' | 'genreFilter' | 'setGenreFilter' | 'sortBy' | 'setSortBy' | 'genreOptions' | 'navigateToProject' | 'setDeleteTarget' | 'setCreateOpen'>

export function ProjectListContent({ dramas, loading, resetWizard, tp, tc, visibleDramas, searchQuery, setSearchQuery, genreFilter, setGenreFilter, sortBy, setSortBy, genreOptions, navigateToProject, setDeleteTarget, setCreateOpen }: ProjectListContentProps) {
  return (
    <>
      {/* Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6">
        {loading && dramas.length === 0 ? (
          /* Loading skeleton */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="overflow-hidden py-0 gap-0">
                <div className="h-4 shimmer" />
                <CardContent className="p-4 pt-3 space-y-3">
                  <div className="h-5 w-3/4 shimmer rounded" />
                  <div className="flex gap-2">
                    <div className="h-5 w-12 shimmer rounded-full" />
                    <div className="h-5 w-12 shimmer rounded-full" />
                  </div>
                  <div className="h-4 w-1/2 shimmer rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : dramas.length === 0 ? (
          /* Empty state */
          <div className="flex items-center justify-center py-24">
            <Card
              className="w-full max-w-sm border-dashed border-2 border-border/50 hover:border-primary/40 transition-colors cursor-pointer py-0 gap-0"
              onClick={() => { resetWizard(); setCreateOpen(true) }}
            >
              <CardContent className="p-8 flex flex-col items-center gap-4 text-muted-foreground">
                <div className="size-14 rounded-full bg-muted flex items-center justify-center">
                  <Plus className="size-7 text-primary" />
                </div>
                <p className="text-sm font-medium">{tp('firstProject')}</p>
                <p className="text-xs opacity-70">{tp('clickToStart')}</p>
              </CardContent>
            </Card>
          </div>
        ) : (
          <>
          <div className="flex items-center gap-2 flex-wrap mb-5">
            <div className="relative flex-1 min-w-48 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
              <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={tp('searchPlaceholder')} className="h-8 pl-8 pr-7 text-xs bg-background" />
              {searchQuery && <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="size-3.5" /></button>}
            </div>
            <Select value={genreFilter} onValueChange={setGenreFilter}><SelectTrigger className="h-8 w-32 text-xs"><SelectValue placeholder={tp('allGenres')} /></SelectTrigger><SelectContent><SelectItem value="all" className="text-xs">{tp('allGenres')}</SelectItem>{genreOptions.map((g) => <SelectItem key={g} value={g} className="text-xs">{g}</SelectItem>)}</SelectContent></Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}><SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder={tp('sortBy')} /></SelectTrigger><SelectContent><SelectItem value="updatedAt">{tp('sortUpdatedAt')}</SelectItem><SelectItem value="createdAt">{tp('sortCreatedAt')}</SelectItem><SelectItem value="progress">{tp('sortProgress')}</SelectItem><SelectItem value="cost">{tp('sortCost')}</SelectItem></SelectContent></Select>
            {(searchQuery || genreFilter !== 'all') && <span className="text-[11px] text-muted-foreground">{visibleDramas.length} / {dramas.length}</span>}
          </div>
          {visibleDramas.length === 0 ? <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground"><Search className="size-8 opacity-30" /><p className="text-sm">{tp('noResults')}</p><Button variant="outline" size="sm" onClick={() => { setSearchQuery(''); setGenreFilter('all') }}>{tp('allGenres')}</Button></div> : <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {visibleDramas.map((drama) => (
              <ProjectCard
                key={drama.id}
                drama={drama}
                onClick={() => navigateToProject(drama.id)}
                onDelete={() => setDeleteTarget(drama)}
                tc={tc}
                tp={tp}
              />
            ))}

            {/* Add new card (subtle) */}
            <Card
              className="border-dashed border-2 border-border/30 hover:border-primary/40 transition-colors cursor-pointer py-0 gap-0"
              onClick={() => { resetWizard(); setCreateOpen(true) }}
            >
              <CardContent className="p-6 flex flex-col items-center justify-center gap-3 text-muted-foreground min-h-[200px]">
                <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center">
                  <Plus className="size-6 text-primary/60" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium">{tp('newProjectShort')}</p>
                  <p className="text-[11px] opacity-60 mt-0.5">{tc('create')}</p>
                </div>
              </CardContent>
            </Card>
          </div>}
          </>
        )}
      </main>

    </>
  )
}
