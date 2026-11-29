import { contextBridge, ipcRenderer } from 'electron'
import type {
  GenerateSceneRequest,
  SpellingAdventureApi,
} from '../src/shared/scene.js'

async function invoke<T>(channel: string, request: unknown): Promise<T> {
  try {
    return await ipcRenderer.invoke(channel, request)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The request failed.'
    throw new Error(
      message.replace(/^Error invoking remote method '[^']+': Error: /, ''),
    )
  }
}

const api: SpellingAdventureApi = {
  generateScene: (request: GenerateSceneRequest) =>
    invoke('adventure:generate-scene', request),
  submitIdea: (request) => invoke('learning:submit-idea', request),
  retrySpelling: (request) =>
    invoke('learning:retry-spelling', request),
  speakSpelling: (request) =>
    invoke('learning:speak-spelling', request),
  submitGuidedPractice: (request) =>
    invoke('learning:guided-spelling', request),
  recordVocabularyInteraction: (request) =>
    invoke('learning:vocabulary-interaction', request),
  getParentReport: () => invoke('learning:parent-report', undefined),
  retrySceneImage: (request) =>
    invoke('adventure:retry-scene-image', request),
  createAdventure: (request) => invoke('adventure:create', request),
  listAdventures: () => invoke('adventure:list', undefined),
  resumeAdventure: (request) => invoke('adventure:resume', request),
  archiveAdventure: (request) => invoke('adventure:archive', request),
  resetAnalytics: () => invoke('learning:reset-analytics', undefined),
  synthesizeSpeech: (request) => invoke('speech:synthesize', request),
  setPassageFeedback: (request) =>
    invoke('learning:passage-feedback', request),
  getAchievements: () => invoke('learning:achievements', undefined),
  submitQuizAnswer: (request) =>
    invoke('learning:quiz-answer', request),
  giveUpQuiz: (request) =>
    invoke('learning:quiz-give-up', request),
  skipQuiz: (request) =>
    invoke('learning:quiz-skip', request),
  speakQuizPrompt: (request) =>
    invoke('learning:quiz-speak', request),
  getStudentProfileState: () =>
    invoke('learning:student-profile', undefined),
  sendParentCoachMessage: (request) =>
    invoke('learning:parent-coach-message', request),
  applyStudentProfile: (request) =>
    invoke('learning:student-profile-apply', request),
}

contextBridge.exposeInMainWorld('spellingAdventure', api)
