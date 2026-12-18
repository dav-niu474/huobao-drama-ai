export interface ParsedEpisode {
  title: string
  rawContent: string
}

export interface ParsedCharacter {
  name: string
  role: string
  gender: string
  description: string
}

export interface ParsedScene {
  location: string
  timeOfDay: string
  description: string
}

export interface ParsedProp {
  name: string
  description: string
}

export interface ParsedResult {
  title: string
  genre: string
  style: string
  totalEpisodes: number
  episodes: ParsedEpisode[]
  characters: ParsedCharacter[]
  scenes: ParsedScene[]
  props: ParsedProp[]
  summary: string
}
