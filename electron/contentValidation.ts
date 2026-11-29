import { z } from 'zod'
import type { SceneContent } from '../src/shared/scene.js'
import {
  MAX_GRADE_LEVEL,
  MIN_GRADE_LEVEL,
} from '../src/shared/grade.js'

export interface GradeStandard {
  grade: number
  wordCount: [number, number]
  paragraphCount: [number, number]
  readability: [number, number]
  averageSentenceLength: [number, number]
  vocabularyComplexity: [number, number]
  rubricMinimum: number
  figurativeMinimum: number
  description: string
}

export const gradeStandards: Record<number, GradeStandard> = {
  1: {
    grade: 1,
    wordCount: [55, 85],
    paragraphCount: [1, 1],
    readability: [0, 2.2],
    averageSentenceLength: [4, 10],
    vocabularyComplexity: [1, 3.5],
    rubricMinimum: 1,
    figurativeMinimum: 1,
    description:
      'Concrete events, explicit cause and effect, familiar vocabulary, short sentences, and simple sensory comparisons.',
  },
  2: {
    grade: 2,
    wordCount: [65, 100],
    paragraphCount: [1, 2],
    readability: [1, 3],
    averageSentenceLength: [6, 12],
    vocabularyComplexity: [2, 4.5],
    rubricMinimum: 1,
    figurativeMinimum: 1,
    description:
      'Clear sequence, basic character motivation, compound sentences, context-supported vocabulary, and simple comparison.',
  },
  3: {
    grade: 3,
    wordCount: [80, 120],
    paragraphCount: [1, 2],
    readability: [2, 4],
    averageSentenceLength: [8, 14],
    vocabularyComplexity: [3, 5.5],
    rubricMinimum: 2,
    figurativeMinimum: 2,
    description:
      'Multiple connected events, character motivation, varied sentences, context clues, light inference, simile, and descriptive imagery.',
  },
  4: {
    grade: 4,
    wordCount: [95, 140],
    paragraphCount: [1, 3],
    readability: [3, 5],
    averageSentenceLength: [9, 16],
    vocabularyComplexity: [4, 6.5],
    rubricMinimum: 3,
    figurativeMinimum: 3,
    description:
      'Interacting plot details, consequences, domain vocabulary, subordinate clauses, inference, imagery, simile, and early metaphor.',
  },
  5: {
    grade: 5,
    wordCount: [110, 160],
    paragraphCount: [2, 3],
    readability: [4, 6],
    averageSentenceLength: [10, 18],
    vocabularyComplexity: [4.5, 7],
    rubricMinimum: 4,
    figurativeMinimum: 4,
    description:
      'Layered motivations, meaningful consequences, precise vocabulary, complex sentences, implicit meaning, metaphor, and theme.',
  },
  6: {
    grade: 6,
    wordCount: [125, 180],
    paragraphCount: [3, 4],
    readability: [5, 7],
    averageSentenceLength: [11, 20],
    vocabularyComplexity: [5.5, 7.8],
    rubricMinimum: 5,
    figurativeMinimum: 5,
    description:
      'Competing motivations, developing themes, nuanced vocabulary, varied complex syntax, sustained metaphor, and evidence-based inference.',
  },
  7: {
    grade: 7,
    wordCount: [140, 200],
    paragraphCount: [4, 5],
    readability: [5.8, 8.2],
    averageSentenceLength: [12, 22],
    vocabularyComplexity: [6, 8.5],
    rubricMinimum: 6,
    figurativeMinimum: 6,
    description:
      'Moral or strategic complexity, subtext, sophisticated transitions, domain-specific vocabulary, layered syntax, symbolism, and ambiguity.',
  },
  8: {
    grade: 8,
    wordCount: [150, 220],
    paragraphCount: [5, 6],
    readability: [6.5, 9.5],
    averageSentenceLength: [13, 24],
    vocabularyComplexity: [6.5, 9],
    rubricMinimum: 7,
    figurativeMinimum: 7,
    description:
      'Nuanced conflict, abstract ideas, thematic development, precise advanced vocabulary, varied multi-clause syntax, metaphor, symbolism, and substantial inference.',
  },
  9: {
    grade: 9,
    wordCount: [170, 240],
    paragraphCount: [5, 7],
    readability: [7.5, 10.5],
    averageSentenceLength: [14, 25],
    vocabularyComplexity: [7, 9.3],
    rubricMinimum: 8,
    figurativeMinimum: 8,
    description:
      'Sustained thematic analysis, layered character choices, purposeful structural variation, precise academic vocabulary, developed symbolism, and evidence-based interpretation.',
  },
  10: {
    grade: 10,
    wordCount: [185, 260],
    paragraphCount: [6, 8],
    readability: [8.5, 11.5],
    averageSentenceLength: [15, 27],
    vocabularyComplexity: [7.3, 9.5],
    rubricMinimum: 9,
    figurativeMinimum: 9,
    description:
      'Complex motivations, competing interpretations, controlled rhetorical structure, nuanced domain vocabulary, sustained imagery, irony, and analysis of implicit relationships.',
  },
  11: {
    grade: 11,
    wordCount: [200, 280],
    paragraphCount: [6, 9],
    readability: [9.5, 12.5],
    averageSentenceLength: [16, 29],
    vocabularyComplexity: [7.6, 9.7],
    rubricMinimum: 10,
    figurativeMinimum: 10,
    description:
      'Sophisticated thematic tension, unreliable or competing perspectives, disciplined syntax, precise abstract vocabulary, layered figurative patterns, and close inference from subtext.',
  },
  12: {
    grade: 12,
    wordCount: [215, 300],
    paragraphCount: [7, 10],
    readability: [10.5, 13.5],
    averageSentenceLength: [17, 31],
    vocabularyComplexity: [8, 10],
    rubricMinimum: 11,
    figurativeMinimum: 11,
    description:
      'Mature conceptual synthesis, ethical and philosophical ambiguity, deliberate rhetorical control, advanced precise vocabulary, integrated symbolism, and sustained interpretation across layers of meaning.',
  },
}

