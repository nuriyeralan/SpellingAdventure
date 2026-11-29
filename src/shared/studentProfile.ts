import { z } from 'zod'

export const artStylePresets = [
  'current-app-default',
  'storybook-watercolor',
  'colored-pencil',
  'paper-cutout',
  'comic-ink',
  'cinematic-digital-painting',
  'soft-3d-animation',
] as const

export const colorMoods = [
  'scene-directed',
  'warm',
  'bright',
  'soft',
  'natural',
  'dramatic',
  'mysterious',
] as const

export const visualDetailLevels = [
  'scene-directed',
  'simple',
  'balanced',
  'rich',
] as const

export const encouragementStyles = [
  'gentle',
  'balanced',
  'enthusiastic',
  'direct',
] as const

export const challengePacingOptions = [
  'supportive',
  'balanced',
  'ambitious',
] as const

export const quizCategoryIds = [
  'spelling',
  'reading-comprehension',
] as const

const quizCategoryProbabilitiesSchema = z
  .record(
    z.enum(quizCategoryIds),
    z.number().min(0).max(1),
  )
  .superRefine((probabilities, context) => {
    for (const category of quizCategoryIds) {
      if (probabilities[category] === undefined) {
        context.addIssue({
          code: 'custom',
          message: `Missing probability for ${category}.`,
        })
      }
    }
    const total = Object.values(probabilities).reduce(
      (sum, probability) => sum + probability,
      0,
    )
    if (Math.abs(total - 1) > 0.000001) {
      context.addIssue({
        code: 'custom',
        message: 'Quiz category probabilities must total 1.0.',
      })
    }
    for (const probability of Object.values(probabilities)) {
      if (Math.round(probability * 100) / 100 !== probability) {
        context.addIssue({
          code: 'custom',
          message: 'Quiz probabilities support at most two decimal places.',
        })
      }
    }
  })

const additiveInstructionsSchema = z.object({
  storyGuide: z.string().trim().max(4000),
  educator: z.string().trim().max(4000),
  illustrator: z.string().trim().max(4000),
  quizGuide: z.string().trim().max(4000),
  curriculumReviewer: z.string().trim().max(4000),
})

export const studentProfileSchema = z.object({
  artStylePreset: z.enum(artStylePresets),
  colorMood: z.enum(colorMoods),
  visualDetail: z.enum(visualDetailLevels),
  customArtGuidance: z.string().trim().max(2000),
  readingEmphasis: z.number().int().min(0).max(100),
  writingEmphasis: z.number().int().min(0).max(100),
  encouragementStyle: z.enum(encouragementStyles),
  challengePacing: z.enum(challengePacingOptions),
  minimumOperatingGrade: z
    .number()
    .min(1)
    .max(12)
    .refine(
      (value) => Number.isInteger(value * 4),
      'Minimum grade must use quarter-grade increments.',
    ),
  quizInterval: z.number().int().min(1).max(7),
  quizCategoryProbabilities: quizCategoryProbabilitiesSchema,
  readingComprehensionDepthOffset: z
    .number()
    .min(-2)
    .max(2)
    .refine(
      (value) => Number.isInteger(value * 4),
      'Comprehension depth must use quarter-grade increments.',
    ),
  additiveInstructions: additiveInstructionsSchema,
})

export type StudentProfile = z.infer<typeof studentProfileSchema>

export const defaultStudentProfile: StudentProfile = {
  artStylePreset: 'current-app-default',
  colorMood: 'scene-directed',
  visualDetail: 'scene-directed',
  customArtGuidance: '',
  readingEmphasis: 50,
  writingEmphasis: 50,
  encouragementStyle: 'balanced',
  challengePacing: 'balanced',
  minimumOperatingGrade: 1,
  quizInterval: 4,
  quizCategoryProbabilities: {
    spelling: 0.5,
    'reading-comprehension': 0.5,
  },
  readingComprehensionDepthOffset: 0,
  additiveInstructions: {
    storyGuide: '',
    educator: '',
    illustrator: '',
    quizGuide: '',
    curriculumReviewer: '',
  },
}

export interface ParentCoachMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  proposal?: StudentProfile
}

export interface StudentProfileState {
  profile: StudentProfile
  messages: ParentCoachMessage[]
}

export interface SendParentCoachMessageRequest {
  message: string
}

export interface ParentCoachResponse {
  message: ParentCoachMessage
}

export interface ApplyStudentProfileRequest {
  profile: StudentProfile
}
