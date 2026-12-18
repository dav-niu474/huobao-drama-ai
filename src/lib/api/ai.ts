import { storyboards } from './ai/storyboards'
import { aiEndpoints } from './ai/endpoints'
import { agent } from './ai/agent'
import { agents } from './ai/agents'
import { grid } from './ai/grid'
import { batchGenerateImages } from './ai/batch'

export const ai = {
  storyboards,
  ai: {
    ...aiEndpoints,
    ...agent,
  },
  agents,
  grid,
  batchGenerateImages,
}
