import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canGiveUpSpelling,
  canSkipReading,
  chooseQuizCategory,
  nextPromptOrdinal,
  normalizeQuizSpelling,
  requiresQuizBeforePrompt,
} from './quizPolicy.ts'

test('requires a quiz before every fourth prompt', () => {
  assert.equal(nextPromptOrdinal(3), 4)
  assert.equal(requiresQuizBeforePrompt(2), false)
  assert.equal(requiresQuizBeforePrompt(3), true)
  assert.equal(requiresQuizBeforePrompt(7), true)
  assert.equal(requiresQuizBeforePrompt(8), false)
  assert.equal(requiresQuizBeforePrompt(2, 3), true)
  assert.equal(requiresQuizBeforePrompt(4, 5), true)
  assert.equal(requiresQuizBeforePrompt(6, 7), true)
  assert.equal(requiresQuizBeforePrompt(0, 1), false)
  assert.equal(requiresQuizBeforePrompt(1, 1), true)
})

test('unlocks spelling give-up and reading skip at their thresholds', () => {
  assert.equal(canGiveUpSpelling(2), false)
  assert.equal(canGiveUpSpelling(3), true)
  assert.equal(canSkipReading(1), false)
  assert.equal(canSkipReading(2), true)
})

test('normalizes spelling answers without changing internal letters', () => {
  assert.equal(normalizeQuizSpelling('  Dazzled  '), 'dazzled')
  assert.equal(normalizeQuizSpelling('look out'), 'look out')
})

test('uses the configured spelling-vs-reading quiz balance', () => {
  assert.equal(
    chooseQuizCategory(0, {
      spelling: 0,
      'reading-comprehension': 1,
    }),
    'reading-comprehension',
  )
  assert.equal(
    chooseQuizCategory(0.99, {
      spelling: 1,
      'reading-comprehension': 0,
    }),
    'spelling',
  )
  assert.equal(
    chooseQuizCategory(0.34, {
      spelling: 0.35,
      'reading-comprehension': 0.65,
    }),
    'spelling',
  )
  assert.equal(
    chooseQuizCategory(0.35, {
      spelling: 0.35,
      'reading-comprehension': 0.65,
    }),
    'reading-comprehension',
  )
})
