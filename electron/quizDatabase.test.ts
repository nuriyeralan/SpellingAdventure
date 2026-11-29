import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { LearningDatabase } from './learningDatabase.ts'
import { requiresQuizBeforePrompt } from './quizPolicy.ts'
import type { Scene } from '../src/shared/scene.ts'

const scene: Scene = {
  title: 'The Test Scene',
  narration: 'A lantern glimmered beside the quiet bridge.',
  illustration: {
    skyColor: '#112233',
    groundColor: '#445566',
    accentColor: '#778899',
    timeOfDay: 'night',
    weather: 'clear',
    landmark: 'forest',
    character: 'explorer',
  },
  vocabulary: [{
    word: 'glimmered',
    canonicalForm: 'glimmer',
    complexityScore: 4,
    definitions: [{
      partOfSpeech: 'verb',
      meaning: 'Shone with a faint light.',
      synonyms: ['shimmered'],
      examples: ['The lantern glimmered in the dark.'],
    }],
  }],
  imageDataUrl: null,
}

test('persists quiz progress, analytics, and first-try awards', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'spelling-quiz-test-'))
  const database = new LearningDatabase(directory)
  try {
    const adventure = database.createAdventure(4)
    for (let index = 0; index < 3; index += 1) {
      database.saveAdventureTurn(
        adventure.id,
        `Student prompt ${index + 1}`,
        scene,
      )
    }
    assert.equal(database.countAdventureScenes(adventure.id), 3)
    assert.equal(requiresQuizBeforePrompt(3), true)
    assert.equal(database.getRecentQuizScenes(adventure.id).length, 3)
    assert.ok(
      database.getAdaptiveProfile(4, adventure.id, 'supportive')
        .operatingGrade <
      database.getAdaptiveProfile(4, adventure.id, 'ambitious')
        .operatingGrade,
    )
    const flooredProfile = database.getAdaptiveProfile(
      1,
      adventure.id,
      'supportive',
      2.75,
    )
    assert.ok(flooredProfile.operatingGrade >= 2.75)
    assert.ok(flooredProfile.targetGrade >= 3)

    const quiz = database.createQuiz({
      adventureId: adventure.id,
      promptOrdinal: 4,
      category: 'spelling',
      questionText: 'Listen carefully.',
      answer: {
        word: 'glimmered',
        practiceSentences: [
          'The lantern glimmered.',
          'A star glimmered above.',
          'The gem glimmered softly.',
        ],
      },
      context: { sceneMessageIds: [1, 2, 3] },
    })
    assert.equal(quiz.attempts, 0)

    assert.equal(
      database.recordQuizAttempt({
        quizId: quiz.id,
        action: 'answer',
        submittedValue: 'glimered',
        correct: false,
      }),
      1,
    )
    const userMessage = database.recordParentCoachMessage({
      role: 'user',
      content: 'Please review reading progress.',
    })
    database.recordParentCoachMessage({
      role: 'assistant',
      content: 'I recommend more reading emphasis.',
      proposal: {
        artStylePreset: 'storybook-watercolor',
        colorMood: 'warm',
        visualDetail: 'balanced',
        customArtGuidance: '',
        readingEmphasis: 70,
        writingEmphasis: 40,
        encouragementStyle: 'gentle',
        challengePacing: 'supportive',
        minimumOperatingGrade: 2.75,
        quizInterval: 5,
        quizCategoryProbabilities: {
          spelling: 0.35,
          'reading-comprehension': 0.65,
        },
        readingComprehensionDepthOffset: 0.5,
        additiveInstructions: {
          storyGuide: '',
          educator: '',
          illustrator: '',
          quizGuide: '',
          curriculumReviewer: '',
        },
      },
    })
    const coachMessages = database.getParentCoachMessages()
    assert.equal(coachMessages[0].id, userMessage.id)
    assert.equal(coachMessages[1].proposal?.readingEmphasis, 70)
    database.markQuizGaveUp(quiz.id)
    database.recordQuizAttempt({
      quizId: quiz.id,
      action: 'give-up',
      correct: false,
    })
    database.setQuizGuidedCompleted(quiz.id, 2)

    const progressed = database.getQuiz(quiz.id, adventure.id)
    assert.equal(progressed.attempts, 1)
    assert.equal(progressed.gaveUp, true)
    assert.equal(progressed.guidedCompleted, 2)

    database.completeQuiz(quiz.id)
    const awards = database.awardQuizAchievement({
      quizId: quiz.id,
      adventureId: adventure.id,
      code: 'spelling-quiz-ace',
      metadata: { promptOrdinal: 4 },
    })
    assert.equal(awards.length, 1)
    assert.equal(
      database
        .getAchievementSummaries()
        .find((achievement) => achievement.code === 'spelling-quiz-ace')
        ?.totalCount,
      1,
    )
  } finally {
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
