'use client'

import { useSeriesPanel } from './series-panel/use-series-panel'
import { SeriesListView } from './series-panel/series-list-view'
import { SeriesDetailView } from './series-panel/series-detail-view'

export function SeriesPanel() {
  const state = useSeriesPanel()
  return state.selectedSeries ? <SeriesDetailView state={state} /> : <SeriesListView state={state} />
}
