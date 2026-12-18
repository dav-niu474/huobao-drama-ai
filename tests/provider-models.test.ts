import { describe, expect, it } from 'vitest'
import { capabilityForModelId, enabledModelsForCapability, humanizeDiscoverError, mergeDiscoveredModels, parseStoredModels, resolveModelSelectionDefaults, resolveWorkspaceModels, MODEL_CATEGORY_LABELS } from '../src/lib/provider-models'

describe('provider model selection', () => {
  it('uses the Chinese labels for each model capability', () => {
    expect(MODEL_CATEGORY_LABELS).toEqual({ llm: '语言模型', image: '图片模型', video: '视频模型', tts: '配音模型' })
  })
  it('resolves project defaults only from enabled models with matching capabilities', () => {
    const records = [{
      provider: 'demo', name: 'Demo', category: 'llm', isActive: true, apiKey: 'key',
      models: JSON.stringify([
        { id: 'chat-on', name: 'Chat On', capabilities: ['llm'], enabled: true },
        { id: 'chat-off', name: 'Chat Off', capabilities: ['llm'], enabled: false },
        { id: 'image-on', name: 'Image On', capabilities: ['image'], enabled: true },
      ]),
    }]
    expect(resolveModelSelectionDefaults(records, { llm: 'chat-on', image: 'image-on', video: 'chat-on', tts: 'missing' })).toEqual({ llm: 'chat-on', image: 'image-on' })
  })

  it('leaves all defaults empty when global Models has no configured selections', () => {
    expect(resolveModelSelectionDefaults([], {})).toEqual({})
  })

  it('applies episode model overrides without changing global defaults', () => {
    const globalDefaults = { llm: 'global-text', image: 'global-image', video: 'global-video', tts: 'global-voice' }
    const projectModels = resolveWorkspaceModels(globalDefaults, { llm: 'project-text' })
    expect(projectModels).toEqual({ ...globalDefaults, llm: 'project-text' })
    expect(globalDefaults).toEqual({ llm: 'global-text', image: 'global-image', video: 'global-video', tts: 'global-voice' })
  })

  it('only includes enabled matching models and supports legacy single-model records', () => {
    const models = JSON.stringify([{id:'on',name:'On',capabilities:['llm'],enabled:true},{id:'off',capabilities:['llm'],enabled:false},{id:'pic',capabilities:['image'],enabled:true}])
    const records = [{provider:'p',category:'llm',models},{provider:'legacy',category:'image',model:'old-image',isActive:true}]
    expect(enabledModelsForCapability(records, 'llm').map(m=>m.id)).toEqual(['on'])
    expect(enabledModelsForCapability(records, 'image').map(m=>m.id)).toEqual(['pic','old-image'])
  })
  it('uses enabled capability matches for every project model category', () => {
    const records = [{
      provider: 'custom',
      name: 'Custom Provider',
      category: 'llm',
      models: JSON.stringify([
        { id: 'text-enabled', capabilities: ['llm'], enabled: true },
        { id: 'image-enabled', capabilities: ['image'], enabled: true },
        { id: 'video-enabled', capabilities: ['video'], enabled: true },
        { id: 'tts-enabled', capabilities: ['tts'], enabled: true },
        { id: 'disabled-video', capabilities: ['video'], enabled: false },
      ]),
    }]
    expect(enabledModelsForCapability(records, 'llm').map(model => model.id)).toEqual(['text-enabled'])
    expect(enabledModelsForCapability(records, 'image').map(model => model.id)).toEqual(['image-enabled'])
    expect(enabledModelsForCapability(records, 'video').map(model => model.id)).toEqual(['video-enabled'])
    expect(enabledModelsForCapability(records, 'tts').map(model => model.id)).toEqual(['tts-enabled'])
  })
  it('preserves enabled models and capability overrides on refresh', () => {
    const existing = [{id:'keep',name:'Keep',capabilities:['video'] as const,enabled:true},{id:'drop',name:'Drop',capabilities:['llm'] as const,enabled:false}]
    const merged=mergeDiscoveredModels(existing as never,[{id:'keep',name:'Keep latest',capability:'llm'},{id:'new'}])
    expect(merged).toEqual([{id:'keep',name:'Keep latest',capabilities:['video'],enabled:true},{id:'new',name:'new',capabilities:['llm'],enabled:false}])
  })
  it('parses stored model data and humanizes provider errors', () => {
    expect(parseStoredModels('bad')).toEqual([])
    expect(humanizeDiscoverError(new Error('HTTP 401: secret details'))).toContain('API Key 无效')
    expect(humanizeDiscoverError(new Error('fetch timeout'))).toContain('连接超时')
    expect(humanizeDiscoverError(new Error('404'))).toContain('Base URL')
    expect(humanizeDiscoverError(new Error('供应商额度不足 (HTTP 403)：token quota is not enough'))).toContain('token quota is not enough')
    expect(humanizeDiscoverError(new Error('HTTP 403: forbidden by policy'))).toContain('forbidden by policy')
  })
  it('does not leak unconfigured preset defaults into Models', () => {
    const records = [
      {provider:'openai',category:'llm',model:'gpt-4o',isActive:false,apiKey:''},
      {provider:'grooroute',category:'llm',model:'gpt-6-sol',isActive:false},
      {provider:'mine',category:'llm',model:'my-llm',apiKey:'****1234'},
    ]
    expect(enabledModelsForCapability(records, 'llm').map(m=>m.id)).toEqual(['my-llm'])
  })
  it('recognizes capabilities from model names', () => {
    expect(capabilityForModelId('gpt-image-2.6-flare')).toBe('image')
    expect(capabilityForModelId('gpt-6.1-sol')).toBe('llm')
    expect(capabilityForModelId('claude-opus-4-8')).toBe('llm')
    expect(capabilityForModelId('seedance-1.0')).toBe('video')
    expect(capabilityForModelId('cosyvoice-v2')).toBe('tts')
  })
  it('tolerates double-stringified stored models', () => {
    const inner = JSON.stringify([{id:'a',capabilities:['llm'],enabled:true}])
    expect(parseStoredModels(JSON.stringify(inner))).toEqual([{id:'a',name:'a',capabilities:['llm'],enabled:true}])
  })
})
