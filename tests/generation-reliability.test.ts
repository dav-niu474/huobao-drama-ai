import { describe, expect, it, vi } from 'vitest'
import { canSubmitGeneration, resolveSubmitState, shouldAdoptGeneratedValue, withGenerationSubmitRetry } from '@/lib/ai-config'

describe('generation submission reliability', () => {
  it('retries an explicit full-queue rejection and succeeds', async () => {
    vi.useFakeTimers()
    const submit = vi.fn().mockRejectedValueOnce(new Error('video_queue_full')).mockResolvedValue('task-1')
    const result = withGenerationSubmitRetry(submit)
    await vi.advanceTimersByTimeAsync(30_000)
    await expect(result).resolves.toBe('task-1')
    expect(submit).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('does not resubmit an accepted task', () => {
    expect(canSubmitGeneration('submitted')).toBe(false)
  })

  it('marks an ambiguous submission unknown and disallows automatic retry', () => {
    const state = resolveSubmitState(new Error('fetch failed'))
    expect(state).toBe('unknown')
    expect(canSubmitGeneration(state)).toBe(false)
  })

  it('does not adopt a result after the storyboard changed', () => {
    expect(shouldAdoptGeneratedValue({ expectedUpdatedAt: new Date(1000), currentUpdatedAt: new Date(2000) })).toBe(false)
  })
})
