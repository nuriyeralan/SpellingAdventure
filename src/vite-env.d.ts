/// <reference types="vite/client" />

import type { SpellingAdventureApi } from './shared/scene'

declare global {
  interface Window {
    spellingAdventure: SpellingAdventureApi
  }
}
