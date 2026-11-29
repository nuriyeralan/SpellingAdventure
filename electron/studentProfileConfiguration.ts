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
    spellingQuizPercent?: number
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
  return studentProfileSchema.parse({
    ...defaultStudentProfile,
    ...stored,
    quizCategoryProbabilities: migratedQuizProbabilities,
    additiveInstructions: {
      ...defaultStudentProfile.additiveInstructions,
      ...stored.additiveInstructions,
    },
  })
}

export function saveStudentProfile(
  userDataDirectory: string,
  profile: StudentProfile,
): StudentProfile {
  const validated = studentProfileSchema.parse(profile)
  writeFileSync(
    getStudentProfilePath(userDataDirectory),
    `${JSON.stringify(validated, null, 2)}\n`,
    'utf8',
  )
  return validated
}

const artStyleGuidance: Record<
  StudentProfile['artStylePreset'],
  string
> = {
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
    simple: 'Use a clear focal point and restrained background detail.',
    balanced: 'Balance a strong focal point with enough environmental detail to support the story.',
    rich: 'Use rich environmental detail and layered storytelling while keeping the main action easy to read.',
  }[profile.visualDetail]
  return [
    `Visual style: ${artStyleGuidance[profile.artStylePreset]}`,
    `Color mood: ${profile.colorMood}.`,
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
  return [
    `Reading emphasis: ${profile.readingEmphasis}/100.`,
    `Writing emphasis: ${profile.writingEmphasis}/100.`,
    `Encouragement style: ${profile.encouragementStyle}.`,
    `Challenge pacing: ${profile.challengePacing}.`,
    `Minimum operating grade: ${profile.minimumOperatingGrade.toFixed(2)}.`,
    `Quiz interval: every ${profile.quizInterval} prompts.`,
    `Quiz category probabilities: ${Object.entries(
      profile.quizCategoryProbabilities,
    ).map(([category, probability]) =>
      `${category}=${probability.toFixed(2)}`,
    ).join(', ')}.`,
    `Reading-comprehension depth offset: ${profile.readingComprehensionDepthOffset >= 0 ? '+' : ''}${profile.readingComprehensionDepthOffset.toFixed(2)} grade levels.`,
    'Treat these as relative priorities, not permission to weaken curriculum validation or child-safety requirements.',
  ].join('\n')
}
