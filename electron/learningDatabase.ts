import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import type {
  AdventureMessage,
  AdventureSnapshot,
  ParentReport,
  SavedAdventureSummary,
} from '../src/shared/learning.js'
import {
  achievementCatalog,
  type AchievementAward,
  type AchievementSummary,
} from '../src/shared/achievements.js'
import {
  sceneSchema,
  type Scene,
  type SceneContent,
  type VocabularyWord,
} from '../src/shared/scene.js'
import type { QuizCategory } from '../src/shared/quiz.js'
import type {
  ParentCoachMessage,
  StudentProfile,
} from '../src/shared/studentProfile.js'
import {
  MAX_GRADE_LEVEL,
  MIN_GRADE_LEVEL,
} from '../src/shared/grade.js'
import type { ContentValidation } from './contentValidation.js'
import {
  chooseChallengeBand,
  type ChallengeBand,
} from './adaptationPolicy.js'
import {
  calculatePromptComplexity,
  evaluateAchievements,
  type AchievementContext,
} from './achievementEngine.js'

const nodeSqliteModule = 'node:sqlite'
const { DatabaseSync: SqliteDatabase } = await import(nodeSqliteModule)

export interface QuizSceneMaterial {
  messageId: number
  title: string
  narration: string
  vocabulary: VocabularyWord[]
  operatingGrade: number
}

export type StoredQuizAnswer =
  | {
      word: string
      practiceSentences: string[]
    }
  | {
      correctOptionId: string
    }

export interface StoredQuizSession {
  id: string
  adventureId: string
  promptOrdinal: number
  category: QuizCategory
  questionText: string
  answer: StoredQuizAnswer
  options: Array<{ id: string; text: string }>
  context: Record<string, unknown>
  status: 'pending' | 'completed' | 'skipped'
  gaveUp: boolean
  wrongAttempts: number
  guidedCompleted: number
  attempts: number
  createdAt: string
}

export class LearningDatabase {
  readonly #database: DatabaseSync
  readonly #databasePath: string
  readonly #imageDirectory: string

  get databasePath(): string {
    return this.#databasePath
  }