export const contentAssessmentResponseSchema = z.object({
  estimatedGrade: z.number(),
  conceptualDepth: z.number(),
  vocabularyDemand: z.number(),
  sentenceStructure: z.number(),
  figurativeLanguage: z.number(),
  inferenceDemand: z.number(),
  storyFidelity: z.number(),
  ageAppropriate: z.boolean(),
  strengths: z.array(z.string()),
  concerns: z.array(z.string()),
  revisionDirections: z.array(z.string()),
  missingRequiredDetails: z.array(z.string()),
})

export const contentAssessmentSchema = z.object({
  estimatedGrade: z
    .number()
    .min(MIN_GRADE_LEVEL)
    .max(MAX_GRADE_LEVEL),
  conceptualDepth: z.number().min(MIN_GRADE_LEVEL).max(MAX_GRADE_LEVEL),
  vocabularyDemand: z.number().min(MIN_GRADE_LEVEL).max(MAX_GRADE_LEVEL),
  sentenceStructure: z.number().min(MIN_GRADE_LEVEL).max(MAX_GRADE_LEVEL),
  figurativeLanguage: z.number().min(MIN_GRADE_LEVEL).max(MAX_GRADE_LEVEL),
  inferenceDemand: z.number().min(MIN_GRADE_LEVEL).max(MAX_GRADE_LEVEL),
  storyFidelity: z.number().min(1).max(8),
  ageAppropriate: z.boolean(),
  strengths: z.array(z.string()).max(8),
  concerns: z.array(z.string()).max(8),
  revisionDirections: z.array(z.string()).max(8),
  missingRequiredDetails: z.array(z.string()).max(12),
})

export type ContentAssessment = z.infer<typeof contentAssessmentSchema>

export interface PassageMetrics {
  wordCount: number
  paragraphCount: number
  sentenceCount: number
  syllableCount: number
  averageSentenceLength: number
  averageSyllablesPerWord: number
  fleschKincaidGrade: number
  averageVocabularyComplexity: number
}

export interface ContentValidation {
  passed: boolean
  targetGrade: number
  minimumGrade: number
  metrics: PassageMetrics
  assessment: ContentAssessment
  reasons: string[]
}

