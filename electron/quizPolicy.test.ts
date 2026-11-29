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
  assert.equal(chooseQuizCategory(0, 0), 'reading-comprehension')
  assert.equal(chooseQuizCategory(99, 100), 'spelling')
  assert.equal(chooseQuizCategory(34, 35), 'spelling')
  assert.equal(chooseQuizCategory(35, 35), 'reading-comprehension')
})
