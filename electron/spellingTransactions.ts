export interface GuidedPracticeState {
  completed: number
  required: number
}

export interface ResolvableWordState {
  resolved: boolean
}

export async function finalizeGuidedPractice<T>(
  word: ResolvableWordState,
  guided: GuidedPracticeState,
  correct: boolean,
  finalize: () => Promise<T>,
): Promise<T> {
  if (correct) {
    guided.completed += 1
    if (guided.completed >= guided.required) word.resolved = true
  }

  try {
    return await finalize()
  } catch (error) {
    if (correct) {
      guided.completed -= 1
      word.resolved = false
    }
    throw error
  }
}
