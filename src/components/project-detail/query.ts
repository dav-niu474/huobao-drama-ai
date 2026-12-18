import { api } from '@/lib/api'

export const projectDetailQueryKey = (dramaId: string) => ['project-detail', dramaId] as const

export const projectDetailQueryOptions = (dramaId: string) => ({
  queryKey: projectDetailQueryKey(dramaId),
  queryFn: () => api.dramas.get(dramaId),
  staleTime: 30_000,
})
