import { dramas } from './api/dramas'
import { episodes } from './api/episodes'
import { actors } from './api/actors'
import { assets } from './api/assets'
import { ai } from './api/ai'
import { settings } from './api/settings'
import { collaboration } from './api/collaboration'
import { novels } from './api/novels'
import { misc } from './api/misc'
import { ensureDbReady } from './api/client'
export * from "./api/types"
export const api = { init: ensureDbReady, ...dramas, ...episodes, ...actors, ...assets, ...ai, ...settings, ...collaboration, ...novels, ...misc }
