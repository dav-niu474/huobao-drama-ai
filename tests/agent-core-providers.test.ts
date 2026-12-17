import { describe, expect, it } from 'vitest'
import {
  CapabilityRegistry,
  Router,
  SubmissionStateMachine,
  buildFallbackChain,
  canResubmit,
  routeProviders,
  type ProviderDefinition,
} from '../packages/agent-core/src/providers'

describe('agent-core provider capability router', () => {
  const providers: ProviderDefinition[] = [
    { id: 'paid-healthy', provider: 'paid', modalities: ['video'], price: 1, health: 0.95 },
    { id: 'expensive-healthiest', provider: 'premium', modalities: ['video'], price: 5, health: 1 },
    { id: 'free-less-healthy', provider: 'free', modalities: ['video'], price: 0, free: true, health: 0.7 },
    { id: 'free-healthy', provider: 'free', modalities: ['video'], price: 0, free: true, health: 0.95 },
    { id: 'cheap', provider: 'cheap', modalities: ['video'], price: 0.2, health: 0.95 },
    { id: 'unknown-price', provider: 'unknown', modalities: ['video'], price: null, health: 0.95 },
  ]

  it('filters capabilities and ranks free, health, then price', () => {
    expect(routeProviders(providers, { modality: 'video' }).map((provider) => provider.id)).toEqual([
      'free-healthy',
      'free-less-healthy',
      'expensive-healthiest',
      'cheap',
      'paid-healthy',
      'unknown-price',
    ])

    expect(buildFallbackChain(providers, { modality: 'video' }, ['free']).map((provider) => provider.id))
      .toEqual(['expensive-healthiest', 'cheap', 'paid-healthy', 'unknown-price'])

    const registry = new CapabilityRegistry([
      { id: 'audio-video', modalities: ['video'], firstFrame: true, lastFrame: true, nativeAudio: true, maxDurationSeconds: 15 },
      { id: 'short-video', modalities: ['video'], firstFrame: true, lastFrame: true, nativeAudio: true, maxDurationSeconds: 5 },
    ])
    expect(Router.route(registry, { modality: 'video', firstFrame: true, lastFrame: true, nativeAudio: true, maxDurationSeconds: 10 })
      .map((provider) => provider.id)).toEqual(['audio-video'])
  })

  it('does not allow resubmission after an unknown outcome', () => {
    const machine = new SubmissionStateMachine()
    expect(machine.canSubmit()).toBe(true)
    expect(machine.queue()).toBe('queued')
    expect(machine.markUnknown()).toBe('unknown')
    expect(machine.state).toBe('unknown')
    expect(machine.canSubmit()).toBe(false)
    expect(machine.markSubmitted()).toBe('unknown')
    expect(canResubmit('unknown')).toBe(false)
    expect(canResubmit('queued')).toBe(false)
    expect(canResubmit('submitted')).toBe(false)
  })
})
