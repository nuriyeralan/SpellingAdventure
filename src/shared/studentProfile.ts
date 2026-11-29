import { z } from 'zod'

export const artStylePresets = [
  'storybook-watercolor',
  'colored-pencil',
  'paper-cutout',
  'comic-ink',
  'cinematic-digital-painting',
  'soft-3d-animation',
] as const

export const colorMoods = [
  'warm',
  'bright',
  'soft',
  'natural',
  'dramatic',
  'mysterious',
] as const

export const visualDetailLevels = [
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
  spellingQuizPercent: z.number().int().min(0).max(100),
  additiveInstructions: additiveInstructionsSchema,
})

export type StudentProfile = z.infer<typeof studentProfileSchema>

export const defaultStudentProfile: StudentProfile = {
  artStylePreset: 'storybook-watercolor',
  colorMood: 'warm',
  visualDetail: 'balanced',
  customArtGuidance: '',
  readingEmphasis: 50,
  writingEmphasis: 50,
  encouragementStyle: 'balanced',
  challengePacing: 'balanced',
  spellingQuizPercent: 50,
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