  constructor(userDataDirectory: string) {
    this.#imageDirectory = path.join(userDataDirectory, 'adventure-images')
    mkdirSync(this.#imageDirectory, { recursive: true })
    this.#databasePath = path.join(
      userDataDirectory,
      'spelling-adventure.db',
    )
    this.#database = new SqliteDatabase(this.#databasePath)
    this.#database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS idea_analyses (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        original_idea TEXT NOT NULL,
        normalized_idea TEXT NOT NULL,
        estimated_grade INTEGER NOT NULL,
        complexity_score INTEGER NOT NULL,
        strengths_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS spelling_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        analysis_id TEXT NOT NULL REFERENCES idea_analyses(id),
        word_id TEXT NOT NULL,
        submitted_value TEXT,
        intended_word TEXT NOT NULL,
        attempt_number INTEGER NOT NULL,
        method TEXT NOT NULL CHECK (method IN ('typed', 'spoken')),
        correct INTEGER NOT NULL CHECK (correct IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS learning_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS adventures (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        title TEXT NOT NULL,
        grade_level REAL NOT NULL,
        copilot_session_id TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS adventure_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('student', 'narrator')),
        content TEXT NOT NULL,
        scene_json TEXT,
        image_path TEXT,
        image_mime_type TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS analytics_state (
        student_id TEXT PRIMARY KEY,
        reset_at TEXT NOT NULL DEFAULT '1970-01-01 00:00:00'
      );

      CREATE TABLE IF NOT EXISTS word_exposures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        message_id INTEGER NOT NULL REFERENCES adventure_messages(id) ON DELETE CASCADE,
        word TEXT NOT NULL,
        canonical_word TEXT NOT NULL,
        complexity_score REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS word_interactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        adventure_id TEXT,
        exposure_id INTEGER REFERENCES word_exposures(id) ON DELETE SET NULL,
        word TEXT NOT NULL,
        canonical_word TEXT NOT NULL,
        complexity_score REAL,
        interaction_type TEXT NOT NULL CHECK (
          interaction_type IN ('pronounced', 'workshop-opened')
        ),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS content_validations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        target_grade REAL NOT NULL,
        measured_grade REAL NOT NULL,
        word_count INTEGER NOT NULL,
        paragraph_count INTEGER,
        average_sentence_length REAL NOT NULL,
        average_vocabulary_complexity REAL NOT NULL,
        rubric_estimated_grade REAL NOT NULL,
        rubric_scores_json TEXT NOT NULL,
        revision_attempt INTEGER NOT NULL,
        passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
        reasons_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS passage_feedback (
        message_id INTEGER PRIMARY KEY
          REFERENCES adventure_messages(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL
          REFERENCES adventures(id) ON DELETE CASCADE,
        feedback TEXT NOT NULL CHECK (feedback IN ('too_easy', 'too_hard')),
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        applied_at TEXT
      );

      CREATE TABLE IF NOT EXISTS feedback_control (
        student_id TEXT PRIMARY KEY,
        hidden_remaining INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS quiz_sessions (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        prompt_ordinal INTEGER NOT NULL,
        category TEXT NOT NULL CHECK (
          category IN ('spelling', 'reading-comprehension')
        ),
        question_text TEXT NOT NULL,
        answer_json TEXT NOT NULL,
        options_json TEXT NOT NULL DEFAULT '[]',
        context_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (
          status IN ('pending', 'completed', 'skipped')
        ),
        gave_up INTEGER NOT NULL DEFAULT 0 CHECK (gave_up IN (0, 1)),
        wrong_attempts INTEGER NOT NULL DEFAULT 0,
        guided_completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        completed_at TEXT,
        skipped_at TEXT,
        UNIQUE(adventure_id, prompt_ordinal)
      );

      CREATE TABLE IF NOT EXISTS quiz_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        quiz_id TEXT NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
        action TEXT NOT NULL CHECK (
          action IN ('listen', 'answer', 'give-up', 'guided', 'skip')
        ),
        submitted_value TEXT,
        selected_option_id TEXT,
        attempt_number INTEGER NOT NULL,
        correct INTEGER CHECK (correct IS NULL OR correct IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS achievement_prompt_events (
        analysis_id TEXT PRIMARY KEY REFERENCES idea_analyses(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        clean INTEGER NOT NULL CHECK (clean IN (0, 1)),
        complexity_score REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS achievement_awards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        analysis_id TEXT NOT NULL REFERENCES idea_analyses(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        awarded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(analysis_id, code)
      );

      CREATE TABLE IF NOT EXISTS quiz_achievement_awards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        adventure_id TEXT NOT NULL REFERENCES adventures(id) ON DELETE CASCADE,
        quiz_id TEXT NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        awarded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(quiz_id, code)
      );

      CREATE TABLE IF NOT EXISTS parent_coach_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        proposal_json TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_spelling_attempts_analysis
        ON spelling_attempts(analysis_id);
      CREATE INDEX IF NOT EXISTS idx_learning_events_student
        ON learning_events(student_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_adventure_messages_adventure
        ON adventure_messages(adventure_id, id);
      CREATE INDEX IF NOT EXISTS idx_word_exposures_student_time
        ON word_exposures(student_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_word_interactions_student_time
        ON word_interactions(student_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_content_validations_adventure
        ON content_validations(adventure_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_passage_feedback_adventure
        ON passage_feedback(adventure_id, message_id);
      CREATE INDEX IF NOT EXISTS idx_achievement_awards_student
        ON achievement_awards(student_id, awarded_at);
      CREATE INDEX IF NOT EXISTS idx_quiz_sessions_adventure
        ON quiz_sessions(adventure_id, prompt_ordinal);
      CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz
        ON quiz_attempts(quiz_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_quiz_achievement_awards_student
        ON quiz_achievement_awards(student_id, awarded_at);
      CREATE INDEX IF NOT EXISTS idx_parent_coach_messages_student
        ON parent_coach_messages(student_id, created_at);
      INSERT OR IGNORE INTO analytics_state (student_id)
        VALUES ('local-student');
      INSERT OR IGNORE INTO feedback_control (student_id)
        VALUES ('local-student');
    `)
    this.#ensureColumn('adventures', 'archived_at', 'TEXT')
    this.#ensureColumn('idea_analyses', 'adventure_id', 'TEXT')
    this.#ensureColumn('idea_analyses', 'scene_idea', 'TEXT')
    this.#ensureColumn('content_validations', 'paragraph_count', 'INTEGER')
    this.#ensureColumn(
      'adventure_messages',
      'feedback_visible',
      'INTEGER',
    )
  }

  #ensureColumn(table: string, column: string, definition: string): void {
    const columns = this.#database
      .prepare(`PRAGMA table_info(${table})`)
      .all() as Array<{ name: string }>
    if (!columns.some((candidate) => candidate.name === column)) {
      this.#database.exec(
        `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
      )
    }
  }

  createAdventure(gradeLevel: number): AdventureSnapshot {
    const id = randomUUID()
    this.#database
      .prepare(`
        INSERT INTO adventures (id, student_id, title, grade_level)
        VALUES (?, 'local-student', 'New Adventure', ?)
      `)
      .run(id, gradeLevel)
    return {
      id,
      title: 'New Adventure',
      gradeLevel,
      messages: [],
    }
  }

  listAdventures(): SavedAdventureSummary[] {
    const rows = this.#database
      .prepare(`
        SELECT
          a.id,
          a.title,
          a.grade_level,
          a.created_at,
          a.updated_at,
          a.archived_at,
          SUM(CASE WHEN m.role = 'narrator' THEN 1 ELSE 0 END) AS scene_count
        FROM adventures a
        LEFT JOIN adventure_messages m ON m.adventure_id = a.id
        WHERE a.student_id = 'local-student'
        GROUP BY a.id
        ORDER BY (a.archived_at IS NOT NULL), a.updated_at DESC
      `)
      .all() as Array<{
      id: string
      title: string
      grade_level: number
      created_at: string
      updated_at: string
      archived_at: string | null
      scene_count: number
    }>

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      gradeLevel: row.grade_level,
      sceneCount: row.scene_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      archivedAt: row.archived_at,
    }))
  }

  loadAdventure(adventureId: string): AdventureSnapshot {
    const adventure = this.#database
      .prepare(`
        SELECT id, title, grade_level
        FROM adventures
        WHERE id = ? AND student_id = 'local-student' AND archived_at IS NULL
      `)
      .get(adventureId) as
      | { id: string; title: string; grade_level: number }
      | undefined
    if (!adventure) throw new Error('Saved adventure not found.')

    const rows = this.#database
      .prepare(`
        SELECT m.id, m.role, m.content, m.scene_json, m.image_path,
               m.image_mime_type, m.feedback_visible, m.created_at,
               f.feedback difficulty_feedback
        FROM adventure_messages m
        LEFT JOIN passage_feedback f ON f.message_id = m.id
        WHERE m.adventure_id = ?
        ORDER BY m.id
      `)
      .all(adventureId) as Array<{
      id: number
      role: 'student' | 'narrator'
      content: string
      scene_json: string | null
      image_path: string | null
      image_mime_type: string | null
      feedback_visible: number | null
      difficulty_feedback: 'too_easy' | 'too_hard' | null
      created_at: string
    }>
    const messages: AdventureMessage[] = rows.map((row) => {
      let scene: Scene | undefined
      if (row.scene_json) {
        const sceneContent = sceneSchema.parse(JSON.parse(row.scene_json))
        const imageDataUrl =
          row.image_path &&
          row.image_mime_type &&
          existsSync(row.image_path)
            ? `data:${row.image_mime_type};base64,${readFileSync(row.image_path).toString('base64')}`
            : null
        scene = {
          ...sceneContent,
          imageDataUrl,
          messageId: row.id,
          difficultyFeedback: row.difficulty_feedback,
          feedbackVisible: row.feedback_visible !== 0,
        }
      }

      return {
        id: row.id,
        role: row.role,
        content: row.content,
        scene,
        createdAt: row.created_at,
      }
    })

    return {
      id: adventure.id,
      title: adventure.title,
      gradeLevel: adventure.grade_level,
      messages,
      currentScene: [...messages].reverse().find((message) => message.scene)?.scene,
    }
  }

  archiveAdventure(adventureId: string): void {
    const result = this.#database
      .prepare(`
        UPDATE adventures
        SET archived_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND student_id = 'local-student' AND archived_at IS NULL
      `)
      .run(adventureId)
    if (result.changes === 0) {
      throw new Error('Adventure is already archived or was not found.')
    }
    this.recordEvent('adventure_archived', { adventureId })
  }

  resetAnalytics(): string {
    this.#database
      .prepare(`
        UPDATE analytics_state
        SET reset_at = strftime('%Y-%m-%d %H:%M:%f', 'now')
        WHERE student_id = 'local-student'
      `)
      .run()
    const row = this.#database
      .prepare(`
        SELECT reset_at
        FROM analytics_state
        WHERE student_id = 'local-student'
      `)
      .get() as { reset_at: string }
    return row.reset_at
  }

  getAdventureRuntime(adventureId: string): {
    copilotSessionId: string | null
    context: string
  } {
    const adventure = this.#database
      .prepare(`
        SELECT copilot_session_id
        FROM adventures
        WHERE id = ? AND student_id = 'local-student' AND archived_at IS NULL
      `)
      .get(adventureId) as { copilot_session_id: string | null } | undefined
    if (!adventure) throw new Error('Saved adventure not found.')

    const rows = this.#database
      .prepare(`
        SELECT role, content
        FROM adventure_messages
        WHERE adventure_id = ?
        ORDER BY id DESC
        LIMIT 30
      `)
      .all(adventureId) as Array<{
      role: 'student' | 'narrator'
      content: string
    }>
    const context = rows
      .reverse()
      .map((row) => `${row.role === 'student' ? 'Student' : 'Narrator'}: ${row.content}`)
      .join('\n')
    return {
      copilotSessionId: adventure.copilot_session_id,
      context,
    }
  }

  countAdventureScenes(adventureId: string): number {
    const row = this.#database
      .prepare(`
        SELECT COUNT(*) count
        FROM adventure_messages m
        JOIN adventures a ON a.id = m.adventure_id
        WHERE m.adventure_id = ? AND m.role = 'narrator'
          AND a.student_id = 'local-student'
          AND a.archived_at IS NULL
      `)
      .get(adventureId) as { count: number }
    return row.count
  }

  getRecentQuizScenes(
    adventureId: string,
    limit = 4,
  ): QuizSceneMaterial[] {
    const rows = this.#database
      .prepare(`
        SELECT m.id, m.scene_json
        FROM adventure_messages m
        JOIN adventures a ON a.id = m.adventure_id
        WHERE m.adventure_id = ? AND m.role = 'narrator'
          AND m.scene_json IS NOT NULL
          AND a.student_id = 'local-student'
          AND a.archived_at IS NULL
        ORDER BY m.id DESC
        LIMIT ?
      `)
      .all(adventureId, limit) as Array<{
      id: number
      scene_json: string
    }>
    return rows.reverse().map((row) => {
      const scene = sceneSchema.parse(JSON.parse(row.scene_json))
      return {
        messageId: row.id,
        title: scene.title,
        narration: scene.narration,
        vocabulary: scene.vocabulary,
        operatingGrade: scene.readingLevel?.operatingGrade ?? 4,
      }
    })
  }

  getQuizForPrompt(
    adventureId: string,
    promptOrdinal: number,
  ): StoredQuizSession | undefined {
    const row = this.#database
      .prepare(`
        SELECT q.*,
               (
                 SELECT COUNT(*)
                 FROM quiz_attempts qa
                 WHERE qa.quiz_id = q.id AND qa.action = 'answer'
               ) attempts
        FROM quiz_sessions q
        JOIN adventures a ON a.id = q.adventure_id
        WHERE q.adventure_id = ? AND q.prompt_ordinal = ?
          AND q.student_id = 'local-student'
          AND a.archived_at IS NULL
      `)
      .get(adventureId, promptOrdinal)
    return row ? this.#mapQuizSession(row) : undefined
  }

  getQuiz(
    quizId: string,
    adventureId: string,
  ): StoredQuizSession {
    const row = this.#database
      .prepare(`
        SELECT q.*,
               (
                 SELECT COUNT(*)
                 FROM quiz_attempts qa
                 WHERE qa.quiz_id = q.id AND qa.action = 'answer'
               ) attempts
        FROM quiz_sessions q
        JOIN adventures a ON a.id = q.adventure_id
        WHERE q.id = ? AND q.adventure_id = ?
          AND q.student_id = 'local-student'
          AND a.archived_at IS NULL
      `)
      .get(quizId, adventureId)
    if (!row) throw new Error('This quiz is no longer available.')
    return this.#mapQuizSession(row)
  }

  createQuiz(input: {
    adventureId: string
    promptOrdinal: number
    category: QuizCategory
    questionText: string
    answer: StoredQuizAnswer
    options?: Array<{ id: string; text: string }>
    context: Record<string, unknown>
  }): StoredQuizSession {
    const id = randomUUID()
    this.#database
      .prepare(`
        INSERT INTO quiz_sessions (
          id, student_id, adventure_id, prompt_ordinal, category,
          question_text, answer_json, options_json, context_json
        ) VALUES (?, 'local-student', ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.adventureId,
        input.promptOrdinal,
        input.category,
        input.questionText,
        JSON.stringify(input.answer),
        JSON.stringify(input.options ?? []),
        JSON.stringify(input.context),
      )
    this.recordEvent('quiz_presented', {
      quizId: id,
      adventureId: input.adventureId,
      promptOrdinal: input.promptOrdinal,
      category: input.category,
      question: input.questionText,
      options: input.options ?? [],
      answer: input.answer,
      context: input.context,
    })
    return this.getQuiz(id, input.adventureId)
  }

  recordQuizAttempt(input: {
    quizId: string
    action: 'listen' | 'answer' | 'give-up' | 'guided' | 'skip'
    submittedValue?: string
    selectedOptionId?: string
    correct?: boolean
  }): number {
    const row = this.#database
      .prepare(`
        SELECT COUNT(*) count
        FROM quiz_attempts
        WHERE quiz_id = ? AND action = ?
      `)
      .get(input.quizId, input.action) as { count: number }
    const attemptNumber = row.count + 1
    this.#database
      .prepare(`
        INSERT INTO quiz_attempts (
          quiz_id, action, submitted_value, selected_option_id,
          attempt_number, correct
        ) VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.quizId,
        input.action,
        input.submittedValue ?? null,
        input.selectedOptionId ?? null,
        attemptNumber,
        input.correct === undefined ? null : input.correct ? 1 : 0,
      )
    this.recordEvent('quiz_attempted', {
      quizId: input.quizId,
      action: input.action,
      submittedValue: input.submittedValue,
      selectedOptionId: input.selectedOptionId,
      attemptNumber,
      correct: input.correct,
    })
    return attemptNumber
  }

  incrementQuizWrongAttempts(quizId: string): void {
    this.#database
      .prepare(`
        UPDATE quiz_sessions
        SET wrong_attempts = wrong_attempts + 1
        WHERE id = ? AND status = 'pending'
      `)
      .run(quizId)
  }

  markQuizGaveUp(quizId: string): void {
    this.#database
      .prepare(`
        UPDATE quiz_sessions
        SET gave_up = 1
        WHERE id = ? AND status = 'pending'
      `)
      .run(quizId)
  }

  setQuizGuidedCompleted(quizId: string, completed: number): void {
    this.#database
      .prepare(`
        UPDATE quiz_sessions
        SET guided_completed = ?
        WHERE id = ? AND status = 'pending'
      `)
      .run(completed, quizId)
  }

  completeQuiz(quizId: string): void {
    this.#database
      .prepare(`
        UPDATE quiz_sessions
        SET status = 'completed', completed_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
      `)
      .run(quizId)
    this.recordEvent('quiz_completed', { quizId })
  }

  skipQuiz(quizId: string): void {
    this.#database
      .prepare(`
        UPDATE quiz_sessions
        SET status = 'skipped', skipped_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
      `)
      .run(quizId)
    this.recordEvent('quiz_skipped', { quizId })
  }

  #mapQuizSession(row: unknown): StoredQuizSession {
    const quiz = row as {
      id: string
      adventure_id: string
      prompt_ordinal: number
      category: QuizCategory
      question_text: string
      answer_json: string
      options_json: string
      context_json: string
      status: StoredQuizSession['status']
      gave_up: number
      wrong_attempts: number
      guided_completed: number
      attempts: number
      created_at: string
    }
    return {
      id: quiz.id,
      adventureId: quiz.adventure_id,
      promptOrdinal: quiz.prompt_ordinal,
      category: quiz.category,
      questionText: quiz.question_text,
      answer: JSON.parse(quiz.answer_json) as StoredQuizAnswer,
      options: JSON.parse(quiz.options_json) as Array<{
        id: string
        text: string
      }>,
      context: JSON.parse(quiz.context_json) as Record<string, unknown>,
      status: quiz.status,
      gaveUp: quiz.gave_up === 1,
      wrongAttempts: quiz.wrong_attempts,
      guidedCompleted: quiz.guided_completed,
      attempts: quiz.attempts,
      createdAt: quiz.created_at,
    }
  }

  setAdventureSessionId(adventureId: string, sessionId: string): void {
    this.#database
      .prepare(`
        UPDATE adventures
        SET copilot_session_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND student_id = 'local-student'
      `)
      .run(sessionId, adventureId)
  }

  #shouldShowPassageFeedback(adventureId: string): boolean {
    const control = this.#database
      .prepare(`
        SELECT hidden_remaining
        FROM feedback_control
        WHERE student_id = 'local-student'
      `)
      .get() as { hidden_remaining: number }
    if (control.hidden_remaining > 0) {
      this.#database
        .prepare(`
          UPDATE feedback_control
          SET hidden_remaining = hidden_remaining - 1
          WHERE student_id = 'local-student'
        `)
        .run()
      return false
    }

    const recent = this.#database
      .prepare(`
        SELECT f.feedback
        FROM adventure_messages m
        LEFT JOIN passage_feedback f ON f.message_id = m.id
        WHERE m.adventure_id = ? AND m.role = 'narrator'
        ORDER BY m.id DESC
        LIMIT 6
      `)
      .all(adventureId) as Array<{ feedback: string | null }>
    if (
      recent.length === 6 &&
      recent.every((message) => message.feedback !== null)
    ) {
      this.#database
        .prepare(`
          UPDATE feedback_control
          SET hidden_remaining = 2
          WHERE student_id = 'local-student'
        `)
        .run()
      return false
    }
    return true
  }

  saveAdventureTurn(
    adventureId: string,
    studentMessage: string,
    scene: Scene,
  ): { messageId: number; feedbackVisible: boolean } {
    const sceneId = randomUUID()
    let imagePath: string | null = null
    let imageMimeType: string | null = null
    if (scene.imageDataUrl) {
      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(
        scene.imageDataUrl,
      )
      if (!match) throw new Error('Generated scene image is invalid.')
      imageMimeType = match[1]
      const extension = imageMimeType === 'image/jpeg' ? 'jpg' : 'png'
      imagePath = path.join(this.#imageDirectory, `${sceneId}.${extension}`)
      writeFileSync(imagePath, Buffer.from(match[2], 'base64'))
    }
    const {
      imageDataUrl: _imageDataUrl,
      messageId: _messageId,
      difficultyFeedback: _difficultyFeedback,
      feedbackVisible: _feedbackVisible,
      ...sceneContent
    } = scene

    const existingScenes = this.#database
      .prepare(`
        SELECT COUNT(*) AS count
        FROM adventure_messages
        WHERE adventure_id = ? AND role = 'narrator'
      `)
      .get(adventureId) as { count: number }
    this.#database.exec('BEGIN IMMEDIATE')
    try {
      const feedbackVisible =
        this.#shouldShowPassageFeedback(adventureId)
      this.#database
        .prepare(`
          INSERT INTO adventure_messages (adventure_id, role, content)
          VALUES (?, 'student', ?)
        `)
        .run(adventureId, studentMessage)
      const result = this.#database
        .prepare(`
          INSERT INTO adventure_messages (
            adventure_id, role, content, scene_json, image_path,
            image_mime_type, feedback_visible
          ) VALUES (?, 'narrator', ?, ?, ?, ?, ?)
        `)
        .run(
          adventureId,
          scene.narration,
          JSON.stringify(sceneContent),
          imagePath,
          imageMimeType,
          feedbackVisible ? 1 : 0,
        )
      const narratorMessageId = Number(result.lastInsertRowid)
      const insertExposure = this.#database.prepare(`
        INSERT INTO word_exposures (
          student_id, adventure_id, message_id, word,
          canonical_word, complexity_score
        ) VALUES ('local-student', ?, ?, ?, ?, ?)
      `)
      for (const vocabulary of scene.vocabulary) {
        insertExposure.run(
          adventureId,
          narratorMessageId,
          vocabulary.word,
          (vocabulary.canonicalForm ?? vocabulary.word).toLocaleLowerCase(),
          vocabulary.complexityScore ??
            Math.min(10, Math.max(1, vocabulary.word.length / 2)),
        )
      }
      this.#database
        .prepare(`
          UPDATE adventures
          SET title = CASE WHEN ? = 0 THEN ? ELSE title END,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `)
        .run(existingScenes.count, scene.title, adventureId)
      this.#database.exec('COMMIT')
      return {
        messageId: narratorMessageId,
        feedbackVisible,
      }
    } catch (error) {
      this.#database.exec('ROLLBACK')
      if (imagePath && existsSync(imagePath)) unlinkSync(imagePath)
      throw error
    }
  }

  attachAdventureSceneImage(
    adventureId: string,
    messageId: number,
    imageDataUrl: string,
  ): void {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imageDataUrl)
    if (!match) throw new Error('Generated scene image is invalid.')
    const extension = match[1] === 'image/jpeg' ? 'jpg' : 'png'
    const imagePath = path.join(this.#imageDirectory, `${randomUUID()}.${extension}`)
    writeFileSync(imagePath, Buffer.from(match[2], 'base64'))
    const previous = this.#database
      .prepare(`
        SELECT image_path
        FROM adventure_messages
        WHERE id = ? AND adventure_id = ? AND role = 'narrator'
      `)
      .get(messageId, adventureId) as
      | { image_path: string | null }
      | undefined
    if (!previous) {
      unlinkSync(imagePath)
      throw new Error('Saved scene was not found.')
    }
    try {
      this.#database
        .prepare(`
          UPDATE adventure_messages
          SET image_path = ?, image_mime_type = ?
          WHERE id = ? AND adventure_id = ? AND role = 'narrator'
        `)
        .run(imagePath, match[1], messageId, adventureId)
      if (
        previous.image_path &&
        previous.image_path !== imagePath &&
        existsSync(previous.image_path)
      ) {
        unlinkSync(previous.image_path)
      }
    } catch (error) {
      unlinkSync(imagePath)
      throw error
    }
  }

  getSceneForImageRetry(messageId: number): {
    adventureId: string
    sceneContent: SceneContent
  } {
    const row = this.#database
      .prepare(`
        SELECT m.adventure_id, m.scene_json
        FROM adventure_messages m
        JOIN adventures a ON a.id = m.adventure_id
        WHERE m.id = ? AND m.role = 'narrator'
          AND a.student_id = 'local-student'
          AND a.archived_at IS NULL
      `)
      .get(messageId) as
      | { adventure_id: string; scene_json: string | null }
      | undefined
    if (!row?.scene_json) {
      throw new Error('This saved scene is not available for image recovery.')
    }
    return {
      adventureId: row.adventure_id,
      sceneContent: sceneSchema.parse(JSON.parse(row.scene_json)),
    }
  }

  recordIdeaAnalysis(input: {
    id: string
    adventureId: string
    originalIdea: string
    normalizedIdea: string
    sceneIdea: string
    estimatedGrade: number
    complexityScore: number
    strengths: string[]
  }): void {
    this.#database
      .prepare(`
        INSERT INTO idea_analyses (
          id, student_id, adventure_id, original_idea, normalized_idea,
          scene_idea, estimated_grade, complexity_score, strengths_json
        ) VALUES (?, 'local-student', ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.id,
        input.adventureId,
        input.originalIdea,
        input.normalizedIdea,
        input.sceneIdea,
        input.estimatedGrade,
        input.complexityScore,
        JSON.stringify(input.strengths),
      )

    this.recordEvent('idea_analyzed', {
      analysisId: input.id,
      estimatedGrade: input.estimatedGrade,
      complexityScore: input.complexityScore,
    })
  }

  recordSpellingAttempt(input: {
    analysisId: string
    wordId: string
    submittedValue?: string
    intendedWord: string
    attemptNumber: number
    method: 'typed' | 'spoken'
    correct: boolean
  }): void {
    this.#database
      .prepare(`
        INSERT INTO spelling_attempts (
          analysis_id, word_id, submitted_value, intended_word,
          attempt_number, method, correct
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.analysisId,
        input.wordId,
        input.submittedValue ?? null,
        input.intendedWord,
        input.attemptNumber,
        input.method,
        input.correct ? 1 : 0,
      )

    this.recordEvent('spelling_attempted', {
      analysisId: input.analysisId,
      wordId: input.wordId,
      attemptNumber: input.attemptNumber,
      method: input.method,
      correct: input.correct,
    })
  }

  getAchievementContext(adventureId: string): AchievementContext {
    const messages = this.#database
      .prepare(`
        SELECT content, created_at
        FROM adventure_messages
        WHERE adventure_id = ?
        ORDER BY id
      `)
      .all(adventureId) as Array<{
      content: string
      created_at: string
    }>
    const cleanRows = this.#database
      .prepare(`
        SELECT clean
        FROM achievement_prompt_events
        WHERE adventure_id = ?
        ORDER BY created_at DESC, rowid DESC
      `)
      .all(adventureId) as Array<{ clean: number }>
    let cleanStreakBefore = 0
    for (const row of cleanRows) {
      if (row.clean !== 1) break
      cleanStreakBefore += 1
    }
    const sceneCount = this.#database
      .prepare(`
        SELECT COUNT(*) count
        FROM adventure_messages
        WHERE adventure_id = ? AND role = 'narrator'
      `)
      .get(adventureId) as { count: number }
    const priorComplexityScores = this.#database
      .prepare(`
        SELECT complexity_score
        FROM achievement_prompt_events
        WHERE student_id = 'local-student' AND clean = 1
        ORDER BY created_at DESC
        LIMIT 6
      `)
      .all() as Array<{ complexity_score: number }>
    const assistedWords = this.#database
      .prepare(`
        SELECT DISTINCT canonical_word
        FROM word_interactions
        WHERE student_id = 'local-student'
      `)
      .all() as Array<{ canonical_word: string }>
    const masteredWords = this.#database
      .prepare(`
        SELECT DISTINCT intended_word
        FROM spelling_attempts
        WHERE correct = 1
      `)
      .all() as Array<{ intended_word: string }>
    const workshopCount = this.#database
      .prepare(`
        SELECT COUNT(*) count
        FROM word_interactions
        WHERE student_id = 'local-student'
          AND interaction_type = 'workshop-opened'
      `)
      .get() as { count: number }

    return {
      prompt: '',
      priorTranscript: messages.map((message) => message.content).join('\n'),
      cleanStreakBefore,
      sceneCountAfter: sceneCount.count + 1,
      previousMessageAt: messages.at(-1)?.created_at,
      priorComplexityScores: priorComplexityScores
        .reverse()
        .map((row) => row.complexity_score),
      assistedWords: assistedWords.map((row) => row.canonical_word),
      masteredWords: masteredWords.map((row) => row.intended_word),
      workshopCount: workshopCount.count,
    }
  }

  recordIneligibleAchievementPrompt(
    analysisId: string,
    adventureId: string,
    prompt: string,
  ): void {
    this.#database
      .prepare(`
        INSERT OR REPLACE INTO achievement_prompt_events (
          analysis_id, student_id, adventure_id, clean, complexity_score
        ) VALUES (?, 'local-student', ?, 0, ?)
      `)
      .run(analysisId, adventureId, calculatePromptComplexity(prompt))
  }

  awardCleanPromptAchievements(input: {
    analysisId: string
    adventureId: string
    prompt: string
    context: AchievementContext
  }): AchievementAward[] {
    const promptComplexity = calculatePromptComplexity(input.prompt)
    this.#database
      .prepare(`
        INSERT OR REPLACE INTO achievement_prompt_events (
          analysis_id, student_id, adventure_id, clean, complexity_score
        ) VALUES (?, 'local-student', ?, 1, ?)
      `)
      .run(input.analysisId, input.adventureId, promptComplexity)

    const codes = evaluateAchievements({
      ...input.context,
      prompt: input.prompt,
    })
    const awarded: AchievementAward[] = []
    for (const code of codes) {
      const definition = achievementCatalog.find(
        (achievement) => achievement.code === code,
      )
      if (!definition) continue
      if (!definition.repeatable) {
        const existing = this.#database
          .prepare(`
            SELECT 1
            FROM achievement_awards
            WHERE student_id = 'local-student' AND code = ?
            LIMIT 1
          `)
          .get(code)
        if (existing) continue
      }
      const result = this.#database
        .prepare(`
          INSERT OR IGNORE INTO achievement_awards (
            student_id, adventure_id, analysis_id, code, metadata_json
          ) VALUES ('local-student', ?, ?, ?, ?)
        `)
        .run(
          input.adventureId,
          input.analysisId,
          code,
          JSON.stringify({ promptComplexity }),
        )
      if (result.changes === 0) continue
      const aggregate = this.#database
        .prepare(`
          SELECT COUNT(*) total_count, MAX(awarded_at) awarded_at
          FROM achievement_awards
          WHERE student_id = 'local-student' AND code = ?
        `)
        .get(code) as { total_count: number; awarded_at: string }
      awarded.push({
        ...definition,
        awardedAt: aggregate.awarded_at,
        totalCount: aggregate.total_count,
      })
    }
    return awarded
  }

  awardQuizAchievement(input: {
    quizId: string
    adventureId: string
    code: string
    metadata: Record<string, unknown>
  }): AchievementAward[] {
    const definition = achievementCatalog.find(
      (achievement) => achievement.code === input.code,
    )
    if (!definition) return []
    const result = this.#database
      .prepare(`
        INSERT OR IGNORE INTO quiz_achievement_awards (
          student_id, adventure_id, quiz_id, code, metadata_json
        ) VALUES ('local-student', ?, ?, ?, ?)
      `)
      .run(
        input.adventureId,
        input.quizId,
        input.code,
        JSON.stringify(input.metadata),
      )
    if (result.changes === 0) return []
    const aggregate = this.#database
      .prepare(`
        SELECT COUNT(*) total_count, MAX(awarded_at) awarded_at
        FROM (
          SELECT awarded_at
          FROM achievement_awards
          WHERE student_id = 'local-student' AND code = ?
          UNION ALL
          SELECT awarded_at
          FROM quiz_achievement_awards
          WHERE student_id = 'local-student' AND code = ?
        )
      `)
      .get(input.code, input.code) as {
      total_count: number
      awarded_at: string
    }
    return [{
      ...definition,
      awardedAt: aggregate.awarded_at,
      totalCount: aggregate.total_count,
    }]
  }

  getAchievementSummaries(): AchievementSummary[] {
    const aggregates = new Map(
      (
        this.#database
          .prepare(`
            SELECT code, COUNT(*) total_count,
                   MIN(awarded_at) first_awarded_at,
                   MAX(awarded_at) last_awarded_at
            FROM (
              SELECT code, awarded_at
              FROM achievement_awards
              WHERE student_id = 'local-student'
              UNION ALL
              SELECT code, awarded_at
              FROM quiz_achievement_awards
              WHERE student_id = 'local-student'
            )
            GROUP BY code
          `)
          .all() as Array<{
          code: string
          total_count: number
          first_awarded_at: string
          last_awarded_at: string
        }>
      ).map((row) => [row.code, row]),
    )
    return achievementCatalog.map((definition) => {
      const aggregate = aggregates.get(definition.code)
      return {
        ...definition,
        totalCount: aggregate?.total_count ?? 0,
        firstAwardedAt: aggregate?.first_awarded_at ?? null,
        lastAwardedAt: aggregate?.last_awarded_at ?? null,
      }
    })
  }

  recordVocabularyInteraction(
    adventureId: string | undefined,
    word: string,
    action: 'pronounced' | 'workshop-opened',
  ): void {
    const exposure = adventureId
      ? (this.#database
          .prepare(`
            SELECT id, canonical_word, complexity_score
            FROM word_exposures
            WHERE adventure_id = ? AND lower(word) = lower(?)
            ORDER BY id DESC
            LIMIT 1
          `)
          .get(adventureId, word) as
          | {
              id: number
              canonical_word: string
              complexity_score: number
            }
          | undefined)
      : undefined
    this.#database
      .prepare(`
        INSERT INTO word_interactions (
          student_id, adventure_id, exposure_id, word,
          canonical_word, complexity_score, interaction_type
        ) VALUES ('local-student', ?, ?, ?, ?, ?, ?)
      `)
      .run(
        adventureId ?? null,
        exposure?.id ?? null,
        word,
        exposure?.canonical_word ?? word.toLocaleLowerCase(),
        exposure?.complexity_score ?? null,
        action,
      )
  }

  setPassageFeedback(
    messageId: number,
    feedback: 'too_easy' | 'too_hard',
  ): 'too_easy' | 'too_hard' | null {
    const message = this.#database
      .prepare(`
        SELECT m.adventure_id, m.feedback_visible, a.archived_at
        FROM adventure_messages m
        JOIN adventures a ON a.id = m.adventure_id
        WHERE m.id = ? AND m.role = 'narrator'
          AND a.student_id = 'local-student'
      `)
      .get(messageId) as
      | {
          adventure_id: string
          feedback_visible: number | null
          archived_at: string | null
        }
      | undefined
    if (!message || message.archived_at) {
      throw new Error('This passage is not available for feedback.')
    }
    if (message.feedback_visible === 0) {
      throw new Error('Feedback is temporarily paused for this passage.')
    }

    const current = this.#database
      .prepare(`
        SELECT feedback
        FROM passage_feedback
        WHERE message_id = ?
      `)
      .get(messageId) as { feedback: 'too_easy' | 'too_hard' } | undefined
    if (current?.feedback === feedback) {
      this.#database
        .prepare('DELETE FROM passage_feedback WHERE message_id = ?')
        .run(messageId)
      return null
    }

    this.#database
      .prepare(`
        INSERT INTO passage_feedback (
          message_id, student_id, adventure_id, feedback, updated_at, applied_at
        ) VALUES (?, 'local-student', ?, ?, CURRENT_TIMESTAMP, NULL)
        ON CONFLICT(message_id) DO UPDATE SET
          feedback = excluded.feedback,
          updated_at = CURRENT_TIMESTAMP,
          applied_at = NULL
      `)
      .run(messageId, message.adventure_id, feedback)
    return feedback
  }

  markPassageFeedbackApplied(messageId: number | undefined): void {
    if (messageId === undefined) return
    this.#database
      .prepare(`
        UPDATE passage_feedback
        SET applied_at = CURRENT_TIMESTAMP
        WHERE message_id = ?
      `)
      .run(messageId)
  }

  recordContentValidation(
    adventureId: string,
    validation: ContentValidation,
    revisionAttempt: number,
  ): void {
    this.#database
      .prepare(`
        INSERT INTO content_validations (
          student_id, adventure_id, target_grade, measured_grade,
          word_count, paragraph_count, average_sentence_length,
          average_vocabulary_complexity, rubric_estimated_grade,
          rubric_scores_json, revision_attempt, passed, reasons_json
        ) VALUES (
          'local-student', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        )
      `)
      .run(
        adventureId,
        validation.targetGrade,
        validation.metrics.fleschKincaidGrade,
        validation.metrics.wordCount,
        validation.metrics.paragraphCount,
        validation.metrics.averageSentenceLength,
        validation.metrics.averageVocabularyComplexity,
        validation.assessment.estimatedGrade,
        JSON.stringify({
          conceptualDepth: validation.assessment.conceptualDepth,
          vocabularyDemand: validation.assessment.vocabularyDemand,
          sentenceStructure: validation.assessment.sentenceStructure,
          figurativeLanguage: validation.assessment.figurativeLanguage,
          inferenceDemand: validation.assessment.inferenceDemand,
          storyFidelity: validation.assessment.storyFidelity,
          missingRequiredDetails:
            validation.assessment.missingRequiredDetails,
          ageAppropriate: validation.assessment.ageAppropriate,
        }),
        revisionAttempt,
        validation.passed ? 1 : 0,
        JSON.stringify(validation.reasons),
      )
  }

  recommendGrade(selectedGrade: number, adventureId?: string): number {
    return this.getAdaptiveProfile(selectedGrade, adventureId).targetGrade
  }

  getAdaptiveProfile(
    selectedGrade: number,
    adventureId?: string,
    challengePacing: StudentProfile['challengePacing'] = 'balanced',
    minimumOperatingGrade = MIN_GRADE_LEVEL,
  ): {
    suggestedGrade: number
    observedGrade: number
    operatingGrade: number
    targetGrade: number
    targetWordComplexity: number
    assistanceRate: number
    masteryRate: number
    reinforcementWords: string[]
    sceneOrdinal: number
    isStretchChallenge: boolean
    isSupportScene: boolean
    challengeBand: ChallengeBand
    stretchInterval: 4
    recentFeedback: 'too_easy' | 'too_hard' | null
    feedbackMessageId?: number
  } {
    const resetAt = this.#getAnalyticsResetAt()
    const gradeRows = this.#database
      .prepare(`
        SELECT estimated_grade
        FROM idea_analyses
        WHERE student_id = 'local-student' AND created_at >= ?
        ORDER BY created_at DESC
        LIMIT 12
      `)
      .all(resetAt) as Array<{ estimated_grade: number }>
    const average = (values: number[]): number | undefined =>
      values.length === 0
        ? undefined
        : values.reduce((total, value) => total + value, 0) / values.length
    const recentAverage = average(
      gradeRows.slice(0, 6).map((row) => row.estimated_grade),
    )
    const previousAverage = average(
      gradeRows.slice(6, 12).map((row) => row.estimated_grade),
    )
    const evidenceCount = this.#database
      .prepare(`
        SELECT COUNT(*) AS count
        FROM idea_analyses
        WHERE student_id = 'local-student' AND created_at >= ?
      `)
      .get(resetAt) as { count: number }
    const spellingRow = this.#database
      .prepare(`
        SELECT
          COUNT(DISTINCT intended_word) AS challenged,
          COUNT(DISTINCT CASE WHEN correct = 1 THEN intended_word END) AS mastered
        FROM spelling_attempts
        WHERE created_at >= ?
      `)
      .get(resetAt) as { challenged: number; mastered: number }
    const exposureRow = this.#database
      .prepare(`
        SELECT COUNT(*) AS count, AVG(complexity_score) AS average_complexity
        FROM (
          SELECT complexity_score
          FROM word_exposures
          WHERE student_id = 'local-student' AND created_at >= ?
          ORDER BY id DESC
          LIMIT 60
        )
      `)
      .get(resetAt) as {
      count: number
      average_complexity: number | null
    }
    const interactionRow = this.#database
      .prepare(`
        SELECT COUNT(*) AS count
        FROM word_interactions
        WHERE student_id = 'local-student' AND created_at >= ?
      `)
      .get(resetAt) as { count: number }
    const repeatedRows = this.#database
      .prepare(`
        SELECT canonical_word, COUNT(*) AS interactions
        FROM word_interactions
        WHERE student_id = 'local-student' AND created_at >= ?
        GROUP BY canonical_word
        HAVING COUNT(*) >= 2
        ORDER BY interactions DESC
        LIMIT 5
      `)
      .all(resetAt) as Array<{
      canonical_word: string
      interactions: number
    }>
    const sceneCount = this.#database
      .prepare(`
        SELECT COUNT(*) AS count
        FROM learning_events
        WHERE student_id = 'local-student'
          AND created_at >= ?
          AND event_type = 'scene_presented'
      `)
      .get(resetAt) as { count: number }
    const feedbackRow = adventureId
      ? (this.#database
          .prepare(`
            SELECT message_id, feedback
            FROM passage_feedback
            WHERE adventure_id = ? AND applied_at IS NULL
            ORDER BY message_id DESC
            LIMIT 1
          `)
          .get(adventureId) as
          | {
              message_id: number
              feedback: 'too_easy' | 'too_hard'
            }
          | undefined)
      : undefined
    const assistanceRate =
      exposureRow.count === 0
        ? 0
        : Math.min(1, interactionRow.count / exposureRow.count)
    const masteryRate =
      spellingRow.challenged === 0
        ? 1
        : spellingRow.mastered / spellingRow.challenged
    const suggestionWeight =
      evidenceCount.count === 0
        ? 1
        : evidenceCount.count === 1
          ? 0.6
          : evidenceCount.count === 2
            ? 0.4
            : evidenceCount.count < 6
              ? 0.15
              : 0
    const observedGrade = recentAverage ?? selectedGrade
    let operatingGrade =
      selectedGrade * suggestionWeight +
      observedGrade * (1 - suggestionWeight)

    if (
      previousAverage !== undefined &&
      observedGrade >= previousAverage + 0.35
    ) {
      operatingGrade += 0.25
    } else if (
      previousAverage !== undefined &&
      observedGrade <= previousAverage - 0.35
    ) {
      operatingGrade -= 0.25
    }
    if (assistanceRate > 0.4) operatingGrade -= 0.5
    if (exposureRow.count >= 20 && assistanceRate < 0.1) {
      operatingGrade += 0.25
    }
    if (spellingRow.challenged >= 2 && masteryRate < 0.6) {
      operatingGrade -= 0.25
    }
    if (challengePacing === 'supportive') {
      operatingGrade -= 0.25
    } else if (challengePacing === 'ambitious') {
      operatingGrade += 0.25
    }
    operatingGrade = Math.max(
      minimumOperatingGrade,
      Math.min(
        MAX_GRADE_LEVEL,
        Math.round(operatingGrade * 10) / 10,
      ),
    )

    const sceneOrdinal = sceneCount.count + 1
    const supportThreshold =
      challengePacing === 'supportive'
        ? 0.25
        : challengePacing === 'ambitious'
          ? 0.45
          : 0.35
    const masteryThreshold =
      challengePacing === 'supportive'
        ? 0.75
        : challengePacing === 'ambitious'
          ? 0.55
          : 0.65
    const declineThreshold =
      challengePacing === 'supportive'
        ? 0.35
        : challengePacing === 'ambitious'
          ? 0.65
          : 0.5
    const supportNeeded =
      assistanceRate > supportThreshold ||
      (spellingRow.challenged >= 2 && masteryRate < masteryThreshold) ||
      (previousAverage !== undefined &&
        observedGrade <= previousAverage - declineThreshold)
    const scheduledBand = chooseChallengeBand(sceneOrdinal, supportNeeded)
    const challengeBand: ChallengeBand =
      feedbackRow?.feedback === 'too_easy'
        ? 'stretch'
        : feedbackRow?.feedback === 'too_hard'
          ? 'support'
          : scheduledBand
    const isStretchChallenge = challengeBand === 'stretch'
    const isSupportScene = challengeBand === 'support'
    const baseTargetGrade = Math.max(
      Math.ceil(minimumOperatingGrade),
      Math.min(MAX_GRADE_LEVEL, Math.round(operatingGrade)),
    )
    const targetGrade = Math.min(
      MAX_GRADE_LEVEL,
      Math.max(
        Math.ceil(minimumOperatingGrade),
        baseTargetGrade +
          (isStretchChallenge ? 1 : isSupportScene ? -1 : 0),
      ),
    )
    const complexityAdjustment =
      (assistanceRate > 0.4 ? -0.5 : assistanceRate < 0.1 ? 0.25 : 0) +
      (isStretchChallenge ? 1 : isSupportScene ? -0.75 : 0)
    return {
      suggestedGrade: selectedGrade,
      observedGrade,
      operatingGrade,
      targetGrade,
      targetWordComplexity: Math.max(
        1,
        Math.min(
          10,
          (exposureRow.average_complexity ?? targetGrade + 1) +
            complexityAdjustment,
        ),
      ),
      assistanceRate,
      masteryRate,
      reinforcementWords: repeatedRows.map((row) => row.canonical_word),
      sceneOrdinal,
      isStretchChallenge,
      isSupportScene,
      challengeBand,
      stretchInterval: 4,
      recentFeedback: feedbackRow?.feedback ?? null,
      feedbackMessageId: feedbackRow?.message_id,
    }
  }

  #getAnalyticsResetAt(): string {
    const row = this.#database
      .prepare(`
        SELECT reset_at
        FROM analytics_state
        WHERE student_id = 'local-student'
      `)
      .get() as { reset_at: string }
    return row.reset_at
  }

  getParentReport(): ParentReport {
    const resetAt = this.#getAnalyticsResetAt()
    const ideas = this.#database
      .prepare(`
        SELECT
          COUNT(*) AS count,
          AVG(estimated_grade) AS average_grade,
          AVG(complexity_score) AS average_complexity
        FROM idea_analyses
        WHERE student_id = 'local-student' AND created_at >= ?
      `)
      .get(resetAt) as {
      count: number
      average_grade: number | null
      average_complexity: number | null
    }
    const spelling = this.#database
      .prepare(`
        SELECT
          COUNT(*) AS attempts,
          AVG(correct) AS accuracy,
          SUM(CASE WHEN method = 'spoken' THEN 1 ELSE 0 END) AS spoken_attempts
        FROM spelling_attempts
        WHERE created_at >= ?
      `)
      .get(resetAt) as {
      attempts: number
      accuracy: number | null
      spoken_attempts: number | null
    }
    const events = this.#database
      .prepare(`
        SELECT
          SUM(CASE WHEN event_type = 'scene_presented' THEN 1 ELSE 0 END) AS scenes,
          SUM(CASE WHEN event_type = 'vocabulary_pronounced' THEN 1 ELSE 0 END) AS pronunciations,
          SUM(CASE WHEN event_type = 'vocabulary_workshop-opened' THEN 1 ELSE 0 END) AS workshops
        FROM learning_events
        WHERE student_id = 'local-student' AND created_at >= ?
      `)
      .get(resetAt) as {
      scenes: number | null
      pronunciations: number | null
      workshops: number | null
    }
    const wordsNeedingPractice = this.#database
      .prepare(`
        SELECT
          intended_word AS word,
          COUNT(*) AS attempts,
          SUM(correct) AS correct_attempts
        FROM spelling_attempts
        WHERE created_at >= ?
        GROUP BY intended_word
        ORDER BY (COUNT(*) - SUM(correct)) DESC, COUNT(*) DESC, intended_word
        LIMIT 10
      `)
      .all(resetAt) as Array<{
      word: string
      attempts: number
      correct_attempts: number
    }>
    const activityByDay = this.#database
      .prepare(`
        SELECT
          substr(created_at, 1, 10) AS date,
          COUNT(*) AS ideas,
          AVG(estimated_grade) AS average_grade,
          AVG(complexity_score) AS average_complexity
        FROM idea_analyses
        WHERE student_id = 'local-student' AND created_at >= ?
        GROUP BY substr(created_at, 1, 10)
        ORDER BY date DESC
        LIMIT 14
      `)
      .all(resetAt) as Array<{
      date: string
      ideas: number
      average_grade: number
      average_complexity: number
    }>
    const pronunciationsByDay = this.#database
      .prepare(`
        SELECT
          substr(created_at, 1, 10) AS date,
          COUNT(*) AS requests,
          COUNT(DISTINCT canonical_word) AS unique_words
        FROM word_interactions
        WHERE student_id = 'local-student'
          AND interaction_type = 'pronounced'
          AND created_at >= ?
        GROUP BY substr(created_at, 1, 10)
        ORDER BY date
      `)
      .all(resetAt) as Array<{
      date: string
      requests: number
      unique_words: number
    }>
    const presentedComplexityByDay = this.#database
      .prepare(`
        SELECT
          substr(created_at, 1, 10) AS date,
          COUNT(*) AS words_presented,
          AVG(complexity_score) AS average_complexity
        FROM word_exposures
        WHERE student_id = 'local-student' AND created_at >= ?
        GROUP BY substr(created_at, 1, 10)
        ORDER BY date
      `)
      .all(resetAt) as Array<{
      date: string
      words_presented: number
      average_complexity: number
    }>
    const assistedComplexityByDay = this.#database
      .prepare(`
        SELECT
          substr(created_at, 1, 10) AS date,
          COUNT(*) AS interactions,
          AVG(complexity_score) AS average_complexity
        FROM word_interactions
        WHERE student_id = 'local-student' AND created_at >= ?
        GROUP BY substr(created_at, 1, 10)
        ORDER BY date
      `)
      .all(resetAt) as Array<{
      date: string
      interactions: number
      average_complexity: number | null
    }>
    const responseComplexityByDay = this.#database
      .prepare(`
        SELECT
          substr(created_at, 1, 10) AS date,
          COUNT(*) AS responses,
          AVG(complexity_score) AS average_complexity,
          AVG(estimated_grade) AS average_grade
        FROM idea_analyses
        WHERE student_id = 'local-student' AND created_at >= ?
        GROUP BY substr(created_at, 1, 10)
        ORDER BY date
      `)
      .all(resetAt) as Array<{
      date: string
      responses: number
      average_complexity: number
      average_grade: number
    }>
    const repeatedWords = this.#database
      .prepare(`
        SELECT
          canonical_word,
          GROUP_CONCAT(DISTINCT lower(word)) AS variants,
          SUM(CASE WHEN interaction_type = 'pronounced' THEN 1 ELSE 0 END) AS pronunciations,
          SUM(CASE WHEN interaction_type = 'workshop-opened' THEN 1 ELSE 0 END) AS workshops,
          COUNT(*) AS total_interactions,
          AVG(complexity_score) AS average_complexity
        FROM word_interactions
        WHERE student_id = 'local-student' AND created_at >= ?
        GROUP BY canonical_word
        HAVING COUNT(*) >= 2
        ORDER BY total_interactions DESC, canonical_word
        LIMIT 25
      `)
      .all(resetAt) as Array<{
      canonical_word: string
      variants: string
      pronunciations: number
      workshops: number
      total_interactions: number
      average_complexity: number | null
    }>

    return {
      generatedAt: new Date().toISOString(),
      analyticsSince: resetAt,
      ideasAnalyzed: ideas.count,
      scenesPresented: events.scenes ?? 0,
      averageEstimatedGrade: ideas.average_grade,
      averageComplexity: ideas.average_complexity,
      spellingAttempts: spelling.attempts,
      spellingAccuracy: spelling.accuracy,
      spokenAttempts: spelling.spoken_attempts ?? 0,
      wordsPronounced: events.pronunciations ?? 0,
      workshopsOpened: events.workshops ?? 0,
      wordsNeedingPractice: wordsNeedingPractice.map((row) => ({
        word: row.word,
        attempts: row.attempts,
        correctAttempts: row.correct_attempts,
      })),
      activityByDay: activityByDay.map((row) => ({
        date: row.date,
        ideas: row.ideas,
        averageGrade: row.average_grade,
        averageComplexity: row.average_complexity,
      })),
      pronunciationsByDay: pronunciationsByDay.map((row) => ({
        date: row.date,
        requests: row.requests,
        uniqueWords: row.unique_words,
      })),
      presentedComplexityByDay: presentedComplexityByDay.map((row) => ({
        date: row.date,
        wordsPresented: row.words_presented,
        averageComplexity: row.average_complexity,
      })),
      assistedComplexityByDay: assistedComplexityByDay.map((row) => ({
        date: row.date,
        interactions: row.interactions,
        averageComplexity: row.average_complexity,
      })),
      responseComplexityByDay: responseComplexityByDay.map((row) => ({
        date: row.date,
        responses: row.responses,
        averageComplexity: row.average_complexity,
        averageGrade: row.average_grade,
      })),
      repeatedWords: repeatedWords.map((row) => ({
        canonicalWord: row.canonical_word,
        variants: row.variants ? row.variants.split(',') : [],
        pronunciations: row.pronunciations,
        workshops: row.workshops,
        totalInteractions: row.total_interactions,
        averageComplexity: row.average_complexity,
      })),
    }
  }

  recordEvent(eventType: string, payload: Record<string, unknown>): void {
    this.#database
      .prepare(`
        INSERT INTO learning_events (student_id, event_type, payload_json)
        VALUES ('local-student', ?, ?)
      `)
      .run(eventType, JSON.stringify(payload))
  }

  getParentCoachMessages(limit = 100): ParentCoachMessage[] {
    const rows = this.#database
      .prepare(`
        SELECT id, role, content, proposal_json, created_at
        FROM (
          SELECT id, role, content, proposal_json, created_at
          FROM parent_coach_messages
          WHERE student_id = 'local-student'
          ORDER BY id DESC
          LIMIT ?
        )
        ORDER BY id
      `)
      .all(limit) as Array<{
      id: number
      role: 'user' | 'assistant'
      content: string
      proposal_json: string | null
      created_at: string
    }>
    return rows.map((row) => ({
      id: row.id,
      role: row.role,
      content: row.content,
      createdAt: row.created_at,
      proposal: row.proposal_json
        ? JSON.parse(row.proposal_json) as StudentProfile
        : undefined,
    }))
  }

  recordParentCoachMessage(input: {
    role: 'user' | 'assistant'
    content: string
    proposal?: StudentProfile
  }): ParentCoachMessage {
    const result = this.#database
      .prepare(`
        INSERT INTO parent_coach_messages (
          student_id, role, content, proposal_json
        ) VALUES ('local-student', ?, ?, ?)
      `)
      .run(
        input.role,
        input.content,
        input.proposal ? JSON.stringify(input.proposal) : null,
      )
    const row = this.#database
      .prepare(`
        SELECT id, role, content, proposal_json, created_at
        FROM parent_coach_messages
        WHERE id = ?
      `)
      .get(result.lastInsertRowid) as {
      id: number
      role: 'user' | 'assistant'
      content: string
      proposal_json: string | null
      created_at: string
    }
    return {
      id: row.id,
      role: row.role,
      content: row.content,
      createdAt: row.created_at,
      proposal: row.proposal_json
        ? JSON.parse(row.proposal_json) as StudentProfile
        : undefined,
    }
  }

  createConsistentBackup(destinationPath: string): void {
    rmSync(destinationPath, { force: true })
    const escapedPath = destinationPath.replace(/'/g, "''")
    this.#database.exec(`VACUUM INTO '${escapedPath}'`)
  }

  close(): void {
    this.#database.close()
  }
}
