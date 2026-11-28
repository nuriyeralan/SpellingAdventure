export const QUIZ_PROMPT_INTERVAL = 4
export const SPELLING_GIVE_UP_ATTEMPTS = 3
export const READING_SKIP_WRONG_ATTEMPTS = 2
export const GUIDED_SPELLING_REQUIRED = 3

export function nextPromptOrdinal(sceneCount: number): number {
  return sceneCount + 1
}

export function requiresQuizBeforePrompt(sceneCount: number): boolean {
  return nextPromptOrdinal(sceneCount) % QUIZ_PROMPT_INTERVAL === 0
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
