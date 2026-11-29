import {
  MAX_GRADE_LEVEL,
  MIN_GRADE_LEVEL,
} from '../src/shared/grade.js'

export function readingComprehensionTargetGrade(
  observedGrades: number[],
  minimumGrade: number,
  depthOffset: number,
): number {
  const observed =
    observedGrades.length === 0
      ? minimumGrade
      : observedGrades.reduce((sum, grade) => sum + grade, 0) /
        observedGrades.length
  return Math.min(
    MAX_GRADE_LEVEL,
    Math.max(
      MIN_GRADE_LEVEL,
      minimumGrade,
      Math.round((observed + depthOffset) * 4) / 4,
    ),
  )
}

export function readingComprehensionFocus(grade: number): string {
  if (grade < 3) {
    return 'Ask about explicit facts, characters, setting, or directly stated actions.'
  }
  if (grade < 5) {
    return 'Ask about sequence, cause and effect, or a clearly stated character goal.'
  }
  if (grade < 7) {
    return 'Ask for an inference about motivation, consequence, or evidence-supported meaning.'
  }
  if (grade < 9) {
    return 'Ask about empathy, subtext, dialogue, metaphor, or how details support an inference.'
  }
  if (grade < 11) {
    return 'Ask about theme, perspective, irony, symbolism, or competing interpretations grounded in the text.'
  }
  return 'Ask for synthesis across details, ethical or philosophical ambiguity, rhetorical effect, or layered meaning grounded in the text.'
}
