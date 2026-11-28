export interface AchievementDefinition {
  code: string
  title: string
  description: string
  icon: string
  category: 'writing' | 'storytelling' | 'learning' | 'milestone'
  repeatable: boolean
}

export interface AchievementAward {
  code: string
  title: string
  description: string
  icon: string
  category: AchievementDefinition['category']
  awardedAt: string
  totalCount: number
}

export interface AchievementSummary extends AchievementDefinition {
  totalCount: number
  firstAwardedAt: string | null
  lastAwardedAt: string | null
}

export const achievementCatalog: AchievementDefinition[] = [
  { code: 'clean-draft', title: 'Clean Draft', description: 'Submitted a complete idea with no spelling corrections needed.', icon: '✨', category: 'writing', repeatable: true },
  { code: 'detailed-direction', title: 'Detailed Direction', description: 'Shared an idea with at least ten words.', icon: '🧭', category: 'writing', repeatable: true },
  { code: 'scene-architect', title: 'Scene Architect', description: 'Built a detailed idea with at least twenty words.', icon: '🏗️', category: 'storytelling', repeatable: true },
  { code: 'dialogue-director', title: 'Dialogue Director', description: 'Used dialogue to guide the next scene.', icon: '💬', category: 'storytelling', repeatable: true },
  { code: 'curious-author', title: 'Curious Author', description: 'Used a question to open a story possibility.', icon: '❓', category: 'storytelling', repeatable: true },
  { code: 'dramatic-flair', title: 'Dramatic Flair', description: 'Used an exclamation to add energy or urgency.', icon: '⚡', category: 'storytelling', repeatable: true },
  { code: 'sensory-storyteller', title: 'Sensory Storyteller', description: 'Used multiple sensory details.', icon: '🌈', category: 'storytelling', repeatable: true },
  { code: 'cause-effect-champion', title: 'Cause-and-Effect Champion', description: 'Connected an action to its reason or consequence.', icon: '🔗', category: 'writing', repeatable: true },
  { code: 'plot-twist', title: 'Plot Twist', description: 'Introduced a reversal, surprise, or complication.', icon: '🌀', category: 'storytelling', repeatable: true },
  { code: 'vocabulary-adventurer', title: 'Vocabulary Adventurer', description: 'Used a long, challenging word correctly in context.', icon: '🗺️', category: 'learning', repeatable: true },
  { code: 'sentence-crafter', title: 'Sentence Crafter', description: 'Used multiple sentences to develop an idea.', icon: '✍️', category: 'writing', repeatable: true },
  { code: 'character-builder', title: 'Character Builder', description: 'Added a character emotion, goal, or motivation.', icon: '🎭', category: 'storytelling', repeatable: true },
  { code: 'plot-mover', title: 'Plot Mover', description: 'Used multiple action words to move the story forward.', icon: '🚀', category: 'storytelling', repeatable: true },
  { code: 'world-builder', title: 'World Builder', description: 'Added multiple setting or world details.', icon: '🌍', category: 'storytelling', repeatable: true },
  { code: 'continuity-keeper', title: 'Continuity Keeper', description: 'Reused important details from the existing adventure.', icon: '🧵', category: 'storytelling', repeatable: true },
  { code: 'creative-risk-taker', title: 'Creative Risk-Taker', description: 'Used varied language in an ambitious story contribution.', icon: '🎲', category: 'storytelling', repeatable: true },
  { code: 'precise-planner', title: 'Precise Planner', description: 'Used sequencing language to organize events.', icon: '📋', category: 'writing', repeatable: true },
  { code: 'independent-reader', title: 'Independent Reader', description: 'Used a word that previously needed pronunciation help.', icon: '📖', category: 'learning', repeatable: true },
  { code: 'vocabulary-master', title: 'Vocabulary Master', description: 'Correctly reused a previously mastered spelling word.', icon: '🏆', category: 'learning', repeatable: true },
  { code: 'story-streak-3', title: 'Three-Scene Streak', description: 'Submitted three clean story ideas in a row.', icon: '🔥', category: 'milestone', repeatable: false },
  { code: 'story-streak-5', title: 'Five-Scene Streak', description: 'Submitted five clean story ideas in a row.', icon: '🔥', category: 'milestone', repeatable: false },
  { code: 'story-streak-10', title: 'Ten-Scene Streak', description: 'Submitted ten clean story ideas in a row.', icon: '🌟', category: 'milestone', repeatable: false },
  { code: 'chapter-builder-5', title: 'Chapter Builder', description: 'Completed five narrated scenes.', icon: '📚', category: 'milestone', repeatable: false },
  { code: 'chapter-builder-10', title: 'Adventure Builder', description: 'Completed ten narrated scenes.', icon: '🏰', category: 'milestone', repeatable: false },
  { code: 'chapter-builder-25', title: 'Epic Storyteller', description: 'Completed twenty-five narrated scenes.', icon: '👑', category: 'milestone', repeatable: false },
  { code: 'chapter-builder-50', title: 'Legendary Author', description: 'Completed fifty narrated scenes.', icon: '🐉', category: 'milestone', repeatable: false },
  { code: 'returning-author', title: 'Returning Author', description: 'Returned to continue an adventure after a week away.', icon: '🌅', category: 'milestone', repeatable: true },
  { code: 'growing-wordsmith', title: 'Growing Wordsmith', description: 'Raised deterministic writing complexity across recent ideas.', icon: '🌱', category: 'learning', repeatable: true },
  { code: 'word-explorer-5', title: 'Word Explorer', description: 'Opened five detailed word workshops.', icon: '🔍', category: 'milestone', repeatable: false },
  { code: 'word-explorer-15', title: 'Word Researcher', description: 'Opened fifteen detailed word workshops.', icon: '🔬', category: 'milestone', repeatable: false },
  { code: 'word-explorer-30', title: 'Word Scholar', description: 'Opened thirty detailed word workshops.', icon: '🎓', category: 'milestone', repeatable: false },
  { code: 'spelling-quiz-ace', title: 'Spelling Quiz Ace', description: 'Spelled a quiz word correctly on the first try.', icon: '🐝', category: 'learning', repeatable: true },
  { code: 'comprehension-quiz-ace', title: 'Story Quiz Ace', description: 'Answered a reading-comprehension question correctly on the first try.', icon: '💡', category: 'learning', repeatable: true },
]
