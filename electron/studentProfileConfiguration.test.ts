import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  defaultStudentProfile,
} from '../src/shared/studentProfile.ts'
import {
  getIllustratorProfileGuidance,
  getLearningProfileGuidance,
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
      spellingQuizPercent: 20,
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
