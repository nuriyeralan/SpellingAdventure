import type { SceneContent, VocabularyWord } from './scene.js'
import {
  MAX_GRADE_LEVEL,
  MIN_GRADE_LEVEL,
} from './grade.js'

const vocabularyMinimumByGrade: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 4.5,
  6: 5.5,
  7: 6,
  8: 6.5,
  9: 7,
  10: 7.3,
  11: 7.6,
  12: 8,
}

function normalizeWord(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase()
}

function wordComplexity(word: VocabularyWord): number {
  return word.complexityScore ??
    Math.min(10, Math.max(1, word.word.length / 2))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
}

function appearsAsMidSentenceCapitalized(
  word: string,
  narration: string,
): boolean {
  const expression = new RegExp(
    `(?<!\\p{L})${escapeRegExp(word)}(?!\\p{L})`,
    'giu',
  )
  for (const match of narration.matchAll(expression)) {
    const observed = match[0]
    if (observed[0] !== observed[0].toLocaleUpperCase()) continue
    const prefix = narration.slice(0, match.index)
    if (!/(?:^|[.!?\n])[\s"'“”‘’([{]*$/u.test(prefix)) return true
  }
  return false
}

function isLikelyProperName(
  word: VocabularyWord,
  narration: string,
): boolean {
  if (
    word.definitions.some((definition) =>
      definition.partOfSpeech.toLocaleLowerCase().includes('proper'),
    )
  ) {
    return true
  }
  return appearsAsMidSentenceCapitalized(word.word, narration)
}

export function braveWordMinimumComplexity(grade: number): number {
  const normalizedGrade = Math.min(
    MAX_GRADE_LEVEL,
    Math.max(MIN_GRADE_LEVEL, Math.round(grade)),
  )
  return Math.max(
    1,
    vocabularyMinimumByGrade[normalizedGrade] - 1,
  )
}

export function selectBraveWords(
  scene: SceneContent,
  maximumWords = 12,
): VocabularyWord[] {
  return selectBraveWordsForGrade(
    scene.vocabulary,
    scene.narration,
    scene.readingLevel?.operatingGrade ?? 4,
    maximumWords,
  )
}

export function selectBraveWordsForGrade(
  vocabulary: VocabularyWord[],
  narration: string,
  grade: number,
  maximumWords = 12,
): VocabularyWord[] {
  const minimumComplexity = braveWordMinimumComplexity(grade)
  const candidates = new Map<string, {
    word: VocabularyWord
    complexity: number
    firstIndex: number
  }>()

  for (const word of vocabulary) {
    const complexity = wordComplexity(word)
    if (
      complexity < minimumComplexity ||
      isLikelyProperName(word, narration)
    ) {
      continue
    }
    const key = normalizeWord(word.canonicalForm ?? word.word)
    const firstIndex = narration
      .toLocaleLowerCase()
      .indexOf(word.word.toLocaleLowerCase())
    const existing = candidates.get(key)
    if (!existing || complexity > existing.complexity) {
      candidates.set(key, {
        word,
        complexity,
        firstIndex: firstIndex < 0 ? Number.MAX_SAFE_INTEGER : firstIndex,
      })
    }
  }

  return [...candidates.values()]
    .sort(
      (left, right) =>
        right.complexity - left.complexity ||
        right.word.word.length - left.word.word.length ||
        left.firstIndex - right.firstIndex,
    )
    .slice(0, maximumWords)
    .sort((left, right) => left.firstIndex - right.firstIndex)
    .map((candidate) => candidate.word)
}
