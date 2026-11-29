import assert from 'node:assert/strict'
import test from 'node:test'
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  defaultStudentProfile,
} from '../src/shared/studentProfile.ts'
import {
  getIllustratorProfileGuidance,
  getLearningProfileGuidance,
  getStudentProfilePath,
  loadStudentProfile,
  saveStudentProfile,
} from './studentProfileConfiguration.ts'

test('creates and persists a validated per-account profile', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'student-profile-'))
  try {
    assert.deepEqual(loadStudentProfile(directory), defaultStudentProfile)
    const updated = {
      ...defaultStudentProfile,
      artStylePreset: 'paper-cutout' as const,
      readingEmphasis: 75,
      writingEmphasis: 35,
      minimumOperatingGrade: 2.75,
      quizInterval: 6,
      quizCategoryProbabilities: {
        spelling: 0.2,
        'reading-comprehension': 0.8,
      },
      readingComprehensionDepthOffset: 1.25,
      additiveInstructions: {
        ...defaultStudentProfile.additiveInstructions,
        storyGuide: 'Ask for evidence from the passage.',
      },
    }
    saveStudentProfile(directory, updated)
    assert.deepEqual(loadStudentProfile(directory), updated)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('translates structured profile settings into agent guidance', () => {
  assert.equal(
    getIllustratorProfileGuidance(defaultStudentProfile),
    '',
  )
  assert.equal(
    getLearningProfileGuidance(defaultStudentProfile),
    '',
  )
  const profile = {
    ...defaultStudentProfile,
    artStylePreset: 'colored-pencil' as const,
    colorMood: 'mysterious' as const,
    visualDetail: 'rich' as const,
    customArtGuidance: 'Favor sweeping landscapes.',
    encouragementStyle: 'gentle' as const,
  }
  assert.match(
    getIllustratorProfileGuidance(profile),
    /colored-pencil/iu,
  )
  assert.match(
    getIllustratorProfileGuidance(profile),
    /sweeping landscapes/iu,
  )
  assert.match(
    getLearningProfileGuidance(profile),
    /Encouragement style: gentle/iu,
  )
})

test('migrates accidental version-one visual defaults to neutral behavior', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'student-profile-'))
  try {
    writeFileSync(
      getStudentProfilePath(directory),
      JSON.stringify({
        ...defaultStudentProfile,
        artStylePreset: 'storybook-watercolor',
        colorMood: 'warm',
        visualDetail: 'balanced',
        profileDefaultsVersion: 1,
      }),
      'utf8',
    )
    const migrated = loadStudentProfile(directory)
    assert.equal(migrated.artStylePreset, 'current-app-default')
    assert.equal(migrated.colorMood, 'scene-directed')
    assert.equal(migrated.visualDetail, 'scene-directed')
    assert.equal(getIllustratorProfileGuidance(migrated), '')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('migrates the previous spelling percentage setting', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'student-profile-'))
  try {
    const previousProfile = {
      ...defaultStudentProfile,
      spellingQuizPercent: 35,
    }
    delete (
      previousProfile as Partial<typeof defaultStudentProfile>
    ).quizCategoryProbabilities
    writeFileSync(
      getStudentProfilePath(directory),
      JSON.stringify(previousProfile),
      'utf8',
    )
    const migrated = loadStudentProfile(directory)
    assert.deepEqual(migrated.quizCategoryProbabilities, {
      spelling: 0.35,
      'reading-comprehension': 0.65,
    })
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
