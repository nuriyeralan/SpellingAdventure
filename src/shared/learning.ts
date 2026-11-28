import { z } from 'zod'
import type { Scene } from './scene.js'
import type { AchievementAward } from './achievements.js'
import type { Quiz } from './quiz.js'

const ideaAnalysisBase = {
  normalizedIdea: z.string().min(1).max(1000),
  sceneIdea: z.string().min(1).max(1000),
  feedback: z.string().min(1).max(2000),
  strengths: z.array(z.string().min(1).max(300)).min(1).max(10),
  misspellings: z
    .array(
      z.object({
        typedWord: z.string().min(1).max(60),
        intendedWord: z.string().min(1).max(60),
      }),
    )
    .max(16),
}

export const ideaAnalysisResponseSchema = z.object({
  normalizedIdea: z.string(),
  sceneIdea: z.string(),
  estimatedGrade: z.number(),
  complexityScore: z.number(),
  feedback: z.string(),
  strengths: z.array(z.string()),
  misspellings: z.array(
    z.object({
      typedWord: z.string(),
      intendedWord: z.string(),
    }),
  ),
})

export const ideaAnalysisSchema = z.object({
  ...ideaAnalysisBase,
  estimatedGrade: z.number().min(1).max(12),
  complexityScore: z.number().min(1).max(10),
})

const spokenWordAnalysisBase = {
  identifiedWord: z.string().min(1).max(60),
  matchesIntendedWord: z.boolean(),
  feedback: z.string().min(1).max(200),
}

export const spokenWordAnalysisResponseSchema = z.object({
  identifiedWord: z.string(),
  matchesIntendedWord: z.boolean(),
  confidence: z.number(),
  feedback: z.string(),
  practiceSentences: z.array(z.string()),
})

export const spokenWordAnalysisSchema = z.object({
  ...spokenWordAnalysisBase,
  confidence: z.number().min(0).max(1),
  practiceSentences: z.array(z.string().min(1).max(300)).max(8),
})

export interface PublicMisspelling {
  id: string
  typedWord: string
  attempts: number
  speechAvailable: boolean
  guidedPractice?: {
    word: string
    spelledLetters: string
    sentences: string[]
    completed: number
    required: number
  }
}

export interface CapabilitySummary {
  estimatedGrade: number
  complexityScore: number
  feedback: string
  strengths: string[]
}

export interface SpellingPractice {
  attemptId: string
  originalMessage: string
  capability: CapabilitySummary
  misspellings: PublicMisspelling[]
}

export type IdeaSubmissionResult =
  | {
      status: 'scene-ready'
      capability: CapabilitySummary
      scene: Scene
      achievements: AchievementAward[]
    }
  | {
      status: 'needs-spelling-practice'
      practice: SpellingPractice
    }
  | {
      status: 'quiz-required'
      quiz: Quiz
    }

export type SpellingRetryResult =
  | {
      status: 'scene-ready'
      capability: CapabilitySummary
      scene: Scene
      feedback: string
      achievements: AchievementAward[]
    }
  | {
      status: 'needs-spelling-practice'
      practice: SpellingPractice
      correct: boolean
      feedback: string
    }

export interface SubmitIdeaRequest {
  prompt: string
  gradeLevel: number
}

export interface RetrySpellingRequest {
  attemptId: string
  wordId: string
  spelling: string
}

export interface SpeakSpellingRequest {
  attemptId: string
  wordId: string
  samples: number[]
}

export interface SubmitGuidedPracticeRequest {
  attemptId: string
  wordId: string
  spelling: string
}

export interface VocabularyInteractionRequest {
  word: string
  action: 'pronounced' | 'workshop-opened'
}

export interface ParentReport {
  generatedAt: string
  analyticsSince: string
  ideasAnalyzed: number
  scenesPresented: number
  averageEstimatedGrade: number | null
  averageComplexity: number | null
  spellingAttempts: number
  spellingAccuracy: number | null
  spokenAttempts: number
  wordsPronounced: number
  workshopsOpened: number
  wordsNeedingPractice: Array<{
    word: string
    attempts: number
    correctAttempts: number
  }>
  activityByDay: Array<{
    date: string
    ideas: number
    averageGrade: number
    averageComplexity: number
  }>
  pronunciationsByDay: Array<{
    date: string
    requests: number
    uniqueWords: number
  }>
  presentedComplexityByDay: Array<{
    date: string
    wordsPresented: number
    averageComplexity: number
  }>
  assistedComplexityByDay: Array<{
    date: string
    interactions: number
    averageComplexity: number | null
  }>
  responseComplexityByDay: Array<{
    date: string
    responses: number
    averageComplexity: number
    averageGrade: number
  }>
  repeatedWords: Array<{
    canonicalWord: string
    variants: string[]
    pronunciations: number
    workshops: number
    totalInteractions: number
    averageComplexity: number | null
  }>
}

export interface SavedAdventureSummary {
  id: string
  title: string
  gradeLevel: number
  sceneCount: number
  createdAt: string
  updatedAt: string
  archivedAt: string | null
}

export interface AdventureMessage {
  id: number
  role: 'student' | 'narrator'
  content: string
  scene?: Scene
  createdAt: string
}

export interface AdventureSnapshot {
  id: string
  title: string
  gradeLevel: number
  messages: AdventureMessage[]
  currentScene?: Scene
}
