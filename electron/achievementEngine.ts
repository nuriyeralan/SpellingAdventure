import { achievementCatalog } from '../src/shared/achievements.js'

export interface AchievementContext {
  prompt: string
  priorTranscript: string
  cleanStreakBefore: number
  sceneCountAfter: number
  previousMessageAt?: string
  priorComplexityScores: number[]
  assistedWords: string[]
  masteredWords: string[]
  workshopCount: number
}

const sensoryWords = new Set([
  'bright', 'dark', 'glowing', 'shimmering', 'loud', 'quiet', 'whisper',
  'roar', 'soft', 'rough', 'smooth', 'cold', 'warm', 'hot', 'sweet',
  'sour', 'bitter', 'fragrant', 'smell', 'taste', 'hear', 'felt',
  'sparkling', 'golden', 'crimson', 'shadow', 'echo',
])
const emotionWords = new Set([
  'afraid', 'angry', 'anxious', 'brave', 'calm', 'confused', 'curious',
  'determined', 'excited', 'frustrated', 'happy', 'hopeful', 'jealous',
  'lonely', 'nervous', 'proud', 'sad', 'surprised', 'worried', 'wanted',
  'hoped', 'feared', 'decided',
])
const actionWords = new Set([
  'asked', 'built', 'climbed', 'created', 'decided', 'discovered', 'escaped',
  'explored', 'fought', 'followed', 'found', 'helped', 'hid', 'investigated',
  'jumped', 'opened', 'planned', 'rescued', 'returned', 'ran', 'searched',
  'traveled', 'turned', 'walked', 'warned',
])
const settingWords = new Set([
  'castle', 'cave', 'city', 'desert', 'forest', 'garden', 'house', 'island',
  'kingdom', 'laboratory', 'library', 'mountain', 'ocean', 'planet', 'river',
  'school', 'ship', 'space', 'station', 'tower', 'village', 'world',
])
const stopWords = new Set([
  'about', 'after', 'again', 'also', 'because', 'before', 'could', 'from',
  'have', 'into', 'just', 'more', 'should', 'some', 'that', 'their', 'them',
  'then', 'there', 'these', 'they', 'this', 'through', 'what', 'when',
  'where', 'which', 'while', 'with', 'would',
])

function words(text: string): string[] {
  return (
    text.toLocaleLowerCase().match(/\p{L}+(?:['’-]\p{L}+)*/gu) ?? []
  )
}

export function calculatePromptComplexity(prompt: string): number {
  const tokens = words(prompt)
  if (tokens.length === 0) return 0
  const uniqueRatio = new Set(tokens).size / tokens.length
  const longWordRatio =
    tokens.filter((word) => word.length >= 8).length / tokens.length
  const sentenceCount = Math.max(
    1,
    prompt.split(/[.!?]+/u).filter((part) => part.trim()).length,
  )
  const averageWordLength =
    tokens.reduce((total, word) => total + word.length, 0) / tokens.length
  return (
    Math.round(
      (averageWordLength +
        uniqueRatio * 2 +
        longWordRatio * 4 +
        Math.min(3, sentenceCount) * 0.4) *
        100,
    ) / 100
  )
}

export function evaluateAchievements(
  context: AchievementContext,
): string[] {
  const tokens = words(context.prompt)
  const tokenSet = new Set(tokens)
  const priorTokens = new Set(
    words(context.priorTranscript).filter(
      (word) => word.length >= 5 && !stopWords.has(word),
    ),
  )
  const achievements = new Set(['clean-draft'])
  const containsAny = (set: Set<string>) =>
    tokens.filter((word) => set.has(word)).length

  if (tokens.length >= 10) achievements.add('detailed-direction')
  if (tokens.length >= 20) achievements.add('scene-architect')
  if (/["“”]/u.test(context.prompt)) achievements.add('dialogue-director')
  if (context.prompt.includes('?')) achievements.add('curious-author')
  if (context.prompt.includes('!')) achievements.add('dramatic-flair')
  if (containsAny(sensoryWords) >= 2) achievements.add('sensory-storyteller')
  if (/\b(because|therefore|so that|as a result|since)\b/iu.test(context.prompt)) {
    achievements.add('cause-effect-champion')
  }
  if (/\b(but|however|suddenly|instead|unexpectedly|although|yet)\b/iu.test(context.prompt)) {
    achievements.add('plot-twist')
  }
  if (tokens.some((word) => word.length >= 9)) {
    achievements.add('vocabulary-adventurer')
  }
  if (
    context.prompt.split(/[.!?]+/u).filter((part) => part.trim()).length >= 2
  ) {
    achievements.add('sentence-crafter')
  }
  if (containsAny(emotionWords) >= 1) achievements.add('character-builder')
  if (containsAny(actionWords) >= 2) achievements.add('plot-mover')
  if (containsAny(settingWords) >= 2) achievements.add('world-builder')
  const continuityMatches = [...tokenSet].filter((word) =>
    priorTokens.has(word),
  )
  if (continuityMatches.length >= 2) achievements.add('continuity-keeper')
  const lexicalDiversity =
    tokens.length === 0 ? 0 : new Set(tokens).size / tokens.length
  if (tokens.length >= 12 && lexicalDiversity >= 0.75) {
    achievements.add('creative-risk-taker')
  }
  if (/\b(first|next|then|after|before|finally|meanwhile)\b/iu.test(context.prompt)) {
    achievements.add('precise-planner')
  }
  if (
    context.assistedWords.some((word) =>
      tokenSet.has(word.toLocaleLowerCase()),
    )
  ) {
    achievements.add('independent-reader')
  }
  if (
    context.masteredWords.some((word) =>
      tokenSet.has(word.toLocaleLowerCase()),
    )
  ) {
    achievements.add('vocabulary-master')
  }

  const cleanStreak = context.cleanStreakBefore + 1
  for (const threshold of [3, 5, 10]) {
    if (cleanStreak >= threshold) achievements.add(`story-streak-${threshold}`)
  }
  for (const threshold of [5, 10, 25, 50]) {
    if (context.sceneCountAfter >= threshold) {
      achievements.add(`chapter-builder-${threshold}`)
    }
  }
  if (context.previousMessageAt) {
    const gapDays =
      (Date.now() -
        new Date(
          `${context.previousMessageAt.replace(' ', 'T')}Z`,
        ).getTime()) /
      86_400_000
    if (gapDays >= 7) achievements.add('returning-author')
  }
  const complexityScores = [
    ...context.priorComplexityScores,
    calculatePromptComplexity(context.prompt),
  ]
  if (complexityScores.length >= 6) {
    const recent =
      complexityScores.slice(-3).reduce((sum, value) => sum + value, 0) / 3
    const prior =
      complexityScores.slice(-6, -3).reduce((sum, value) => sum + value, 0) /
      3
    if (recent >= prior + 0.75) achievements.add('growing-wordsmith')
  }
  for (const threshold of [5, 15, 30]) {
    if (context.workshopCount >= threshold) {
      achievements.add(`word-explorer-${threshold}`)
    }
  }

  const catalogCodes = new Set(
    achievementCatalog.map((achievement) => achievement.code),
  )
  return [...achievements].filter((code) => catalogCodes.has(code))
}
