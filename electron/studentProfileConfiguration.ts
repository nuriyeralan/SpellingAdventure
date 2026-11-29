import {
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import {
  defaultStudentProfile,
  studentProfileSchema,
  type StudentProfile,
} from '../src/shared/studentProfile.js'

const CURRENT_PROFILE_DEFAULTS_VERSION = 2

export function getStudentProfilePath(
  userDataDirectory: string,
): string {
  return path.join(userDataDirectory, 'student-profile.json')
}

export function loadStudentProfile(
  userDataDirectory: string,
): StudentProfile {
  const profilePath = getStudentProfilePath(userDataDirectory)
  if (!existsSync(profilePath)) {
    saveStudentProfile(userDataDirectory, defaultStudentProfile)
    return defaultStudentProfile
  }
  const stored = JSON.parse(
    readFileSync(profilePath, 'utf8'),
  ) as Partial<StudentProfile> & {
    profileDefaultsVersion?: number
    spellingQuizPercent?: number
  }
  if ((stored.profileDefaultsVersion ?? 1) < 2) {
    if (stored.artStylePreset === 'storybook-watercolor') {
      stored.artStylePreset = 'current-app-default'
    }
    if (stored.colorMood === 'warm') {
      stored.colorMood = 'scene-directed'
    }
    if (stored.visualDetail === 'balanced') {
      stored.visualDetail = 'scene-directed'
    }
  }
  const migratedQuizProbabilities =
    stored.quizCategoryProbabilities ??
    (stored.spellingQuizPercent === undefined
      ? defaultStudentProfile.quizCategoryProbabilities
      : {
          spelling:
            Math.round(stored.spellingQuizPercent) / 100,
          'reading-comprehension':
            1 - Math.round(stored.spellingQuizPercent) / 100,
        })
  const profile = studentProfileSchema.parse({
    ...defaultStudentProfile,
    ...stored,
    quizCategoryProbabilities: migratedQuizProbabilities,
    additiveInstructions: {
      ...defaultStudentProfile.additiveInstructions,
      ...stored.additiveInstructions,
    },
  })
  if ((stored.profileDefaultsVersion ?? 1) < CURRENT_PROFILE_DEFAULTS_VERSION) {
    saveStudentProfile(userDataDirectory, profile)
  }
  return profile
}

export function saveStudentProfile(
  userDataDirectory: string,
  profile: StudentProfile,
): StudentProfile {
  const validated = studentProfileSchema.parse(profile)
  writeFileSync(
    getStudentProfilePath(userDataDirectory),
    `${JSON.stringify({
      profileDefaultsVersion: CURRENT_PROFILE_DEFAULTS_VERSION,
      ...validated,
    }, null, 2)}\n`,
    'utf8',
  )
  return validated
}

const artStyleGuidance: Record<
  StudentProfile['artStylePreset'],
  string
> = {
  'current-app-default': '',
  'storybook-watercolor':
    'Painted children’s storybook watercolor with visible paper texture and expressive brushwork.',
  'colored-pencil':
    'Layered colored-pencil storybook illustration with soft shading and tactile paper texture.',
  'paper-cutout':
    'Handcrafted paper-cutout illustration with layered shapes, gentle shadows, and tactile materials.',
  'comic-ink':
    'Clean inked comic illustration with expressive linework, controlled color, and cinematic panels.',
  'cinematic-digital-painting':
    'Cinematic digital painting with atmospheric depth, dramatic composition, and painterly detail.',
  'soft-3d-animation':
    'Soft stylized 3D animated-film rendering with friendly forms, expressive lighting, and polished materials.',
}

export function getIllustratorProfileGuidance(
  profile: StudentProfile,
): string {
  const detail = {
    'scene-directed': '',
    simple: 'Use a clear focal point and restrained background detail.',
    balanced: 'Balance a strong focal point with enough environmental detail to support the story.',
    rich: 'Use rich environmental detail and layered storytelling while keeping the main action easy to read.',
  }[profile.visualDetail]
  return [
    artStyleGuidance[profile.artStylePreset]
      ? `Visual style: ${artStyleGuidance[profile.artStylePreset]}`
      : '',
    profile.colorMood === 'scene-directed'
      ? ''
      : `Color mood: ${profile.colorMood}.`,
    detail,
    profile.customArtGuidance
      ? `Parent art guidance: ${profile.customArtGuidance}`
      : '',
    profile.additiveInstructions.illustrator
      ? `Additional illustrator instructions: ${profile.additiveInstructions.illustrator}`
      : '',
  ].filter(Boolean).join('\n')
}

export function getLearningProfileGuidance(
  profile: StudentProfile,
): string {
  const guidance = [
    profile.readingEmphasis === 50
      ? ''
      : `Reading emphasis: ${profile.readingEmphasis}/100.`,
    profile.writingEmphasis === 50
      ? ''
      : `Writing emphasis: ${profile.writingEmphasis}/100.`,
    profile.encouragementStyle === 'balanced'
      ? ''
      : `Encouragement style: ${profile.encouragementStyle}.`,
    profile.challengePacing === 'balanced'
      ? ''
      : `Challenge pacing: ${profile.challengePacing}.`,
  ].filter(Boolean)
  return guidance.length === 0
    ? ''
    : [
        ...guidance,
        'Treat these as relative priorities, not permission to weaken curriculum validation or child-safety requirements.',
      ].join('\n')
}
