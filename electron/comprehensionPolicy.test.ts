import assert from 'node:assert/strict'
import test from 'node:test'
import {
  readingComprehensionFocus,
  readingComprehensionTargetGrade,
} from './comprehensionPolicy.ts'

test('uses observed reading grade plus the configured depth offset', () => {
  assert.equal(
    readingComprehensionTargetGrade([4, 5, 6], 2.75, 1),
    6,
  )
  assert.equal(
    readingComprehensionTargetGrade([2, 2.5], 2.75, -2),
    2.75,
  )
  assert.equal(
    readingComprehensionTargetGrade([12], 1, 2),
    12,
  )
})

test('maps increasing grades to more nuanced comprehension work', () => {
  assert.match(readingComprehensionFocus(2), /explicit facts/iu)
  assert.match(readingComprehensionFocus(6), /inference/iu)
  assert.match(readingComprehensionFocus(8), /empathy/iu)
  assert.match(readingComprehensionFocus(10), /theme/iu)
  assert.match(readingComprehensionFocus(12), /synthesis/iu)
})
