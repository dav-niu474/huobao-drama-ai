// ── Voice entry from API ──────────────────────────────────────
export interface VoiceEntry {
  id: string
  name: string
  provider: string
  language?: string
  description?: string
  gender?: string
}

// ── Gender filter for voice matching ──────────────────────────
export function genderMatch(voiceGender: string | undefined, charGender: string): boolean {
  if (!voiceGender || voiceGender === 'neutral') return true
  if (charGender === 'male' && voiceGender === 'male') return true
  if (charGender === 'female' && voiceGender === 'female') return true
  if (charGender === 'unknown') return true
  return false
}

// ── Helpers ───────────────────────────────────────────────────
export function languageLabel(lang?: string): string {
  if (!lang) return ''
  const lower = lang.toLowerCase()
  if (lower.startsWith('zh') || lower === 'chinese') return '中文'
  if (lower.startsWith('en') || lower === 'english') return 'EN'
  if (lower.startsWith('ja') || lower === 'japanese') return '日'
  if (lower.startsWith('ko') || lower === 'korean') return '韩'
  return lang.toUpperCase().slice(0, 2)
}

export function genderIcon(gender?: string) {
  if (gender === 'male') return <span className="text-blue-400 font-bold">♂</span>
  if (gender === 'female') return <span className="text-pink-400 font-bold">♀</span>
  return null
}

// ── Subtle fade + slide variants for framer-motion ────────────
export const listVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.03 },
  },
}

export const itemVariants = {
  hidden: { opacity: 0, y: 8, scale: 0.97 },
  visible: { opacity: 1, y: 0, scale: 1 },
}
