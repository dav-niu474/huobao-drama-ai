import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { DashboardData } from './types'

export function useProjectDashboardData(dramaId: string) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function fetchDashboard() {
      setLoading(true)
      setError(null)
      try {
        const result = await api.dramas.getDashboard(dramaId)
        if (!cancelled) setData(result as DashboardData)
      } catch (err) {
        if (!cancelled) setError(String(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchDashboard()
    return () => { cancelled = true }
  }, [dramaId])

  return { data, loading, error }
}
