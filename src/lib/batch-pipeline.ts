// ============================================================
// Batch Pipeline Engine — PR-G
// Manages batch execution of the 12-step pipeline across
// multiple episodes within a drama.
// ============================================================

export type { BatchState, EpisodeBatchState, BatchStatusResponse } from './batch-pipeline/definitions'
export { batchPipelineManager } from './batch-pipeline/manager'
