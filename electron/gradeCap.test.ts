import assert from 'node:assert/strict'
import test from 'node:test'
import {
  contentAssessmentSchema,
  getStandardSummary,
  gradeStandards,
  validateContent,
} from './contentValidation.ts'
import { gradeLevelSchema } from '../src/shared/scene.ts'
import {
  GRADE_LEVELS,
  MAX_GRADE_LEVEL,
} from '../src/shared/grade.ts'
import type { SceneContent } from '../src/shared/scene.ts'

test('supports grades through twelve and rejects higher selections', () => {
  assert.equal(MAX_GRADE_LEVEL, 12)
  assert.equal(GRADE_LEVELS.at(-1), 12)
  assert.equal(GRADE_LEVELS.length, 12)
  assert.equal(gradeLevelSchema.parse(12), 12)
  assert.equal(gradeLevelSchema.safeParse(13).success, false)
})

test('defines progressively demanding high-school standards', () => {
  for (const grade of [9, 10, 11, 12]) {
    assert.equal(gradeStandards[grade].grade, grade)
    assert.match(getStandardSummary(grade), new RegExp(`Grade ${grade}`))
  }
  assert.ok(
    gradeStandards[12].wordCount[0] >
      gradeStandards[8].wordCount[0],
  )
  assert.ok(
    gradeStandards[12].readability[0] >
      gradeStandards[8].readability[0],
  )
  assert.ok(
    gradeStandards[12].rubricMinimum >
      gradeStandards[8].rubricMinimum,
  )
})

test('accepts grade-twelve curriculum-review dimensions', () => {
  const assessment = contentAssessmentSchema.parse({
    estimatedGrade: 12,
    conceptualDepth: 12,
    vocabularyDemand: 12,
    sentenceStructure: 12,
    figurativeLanguage: 12,
    inferenceDemand: 12,
    storyFidelity: 8,
    ageAppropriate: true,
    strengths: [],
    concerns: [],
    revisionDirections: [],
    missingRequiredDetails: [],
  })
  assert.equal(assessment.estimatedGrade, 12)
  assert.equal(assessment.inferenceDemand, 12)
})

test('allows a grade-twelve passage to satisfy the curriculum gate', () => {
  const paragraph = [
    'Although the council wanted immediate action, Mira studied the evidence before accepting the simple explanation from its worried leader.',
    'She learned that the seeming betrayal hid a secret plan to keep the valley safe from an unknown threat.',
  ].join(' ')
  const scene: SceneContent = {
    title: 'The Council and the Valley',
    narration: Array.from({ length: 7 }, () => paragraph).join('\n\n'),
    illustration: {
      skyColor: '#112233',
      groundColor: '#445566',
      accentColor: '#778899',
      timeOfDay: 'sunset',
      weather: 'cloudy',
      landmark: 'mountain',
      character: 'explorer',
    },
    vocabulary: [
      {
        word: 'conflicting',
        canonicalForm: 'conflict',
        complexityScore: 8,
        definitions: [{
          partOfSpeech: 'adjective',
          meaning: 'Unable to exist together without disagreement.',
          synonyms: ['contradictory'],
          examples: ['The witnesses offered conflicting accounts.'],
        }],
      },
      {
        word: 'betrayal',
        canonicalForm: 'betrayal',
        complexityScore: 8,
        definitions: [{
          partOfSpeech: 'noun',
          meaning: 'An act of breaking trust.',
          synonyms: ['treachery'],
          examples: ['The apparent betrayal hid a protective plan.'],
        }],
      },
    ],
  }
  const assessment = contentAssessmentSchema.parse({
    estimatedGrade: 12,
    conceptualDepth: 12,
    vocabularyDemand: 12,
    sentenceStructure: 12,
    figurativeLanguage: 12,
    inferenceDemand: 12,
    storyFidelity: 8,
    ageAppropriate: true,
    strengths: [],
    concerns: [],
    revisionDirections: [],
    missingRequiredDetails: [],
  })
  const validation = validateContent(scene, 12, assessment)
  assert.equal(validation.passed, true, JSON.stringify(validation, null, 2))
})
