export const QUIZ_PROMPT_INTERVAL = 4
export const SPELLING_GIVE_UP_ATTEMPTS = 3
export const READING_SKIP_WRONG_ATTEMPTS = 2
export const GUIDED_SPELLING_REQUIRED = 3

export function nextPromptOrdinal(sceneCount: number): number {
  return sceneCount + 1
}

export function requiresQuizBeforePrompt(
  sceneCount: number,
  interval = QUIZ_PROMPT_INTERVAL,
): boolean {
  if (!Number.isInteger(interval) || interval < 1 || interval > 7) {
    throw new RangeError('Quiz interval must be an integer from 1 through 7.')
  }
  if (sceneCount === 0) return false
  return nextPromptOrdinal(sceneCount) % interval === 0
}

export function canGiveUpSpelling(attempts: number): boolean {
  return attempts >= SPELLING_GIVE_UP_ATTEMPTS
}

export function canSkipReading(wrongAttempts: number): boolean {
  return wrongAttempts >= READING_SKIP_WRONG_ATTEMPTS
}

export function normalizeQuizSpelling(value: string): string {
  return value.trim().normalize('NFKC').toLocaleLowerCase()
}

export function chooseQuizCategory(
  randomUnit: number,
  probabilities: Record<string, number>,
): string {
  if (
    !Number.isFinite(randomUnit) ||
    randomUnit < 0 ||
    randomUnit >= 1
  ) {
    throw new RangeError('Random value must be at least 0 and less than 1.')
  }
  const entries = Object.entries(probabilities)
  const total = entries.reduce(
    (sum, [, probability]) => sum + probability,
    0,
  )
  if (
    entries.length === 0 ||
    entries.some(
      ([, probability]) =>
        !Number.isFinite(probability) || probability < 0,
    ) ||
    Math.abs(total - 1) > 0.000001
  ) {
    throw new RangeError(
      'Quiz category probabilities must be non-negative and total 1.',
    )
  }
  let cumulative = 0
  for (const [category, probability] of entries) {
    cumulative += probability
    if (randomUnit < cumulative) return category
  }
  return entries.at(-1)![0]
}
