import { describe, expect, it } from 'vitest'
import { capabilityForModelId, enabledModelsForCapability, humanizeDiscoverError, mergeDiscoveredModels, parseStoredModels } from '../src/lib/provider-models'

describe('provider model selection', () => {
  it('only includes enabled matching models and supports legacy single-model records', () => {
    const models = JSON.stringify([{id:'on',name:'On',capabilities:['llm'],enabled:true},{id:'off',capabilities:['llm'],enabled:false},{id:'pic',capabilities:['image'],enabled:true}])
    const records = [{provider:'p',category:'llm',models},{provider:'legacy',category:'image',model:'old-image',isActive:true}]
    expect(enabledModelsForCapability(records, 'llm').map(m=>m.id)).toEqual(['on'])
    expect(enabledModelsForCapability(records, 'image').map(m=>m.id)).toEqual(['pic','old-image'])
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