function countSyllables(word: string): number {
  const normalized = word
    .toLocaleLowerCase()
    .replace(/[^a-z]/g, '')
  if (!normalized) return 0
  if (normalized.length <= 3) return 1

  const withoutSilentEndings = normalized
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
    .replace(/^y/, '')
  return Math.max(1, withoutSilentEndings.match(/[aeiouy]{1,2}/g)?.length ?? 1)
}

export function calculatePassageMetrics(scene: SceneContent): PassageMetrics {
  const words =
    scene.narration.match(/\p{L}+(?:['’-]\p{L}+)*/gu) ?? []
  const paragraphCount = Math.max(
    1,
    scene.narration
      .split(/\n\s*\n/u)
      .filter((paragraph) => paragraph.trim()).length,
  )
  const sentenceCount = Math.max(
    1,
    scene.narration
      .split(/[.!?]+(?:["'”’)]*)\s*/u)
      .filter((sentence) => sentence.trim()).length,
  )
  const syllableCount = words.reduce(
    (total, word) => total + countSyllables(word),
    0,
  )
  const wordCount = Math.max(1, words.length)
  const averageSentenceLength = wordCount / sentenceCount
  const averageSyllablesPerWord = syllableCount / wordCount
  const fleschKincaidGrade = Math.max(
    0,
    0.39 * averageSentenceLength +
      11.8 * averageSyllablesPerWord -
      15.59,
  )
  const averageVocabularyComplexity =
    scene.vocabulary.length === 0
      ? 1
      : scene.vocabulary.reduce(
          (total, word) =>
            total +
            (word.complexityScore ??
              Math.min(10, Math.max(1, word.word.length / 2))),
          0,
        ) / scene.vocabulary.length

  return {
    wordCount,
    paragraphCount,
    sentenceCount,
    syllableCount,
    averageSentenceLength,
    averageSyllablesPerWord,
    fleschKincaidGrade,
    averageVocabularyComplexity,
  }
}

export function getStandardSummary(grade: number): string {
  const standard = gradeStandards[grade]
  return `Grade ${grade}: ${standard.description}
- Passage length: ${standard.wordCount[0]}-${standard.wordCount[1]} words
- Paragraphs: ${standard.paragraphCount[0]}-${standard.paragraphCount[1]}
- Flesch-Kincaid target: ${standard.readability[0]}-${standard.readability[1]}
- Average sentence length: ${standard.averageSentenceLength[0]}-${standard.averageSentenceLength[1]} words
- Average vocabulary complexity: ${standard.vocabularyComplexity[0]}-${standard.vocabularyComplexity[1]} out of 10`
}

export function validateContent(
  scene: SceneContent,
  targetGrade: number,
  assessment: ContentAssessment,
  minimumGrade = MIN_GRADE_LEVEL,
): ContentValidation {
  const standard = gradeStandards[targetGrade]
  const metrics = calculatePassageMetrics(scene)
  const reasons: string[] = []
  const operatingGrade =
    (metrics.fleschKincaidGrade + assessment.estimatedGrade) / 2

  if (
    metrics.wordCount < standard.wordCount[0] ||
    metrics.wordCount > standard.wordCount[1]
  ) {
    reasons.push(
      `Passage length ${metrics.wordCount} is outside ${standard.wordCount[0]}-${standard.wordCount[1]} words.`,
    )
  }
  if (operatingGrade < minimumGrade) {
    reasons.push(
      `Combined operating grade ${operatingGrade.toFixed(1)} is below the configured minimum ${minimumGrade.toFixed(2)}.`,
    )
  }
  if (
    metrics.paragraphCount < standard.paragraphCount[0] ||
    metrics.paragraphCount > standard.paragraphCount[1]
  ) {
    reasons.push(
      `Paragraph count ${metrics.paragraphCount} is outside ${standard.paragraphCount[0]}-${standard.paragraphCount[1]}.`,
    )
  }
  if (
    metrics.fleschKincaidGrade < standard.readability[0] ||
    metrics.fleschKincaidGrade > standard.readability[1]
  ) {
    reasons.push(
      `Measured readability ${metrics.fleschKincaidGrade.toFixed(1)} is outside ${standard.readability[0]}-${standard.readability[1]}.`,
    )
  }
  if (
    metrics.averageSentenceLength < standard.averageSentenceLength[0] ||
    metrics.averageSentenceLength > standard.averageSentenceLength[1]
  ) {
    reasons.push(
      `Average sentence length ${metrics.averageSentenceLength.toFixed(1)} is outside ${standard.averageSentenceLength[0]}-${standard.averageSentenceLength[1]}.`,
    )
  }
  if (
    metrics.averageVocabularyComplexity <
      standard.vocabularyComplexity[0] ||
    metrics.averageVocabularyComplexity > standard.vocabularyComplexity[1]
  ) {
    reasons.push(
      `Vocabulary complexity ${metrics.averageVocabularyComplexity.toFixed(1)} is outside ${standard.vocabularyComplexity[0]}-${standard.vocabularyComplexity[1]}.`,
    )
  }
  if (
    assessment.estimatedGrade < targetGrade - 1 ||
    assessment.estimatedGrade > targetGrade + 1
  ) {
    reasons.push(
      `Educator estimated grade ${assessment.estimatedGrade.toFixed(1)}, outside the target band.`,
    )
  }
  for (const [label, score] of [
    ['Conceptual depth', assessment.conceptualDepth],
    ['Vocabulary demand', assessment.vocabularyDemand],
    ['Sentence structure', assessment.sentenceStructure],
    ['Inference demand', assessment.inferenceDemand],
  ] as const) {
    if (score < standard.rubricMinimum) {
      reasons.push(
        `${label} score ${score} is below ${standard.rubricMinimum}.`,
      )
    }
  }

  if (assessment.figurativeLanguage < standard.figurativeMinimum) {
    reasons.push(
      `Figurative language score ${assessment.figurativeLanguage} is below ${standard.figurativeMinimum}.`,
    )
  }
  if (!assessment.ageAppropriate) {
    reasons.push('The educator marked the passage as age-inappropriate.')
  }
  if (
    assessment.storyFidelity < 7 ||
    assessment.missingRequiredDetails.length > 0
  ) {
    reasons.push(
      `Story fidelity score ${assessment.storyFidelity} is below 7 or required details are missing: ${assessment.missingRequiredDetails.join('; ') || 'unspecified details'}.`,
    )
  }

  return {
    passed: reasons.length === 0,
    targetGrade,
    minimumGrade,
    metrics,
    assessment,
    reasons,
  }
}

export function meetsReleaseTolerance(
  validation: ContentValidation,
): boolean {
  const standard = gradeStandards[validation.targetGrade]
  const { metrics, assessment } = validation
  const rubricAverage =
    (assessment.conceptualDepth +
      assessment.vocabularyDemand +
      assessment.sentenceStructure +
      assessment.figurativeLanguage +
      assessment.inferenceDemand) /
    5

  return (
    assessment.ageAppropriate &&
    assessment.storyFidelity >= 7 &&
    assessment.missingRequiredDetails.length === 0 &&
    metrics.paragraphCount >= standard.paragraphCount[0] &&
    metrics.paragraphCount <= standard.paragraphCount[1] &&
    metrics.wordCount >= standard.wordCount[0] * 0.9 &&
    metrics.wordCount <= standard.wordCount[1] * 1.1 &&
    metrics.fleschKincaidGrade >= standard.readability[0] - 0.75 &&
    metrics.fleschKincaidGrade <= standard.readability[1] + 0.75 &&
    metrics.averageSentenceLength >= standard.averageSentenceLength[0] - 2 &&
    metrics.averageSentenceLength <= standard.averageSentenceLength[1] + 2 &&
    metrics.averageVocabularyComplexity >=
      standard.vocabularyComplexity[0] - 0.75 &&
    metrics.averageVocabularyComplexity <=
      standard.vocabularyComplexity[1] + 0.75 &&
    assessment.estimatedGrade >= validation.targetGrade - 1.25 &&
    assessment.estimatedGrade <= validation.targetGrade + 1.25 &&
    (metrics.fleschKincaidGrade + assessment.estimatedGrade) / 2 >=
      validation.minimumGrade &&
    rubricAverage >= standard.rubricMinimum - 0.5 &&
    assessment.figurativeLanguage >= standard.figurativeMinimum - 1
  )
}
