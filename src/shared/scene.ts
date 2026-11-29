import { z } from 'zod'
import {
  MAX_GRADE_LEVEL,
  MIN_GRADE_LEVEL,
} from './grade.js'

export const gradeLevelSchema = z
  .number()
  .int()
  .min(MIN_GRADE_LEVEL)
  .max(MAX_GRADE_LEVEL)

const vocabularyWordSchema = z.object({
  word: z.string().min(2).max(60),
  canonicalForm: z.string().min(2).max(60).optional(),
  complexityScore: z.number().min(1).max(10).optional(),
  definitions: z
    .array(
      z.object({
        partOfSpeech: z.string().min(2).max(60),
        meaning: z.string().min(1).max(1000),
        synonyms: z.array(z.string().min(1).max(80)).max(10),
        examples: z.array(z.string().min(1).max(500)).min(1).max(3),
      }),
    )
    .min(1),
})

export const sceneResponseSchema = z.object({
  title: z.string(),
  narration: z.string(),
  illustration: z.object({
    skyColor: z.string(),
    groundColor: z.string(),
    accentColor: z.string(),
    timeOfDay: z.enum(['dawn', 'day', 'sunset', 'night']),
    weather: z.enum(['clear', 'cloudy', 'rainy', 'snowy']),
    landmark: z.enum(['castle', 'forest', 'library', 'mountain', 'ocean']),
    character: z.enum(['explorer', 'inventor', 'mage', 'ranger', 'sailor']),
  }),
  vocabulary: z.array(
    z.object({
      word: z.string(),
      canonicalForm: z.string(),
      complexityScore: z.number(),
      definitions: z.array(
        z.object({
          partOfSpeech: z.string(),
          meaning: z.string(),
          synonyms: z.array(z.string()),
          examples: z.array(z.string()),
        }),
      ),
    }),
  ),
})

export const sceneSchema = z.object({
  title: z.string().min(1).max(200),
  narration: z.string().min(1).max(5000),
  illustration: z.object({
    skyColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    groundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    timeOfDay: z.enum(['dawn', 'day', 'sunset', 'night']),
    weather: z.enum(['clear', 'cloudy', 'rainy', 'snowy']),
    landmark: z.enum(['castle', 'forest', 'library', 'mountain', 'ocean']),
    character: z.enum(['explorer', 'inventor', 'mage', 'ranger', 'sailor']),
  }),
  vocabulary: z.array(vocabularyWordSchema).min(1),
  readingLevel: z
    .object({
      targetGrade: z.number().min(MIN_GRADE_LEVEL).max(MAX_GRADE_LEVEL),
      measuredGrade: z.number().min(0).max(16),
      educatorEstimatedGrade: z
        .number()
        .min(MIN_GRADE_LEVEL)
        .max(MAX_GRADE_LEVEL),
      operatingGrade: z
        .number()
        .min(MIN_GRADE_LEVEL)
        .max(MAX_GRADE_LEVEL),
    })
    .optional(),
})

export type SceneContent = z.infer<typeof sceneSchema>

export type Scene = SceneContent & {
  imageDataUrl: string | null
  messageId?: number
  difficultyFeedback?: 'too_easy' | 'too_hard' | null
  feedbackVisible?: boolean
}
export type VocabularyWord = z.infer<typeof vocabularyWordSchema>

export interface GenerateSceneRequest {
  prompt: string
  gradeLevel: number
}

export interface SpellingAdventureApi {
  generateScene(request: GenerateSceneRequest): Promise<Scene>
  submitIdea(
    request: import('./learning.js').SubmitIdeaRequest,
  ): Promise<import('./learning.js').IdeaSubmissionResult>
  retrySpelling(
    request: import('./learning.js').RetrySpellingRequest,
  ): Promise<import('./learning.js').SpellingRetryResult>
  speakSpelling(
    request: import('./learning.js').SpeakSpellingRequest,
  ): Promise<import('./learning.js').SpellingRetryResult>
  submitGuidedPractice(
    request: import('./learning.js').SubmitGuidedPracticeRequest,
  ): Promise<import('./learning.js').SpellingRetryResult>
  recordVocabularyInteraction(
    request: import('./learning.js').VocabularyInteractionRequest,
  ): Promise<void>
  getParentReport(): Promise<import('./learning.js').ParentReport>
  retrySceneImage(request: {
    messageId: number
  }): Promise<{ imageDataUrl: string }>
  createAdventure(request: {
    gradeLevel: number
  }): Promise<import('./learning.js').AdventureSnapshot>
  listAdventures(): Promise<import('./learning.js').SavedAdventureSummary[]>
  resumeAdventure(request: {
    adventureId: string
  }): Promise<import('./learning.js').AdventureSnapshot>
  archiveAdventure(request: { adventureId: string }): Promise<void>
  resetAnalytics(): Promise<{ resetAt: string }>
  synthesizeSpeech(request: { text: string }): Promise<string | null>
  setPassageFeedback(request: {
    messageId: number
    feedback: 'too_easy' | 'too_hard'
  }): Promise<{ selected: 'too_easy' | 'too_hard' | null }>
  getAchievements(): Promise<
    import('./achievements.js').AchievementSummary[]
  >
  submitQuizAnswer(
    request: import('./quiz.js').SubmitQuizAnswerRequest,
  ): Promise<import('./quiz.js').QuizAttemptResult>
  giveUpQuiz(
    request: import('./quiz.js').QuizIdRequest,
  ): Promise<import('./quiz.js').QuizAttemptResult>
  skipQuiz(
    request: import('./quiz.js').QuizIdRequest,
  ): Promise<import('./quiz.js').QuizAttemptResult>
  speakQuizPrompt(
    request: import('./quiz.js').QuizIdRequest,
  ): Promise<{
    text: string
    audioDataUrl: string | null
  }>
  getStudentProfileState(): Promise<
    import('./studentProfile.js').StudentProfileState
  >
  sendParentCoachMessage(
    request: import('./studentProfile.js').SendParentCoachMessageRequest,
  ): Promise<import('./studentProfile.js').ParentCoachResponse>
  applyStudentProfile(
    request: import('./studentProfile.js').ApplyStudentProfileRequest,
  ): Promise<import('./studentProfile.js').StudentProfile>
}
