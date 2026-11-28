import type { AchievementAward } from './achievements.js'

export type QuizCategory = 'spelling' | 'reading-comprehension'

export interface QuizGuidedPractice {
  word: string
  spelledLetters: string
  sentences: string[]
  completed: number
  required: number
}

export interface SpellingQuiz {
  id: string
  category: 'spelling'
  promptOrdinal: number
  attempts: number
  canGiveUp: boolean
  guidedPractice?: QuizGuidedPractice
}

export interface ReadingComprehensionQuiz {
  id: string
  category: 'reading-comprehension'
  promptOrdinal: number
  question: string
  options: Array<{
    id: string
    text: string
  }>
  attempts: number
  canSkip: boolean
}

export type Quiz = SpellingQuiz | ReadingComprehensionQuiz

export interface SubmitQuizAnswerRequest {
  quizId: string
  answer: string
}

export interface QuizIdRequest {
  quizId: string
}

export type QuizAttemptResult =
  | {
      status: 'pending'
      quiz: Quiz
      correct: boolean
      feedback: string
      achievements: AchievementAward[]
    }
  | {
      status: 'completed'
      correct: boolean
      skipped: boolean
      feedback: string
      achievements: AchievementAward[]
    }
