import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const databasePath = process.argv[2]
const outputPath = process.argv[3]
const studentName = process.argv[4] ?? 'Student'

if (!databasePath || !outputPath) {
  throw new Error(
    'Usage: node scripts/generate-learning-report.mjs <database> <output> [student]',
  )
}

const database = new DatabaseSync(databasePath, { readOnly: true })
const one = (sql, ...parameters) =>
  database.prepare(sql).get(...parameters)
const all = (sql, ...parameters) =>
  database.prepare(sql).all(...parameters)
const average = (values) => {
  const usable = values.filter(
    (value) => value !== null && value !== undefined,
  )
  return usable.length
    ? usable.reduce((total, value) => total + Number(value), 0) /
        usable.length
    : null
}
const median = (values) => {
  const usable = values
    .filter((value) => value !== null && value !== undefined)
    .map(Number)
    .filter(Number.isFinite)
    .sort((left, right) => left - right)
  if (usable.length === 0) return null
  const middle = Math.floor(usable.length / 2)
  return usable.length % 2 === 0
    ? (usable[middle - 1] + usable[middle]) / 2
    : usable[middle]
}
const percentage = (count, total) =>
  total === 0 ? null : (Number(count) / Number(total)) * 100
const promptWordSet = (value) =>
  new Set(
    (
      String(value ?? '')
        .normalize('NFKC')
        .toLocaleLowerCase()
        .match(/\p{L}+(?:['’-]\p{L}+)*/gu) ?? []
    ).map((word) => word.replaceAll('’', "'")),
  )
const normalizePromptWord = (value) =>
  promptWordSet(value).values().next().value ?? ''
const independentReuseStopWords = new Set(['a', 'an', 'the'])
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000
const timestampToMilliseconds = (value) =>
  new Date(`${String(value).replace(' ', 'T')}Z`).getTime()
const fourHourBucket = (value) =>
  Math.floor(timestampToMilliseconds(value) / FOUR_HOURS_MS) *
  FOUR_HOURS_MS
const formatBucketLabel = (milliseconds) => {
  const start = new Date(milliseconds)
  const end = new Date(milliseconds + FOUR_HOURS_MS)
  const date = start.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
  const startTime = start.toLocaleTimeString(undefined, {
    hour: 'numeric',
  })
  const endTime = end.toLocaleTimeString(undefined, {
    hour: 'numeric',
  })
  return `${date} ${startTime}–${endTime}`
}
const analyticsSince =
  one(
    "SELECT reset_at FROM analytics_state WHERE student_id='local-student'",
  )?.reset_at ?? '1970-01-01 00:00:00'
const ideaColumns = new Set(
  all('PRAGMA table_info(idea_analyses)').map((column) => column.name),
)
const tables = new Set(
  all(
    "SELECT name FROM sqlite_master WHERE type='table'",
  ).map((table) => table.name),
)
const sceneIdeaSelection = ideaColumns.has('scene_idea')
  ? 'scene_idea'
  : 'NULL AS scene_idea'
const activitySources = [
  'SELECT MAX(updated_at) activity_at FROM adventures',
  'SELECT MAX(created_at) FROM adventure_messages',
  'SELECT MAX(created_at) FROM learning_events',
  'SELECT MAX(created_at) FROM idea_analyses',
  'SELECT MAX(created_at) FROM spelling_attempts',
  'SELECT MAX(created_at) FROM word_interactions',
]
if (tables.has('quiz_sessions')) {
  activitySources.push('SELECT MAX(created_at) FROM quiz_sessions')
}
if (tables.has('quiz_attempts')) {
  activitySources.push('SELECT MAX(created_at) FROM quiz_attempts')
}
const latestActivityAt =
  one(
    `SELECT MAX(activity_at) latest_activity
     FROM (${activitySources.join(' UNION ALL ')})`,
  )?.latest_activity ?? analyticsSince
const recentActivitySince =
  one(
    "SELECT datetime(?, '-24 hours') recent_activity_since",
    latestActivityAt,
  )?.recent_activity_since ?? analyticsSince

const responses = all(
  `SELECT id, adventure_id, original_idea, normalized_idea, ${sceneIdeaSelection},
          estimated_grade, complexity_score, strengths_json, created_at
   FROM idea_analyses
   WHERE created_at >= ?
   ORDER BY created_at, rowid`,
  analyticsSince,
).map((row, index) => ({
  ...row,
  sequence: index + 1,
  words: row.original_idea.trim().split(/\s+/u).filter(Boolean).length,
  strengths: JSON.parse(row.strengths_json),
}))

const scenes = all(
  `SELECT m.id, m.adventure_id, m.content, m.scene_json, m.created_at,
          a.title adventure_title, a.grade_level suggested_grade
   FROM adventure_messages m
   JOIN adventures a ON a.id = m.adventure_id
   WHERE m.role = 'narrator' AND m.created_at >= ?
   ORDER BY m.created_at, m.id`,
  analyticsSince,
).map((row, index) => {
  const scene = JSON.parse(row.scene_json)
  return {
    ...row,
    sequence: index + 1,
    title: scene.title,
    narration: scene.narration,
    readingLevel: scene.readingLevel,
    paragraphCount: scene.narration
      .split(/\n\s*\n/gu)
      .filter((paragraph) => paragraph.trim()).length,
  }
})

const validations = all(
  `SELECT target_grade, measured_grade, word_count, paragraph_count,
          average_sentence_length, average_vocabulary_complexity,
          rubric_estimated_grade, rubric_scores_json, revision_attempt,
          reasons_json, created_at
   FROM content_validations
   WHERE created_at >= ? AND passed = 1
   ORDER BY created_at, id`,
  analyticsSince,
).map((row) => ({
  ...row,
  rubric: JSON.parse(row.rubric_scores_json),
  reasons: JSON.parse(row.reasons_json),
}))

const _difficultyEvents = all(
  `SELECT created_at, payload_json
   FROM learning_events
   WHERE created_at >= ? AND event_type = 'difficulty_selected'
   ORDER BY created_at, id`,
  analyticsSince,
).map((row) => ({ ...row, payload: JSON.parse(row.payload_json) }))

const adaptiveEvents = all(
  `SELECT created_at, payload_json
   FROM learning_events
   WHERE created_at >= ? AND event_type = 'adaptive_target_selected'
   ORDER BY created_at, id`,
  analyticsSince,
).map((row) => ({ ...row, payload: JSON.parse(row.payload_json) }))

const exposureByMessage = new Map(
  all(
    `SELECT message_id, COUNT(*) exposures,
            COUNT(DISTINCT canonical_word) unique_words,
            AVG(complexity_score) average_complexity
     FROM word_exposures
     WHERE created_at >= ?
     GROUP BY message_id`,
    analyticsSince,
  ).map((row) => [row.message_id, row]),
)

const interactionByMessage = new Map(
  all(
    `SELECT e.message_id, COUNT(*) interactions,
            SUM(CASE WHEN i.interaction_type='pronounced' THEN 1 ELSE 0 END) pronunciations,
            SUM(CASE WHEN i.interaction_type='workshop-opened' THEN 1 ELSE 0 END) workshops,
            AVG(i.complexity_score) average_help_complexity
     FROM word_interactions i
     LEFT JOIN word_exposures e ON e.id = i.exposure_id
     WHERE i.created_at >= ? AND e.message_id IS NOT NULL
     GROUP BY e.message_id`,
    analyticsSince,
  ).map((row) => [row.message_id, row]),
)

const interactionEvents = all(
  `SELECT word, canonical_word, complexity_score, interaction_type, created_at
   FROM word_interactions
   WHERE created_at >= ?
   ORDER BY created_at, id`,
  analyticsSince,
)
const vocabularyExposureEvents = all(
  `SELECT e.word, e.canonical_word, e.complexity_score, e.created_at,
          json_extract(m.scene_json, '$.title') passage_title,
          m.content passage_text
   FROM word_exposures e
   JOIN adventure_messages m ON m.id = e.message_id
   WHERE e.created_at >= ?
   ORDER BY e.created_at, e.id`,
  analyticsSince,
).map((exposure) => ({
  ...exposure,
  canonicalWord: normalizePromptWord(exposure.canonical_word),
  observedWord: normalizePromptWord(exposure.word),
  createdAtMs: timestampToMilliseconds(exposure.created_at),
}))
const vocabularyExposuresByToken = new Map()
const firstVocabularyExposureByWord = new Map()
const vocabularyTokensByWord = new Map()
const vocabularyComplexitiesByToken = new Map()
for (const exposure of vocabularyExposureEvents) {
  for (const token of new Set([
    exposure.canonicalWord,
    exposure.observedWord,
  ])) {
    if (!token) continue
    const complexities = vocabularyComplexitiesByToken.get(token) ?? []
    complexities.push(Number(exposure.complexity_score))
    vocabularyComplexitiesByToken.set(token, complexities)
  }
  if (
    !exposure.canonicalWord ||
    independentReuseStopWords.has(exposure.canonicalWord)
  ) {
    continue
  }
  if (!firstVocabularyExposureByWord.has(exposure.canonicalWord)) {
    firstVocabularyExposureByWord.set(exposure.canonicalWord, exposure)
  }
  for (const token of new Set([
    exposure.canonicalWord,
    exposure.observedWord,
  ])) {
    if (!token) continue
    const wordTokens =
      vocabularyTokensByWord.get(exposure.canonicalWord) ?? new Set()
    wordTokens.add(token)
    vocabularyTokensByWord.set(exposure.canonicalWord, wordTokens)
    const tokenExposures = vocabularyExposuresByToken.get(token) ?? []
    tokenExposures.push(exposure)
    vocabularyExposuresByToken.set(token, tokenExposures)
  }
}

const responseWordsById = new Map(
  responses.map((response) => [
    response.id,
    promptWordSet(response.original_idea),
  ]),
)
const studentVocabularyBeforeExposure = new Set()
for (const [word, firstExposure] of firstVocabularyExposureByWord) {
  const matchingTokens = vocabularyTokensByWord.get(word) ?? new Set()
  const usedBeforeExposure = responses.some(
    (response) =>
      timestampToMilliseconds(response.created_at) <
        firstExposure.createdAtMs &&
      [...matchingTokens].some((token) =>
        responseWordsById.get(response.id).has(token),
      ),
  )
  if (usedBeforeExposure) studentVocabularyBeforeExposure.add(word)
}

for (const response of responses) {
  const responseCreatedAtMs = timestampToMilliseconds(response.created_at)
  const transfersByWord = new Map()
  for (const token of responseWordsById.get(response.id)) {
    for (const exposure of vocabularyExposuresByToken.get(token) ?? []) {
      if (
        exposure.createdAtMs >= responseCreatedAtMs ||
        studentVocabularyBeforeExposure.has(exposure.canonicalWord)
      ) {
        continue
      }
      const existing = transfersByWord.get(exposure.canonicalWord)
      if (!existing || exposure.createdAtMs > existing.createdAtMs) {
        transfersByWord.set(exposure.canonicalWord, exposure)
      }
    }
  }
  response.vocabularyTransfers = [...transfersByWord.values()].map(
    (exposure) => ({
      word: exposure.canonicalWord,
      complexity: Number(exposure.complexity_score),
    }),
  )
  response.vocabularyTransferCount = response.vocabularyTransfers.length
  response.vocabularyTransferComplexity = average(
    response.vocabularyTransfers.map((transfer) => transfer.complexity),
  )
}

const repeatedWords = all(
  `SELECT canonical_word,
          GROUP_CONCAT(DISTINCT lower(word)) variants,
          COUNT(*) interactions,
          SUM(CASE WHEN interaction_type='pronounced' THEN 1 ELSE 0 END) pronunciations,
          SUM(CASE WHEN interaction_type='workshop-opened' THEN 1 ELSE 0 END) workshops,
          AVG(complexity_score) average_complexity
   FROM word_interactions
   WHERE created_at >= ? AND created_at <= ?
   GROUP BY canonical_word
   ORDER BY interactions DESC, canonical_word`,
  recentActivitySince,
  latestActivityAt,
)

const spellingAttempts = all(
  `SELECT s.analysis_id, s.intended_word, s.submitted_value, s.attempt_number,
          s.method, s.correct, s.created_at
   FROM spelling_attempts s
   WHERE s.created_at >= ? AND s.created_at <= ?
   ORDER BY s.created_at, s.id`,
  recentActivitySince,
  latestActivityAt,
)
const spellingByAnalysis = new Map(
  all(
    `SELECT analysis_id,
            COUNT(DISTINCT word_id) spelling_challenges,
            SUM(CASE WHEN method='typed' AND correct=0 THEN 1 ELSE 0 END) failed_typed_attempts,
            COUNT(*) total_attempts
     FROM spelling_attempts
     WHERE created_at >= ?
     GROUP BY analysis_id`,
    analyticsSince,
  ).map((row) => [row.analysis_id, row]),
)

const spellingWords = all(
  `SELECT intended_word, COUNT(*) attempts, SUM(correct) correct_attempts,
          SUM(CASE WHEN method='spoken' THEN 1 ELSE 0 END) spoken_attempts,
          MIN(created_at) first_attempt, MAX(created_at) last_attempt
   FROM spelling_attempts
   WHERE created_at >= ? AND created_at <= ?
   GROUP BY intended_word
   ORDER BY attempts DESC, intended_word`,
  recentActivitySince,
  latestActivityAt,
)
const spellingChallengeEvents = all(
  `SELECT analysis_id, intended_word, MIN(created_at) challenged_at,
          COUNT(*) practice_attempts,
          SUM(CASE WHEN correct=1 THEN 1 ELSE 0 END) correct_practice_attempts
   FROM spelling_attempts
   WHERE created_at >= ?
   GROUP BY analysis_id, lower(intended_word)
   ORDER BY challenged_at, analysis_id`,
  analyticsSince,
)
const uniquePromptWords = new Set(
  responses.flatMap((response) => [
    ...responseWordsById.get(response.id),
  ]),
)
const respelledPromptWords = new Set(
  spellingChallengeEvents
    .map((challenge) => normalizePromptWord(challenge.intended_word))
    .filter(Boolean),
)
const uniquePromptWordComplexities = [...uniquePromptWords]
  .map((word) => median(vocabularyComplexitiesByToken.get(word) ?? []))
  .filter((value) => value !== null)
const vocabularyMasterySummary = {
  uniqueWords: uniquePromptWords.size,
  respelledWords: respelledPromptWords.size,
  medianComplexity: median(uniquePromptWordComplexities),
  scoredWords: uniquePromptWordComplexities.length,
}
const responseById = new Map(
  responses.map((response) => [response.id, response]),
)
const challengedWordsByAnalysis = new Map()
const spellingDevelopmentByWord = new Map()
for (const challenge of spellingChallengeEvents) {
  const word = normalizePromptWord(challenge.intended_word)
  const response = responseById.get(challenge.analysis_id)
  if (!word || independentReuseStopWords.has(word) || !response) continue

  const analysisWords =
    challengedWordsByAnalysis.get(challenge.analysis_id) ?? new Set()
  analysisWords.add(word)
  challengedWordsByAnalysis.set(challenge.analysis_id, analysisWords)

  const existing = spellingDevelopmentByWord.get(word)
  if (existing) {
    existing.practiceAttempts += Number(challenge.practice_attempts)
    existing.correctPracticeAttempts += Number(
      challenge.correct_practice_attempts,
    )
    continue
  }
  spellingDevelopmentByWord.set(word, {
    word,
    firstChallengeAt: challenge.challenged_at,
    firstChallengeSequence: response.sequence,
    firstChallengePrompt: response.original_idea,
    practiceAttempts: Number(challenge.practice_attempts),
    correctPracticeAttempts: Number(challenge.correct_practice_attempts),
    independentReuses: [],
  })
}

for (const response of responses) {
  const words = promptWordSet(response.original_idea)
  const challengedWords =
    challengedWordsByAnalysis.get(response.id) ?? new Set()
  for (const development of spellingDevelopmentByWord.values()) {
    if (
      response.sequence <= development.firstChallengeSequence ||
      !words.has(development.word) ||
      challengedWords.has(development.word)
    ) {
      continue
    }
    development.independentReuses.push({
      createdAt: response.created_at,
      prompt: response.original_idea,
    })
  }
}

const recentActivityStartMs = timestampToMilliseconds(recentActivitySince)
const latestActivityMs = timestampToMilliseconds(latestActivityAt)
const independentlyReusedWords = [...spellingDevelopmentByWord.values()]
  .map((development) => ({
    ...development,
    recentReuses: development.independentReuses.filter((reuse) => {
      const createdAt = timestampToMilliseconds(reuse.createdAt)
      return (
        createdAt >= recentActivityStartMs && createdAt <= latestActivityMs
      )
    }),
  }))
  .filter((development) => development.recentReuses.length > 0)
  .sort(
    (left, right) =>
      right.recentReuses.length - left.recentReuses.length ||
      left.word.localeCompare(right.word),
  )
const vocabularyMasteryByWord = new Map()
for (const response of responses) {
  for (const transfer of response.vocabularyTransfers) {
    const firstExposure = firstVocabularyExposureByWord.get(transfer.word)
    const development = vocabularyMasteryByWord.get(transfer.word) ?? {
      word: transfer.word,
      firstPresentedAt: firstExposure?.created_at,
      firstPresentedTitle: firstExposure?.passage_title,
      firstPresentedPassage: firstExposure?.passage_text,
      complexityScores: [],
      independentUses: [],
    }
    development.complexityScores.push(transfer.complexity)
    development.independentUses.push({
      createdAt: response.created_at,
      prompt: response.original_idea,
    })
    vocabularyMasteryByWord.set(transfer.word, development)
  }
}
const recentVocabularyMastery = [...vocabularyMasteryByWord.values()]
  .map((development) => {
    const firstIndependentUse = development.independentUses[0]
    const firstIndependentUseMs = timestampToMilliseconds(
      firstIndependentUse.createdAt,
    )
    return {
      ...development,
      averageComplexity: average(development.complexityScores),
      firstIndependentUse,
      helpBeforeFirstUse: interactionEvents.filter(
        (interaction) =>
          normalizePromptWord(interaction.canonical_word) ===
            development.word &&
          timestampToMilliseconds(interaction.created_at) <
            firstIndependentUseMs,
      ).length,
      recentUses: development.independentUses.filter((use) => {
        const createdAt = timestampToMilliseconds(use.createdAt)
        return (
          createdAt >= recentActivityStartMs &&
          createdAt <= latestActivityMs
        )
      }),
    }
  })
  .filter((development) => development.recentUses.length > 0)
  .sort(
    (left, right) =>
      right.recentUses.length - left.recentUses.length ||
      Number(right.averageComplexity) - Number(left.averageComplexity) ||
      left.word.localeCompare(right.word),
  )

const hasQuizAnalytics =
  tables.has('quiz_sessions') && tables.has('quiz_attempts')
const quizAttempts = hasQuizAnalytics
  ? all(
      `SELECT qa.quiz_id, qa.action, qa.submitted_value,
              qa.selected_option_id, qa.attempt_number, qa.correct,
              qa.created_at
       FROM quiz_attempts qa
       JOIN quiz_sessions q ON q.id = qa.quiz_id
       WHERE q.created_at >= ?
       ORDER BY qa.created_at, qa.id`,
      analyticsSince,
    )
  : []
const quizAttemptsByQuiz = new Map()
for (const attempt of quizAttempts) {
  const attempts = quizAttemptsByQuiz.get(attempt.quiz_id) ?? []
  attempts.push(attempt)
  quizAttemptsByQuiz.set(attempt.quiz_id, attempts)
}
const quizSessions = hasQuizAnalytics
  ? all(
      `SELECT id, prompt_ordinal, category, question_text, answer_json,
              options_json, status, gave_up, wrong_attempts,
              guided_completed, created_at, completed_at, skipped_at
       FROM quiz_sessions
       WHERE created_at >= ?
       ORDER BY created_at, id`,
      analyticsSince,
    ).map((quiz) => {
      const attempts = quizAttemptsByQuiz.get(quiz.id) ?? []
      const answerAttempts = attempts.filter(
        (attempt) => attempt.action === 'answer',
      )
      const answer = JSON.parse(quiz.answer_json)
      const options = JSON.parse(quiz.options_json)
      return {
        ...quiz,
        answer,
        options,
        attempts,
        answerAttempts,
        firstTryCorrect: answerAttempts[0]?.correct === 1,
        eventualCorrect: quiz.status === 'completed',
        skipped: quiz.status === 'skipped',
        gaveUp: quiz.gave_up === 1,
        listenCount: attempts.filter(
          (attempt) => attempt.action === 'listen',
        ).length,
        guidedAttempts: attempts.filter(
          (attempt) => attempt.action === 'guided',
        ),
      }
    })
  : []
const readingQuizzes = quizSessions.filter(
  (quiz) => quiz.category === 'reading-comprehension',
)
const spellingQuizzes = quizSessions.filter(
  (quiz) => quiz.category === 'spelling',
)
const quizWasRecentlyActive = (quiz) => {
  const activityTimes = [
    quiz.created_at,
    ...quiz.attempts.map((attempt) => attempt.created_at),
  ].map(timestampToMilliseconds)
  return activityTimes.some(
    (timestamp) =>
      timestamp >= recentActivityStartMs &&
      timestamp <= latestActivityMs,
  )
}
const recentReadingQuizzes = readingQuizzes.filter(quizWasRecentlyActive)
const recentSpellingQuizzes = spellingQuizzes.filter(quizWasRecentlyActive)
const readingQuizSummary = {
  total: readingQuizzes.length,
  firstTryCorrect: readingQuizzes.filter(
    (quiz) => quiz.firstTryCorrect,
  ).length,
  eventualCorrect: readingQuizzes.filter(
    (quiz) => quiz.eventualCorrect,
  ).length,
  skipped: readingQuizzes.filter((quiz) => quiz.skipped).length,
}
const spellingQuizSummary = {
  total: spellingQuizzes.length,
  firstTryCorrect: spellingQuizzes.filter(
    (quiz) => quiz.firstTryCorrect,
  ).length,
  completedWithoutGiveUp: spellingQuizzes.filter(
    (quiz) => quiz.eventualCorrect && !quiz.gaveUp,
  ).length,
  gaveUp: spellingQuizzes.filter((quiz) => quiz.gaveUp).length,
  averageAttempts: average(
    spellingQuizzes.map((quiz) => quiz.answerAttempts.length),
  ),
}
const quizBuckets = (quizzes) => [
  ...quizzes.reduce((buckets, quiz) => {
    const bucket = fourHourBucket(quiz.created_at)
    const existing = buckets.get(bucket) ?? []
    existing.push(quiz)
    buckets.set(bucket, existing)
    return buckets
  }, new Map()),
].map(([start, items]) => ({
  start,
  label: formatBucketLabel(start),
  quizzes: items.length,
  firstTryRate: percentage(
    items.filter((quiz) => quiz.firstTryCorrect).length,
    items.length,
  ),
  eventualCorrectRate: percentage(
    items.filter((quiz) => quiz.eventualCorrect).length,
    items.length,
  ),
  skippedRate: percentage(
    items.filter((quiz) => quiz.skipped).length,
    items.length,
  ),
  completedWithoutGiveUpRate: percentage(
    items.filter(
      (quiz) => quiz.eventualCorrect && !quiz.gaveUp,
    ).length,
    items.length,
  ),
  gaveUpRate: percentage(
    items.filter((quiz) => quiz.gaveUp).length,
    items.length,
  ),
}))
const readingQuizBuckets = quizBuckets(readingQuizzes)
const spellingQuizBuckets = quizBuckets(spellingQuizzes)

const passageFeedback = tables.has('passage_feedback')
  ? all(
      `SELECT f.message_id, f.feedback, f.updated_at, f.applied_at,
              json_extract(m.scene_json, '$.title') title,
              m.content passage_text,
              (
                SELECT student.content
                FROM adventure_messages student
                WHERE student.adventure_id = m.adventure_id
                  AND student.role = 'student'
                  AND student.id < m.id
                ORDER BY student.id DESC
                LIMIT 1
              ) student_prompt
       FROM passage_feedback f
       JOIN adventure_messages m ON m.id = f.message_id
       WHERE f.updated_at >= ?
       ORDER BY f.updated_at, f.message_id`,
      analyticsSince,
    )
  : []
const feedbackByMessage = new Map(
  passageFeedback.map((feedback) => [feedback.message_id, feedback.feedback]),
)
const exposureSummary = one(
  `SELECT COUNT(*) exposures, COUNT(DISTINCT canonical_word) unique_words,
          AVG(complexity_score) average_complexity
   FROM word_exposures WHERE created_at >= ?`,
  analyticsSince,
)
const interactionSummary = one(
  `SELECT COUNT(DISTINCT canonical_word) unique_words,
          SUM(CASE WHEN interaction_type='pronounced' THEN 1 ELSE 0 END) pronunciations,
          SUM(CASE WHEN interaction_type='workshop-opened' THEN 1 ELSE 0 END) workshops
   FROM word_interactions WHERE created_at >= ?`,
  analyticsSince,
)
for (let index = 0; index < scenes.length; index += 1) {
  scenes[index].validation = validations[index]
  scenes[index].adaptive = adaptiveEvents[index]?.payload
  scenes[index].exposure =
    exposureByMessage.get(scenes[index].id) ?? {
      exposures: 0,
      unique_words: 0,
      average_complexity: null,
    }
  scenes[index].interaction =
    interactionByMessage.get(scenes[index].id) ?? {
      interactions: 0,
      pronunciations: 0,
      workshops: 0,
      average_help_complexity: null,
    }
  scenes[index].feedback = feedbackByMessage.get(scenes[index].id) ?? null
  scenes[index].deliveredGrade =
    scenes[index].readingLevel?.operatingGrade ??
    average([
      scenes[index].validation?.measured_grade,
      scenes[index].validation?.rubric_estimated_grade,
    ])
}

for (const response of responses) {
  const spelling = spellingByAnalysis.get(response.id)
  response.spellingChallenges = spelling?.spelling_challenges ?? 0
  response.failedTypedAttempts = spelling?.failed_typed_attempts ?? 0
  response.totalSpellingAttempts = spelling?.total_attempts ?? 0
}

const passageBuckets = [
  ...scenes.reduce((buckets, scene) => {
    const bucket = fourHourBucket(scene.created_at)
    const existing = buckets.get(bucket) ?? []
    existing.push(scene)
    buckets.set(bucket, existing)
    return buckets
  }, new Map()),
].map(([start, items]) => {
  const tooEasy = items.filter(
    (item) => item.feedback === 'too_easy',
  ).length
  const tooHard = items.filter(
    (item) => item.feedback === 'too_hard',
  ).length
  const deliveredGrade = average(
    items.map((item) => item.deliveredGrade),
  )
  return {
    start,
    label: formatBucketLabel(start),
    scenes: items.length,
    deliveredGrade,
    tooEasy,
    tooHard,
  }
})

const responseBuckets = [
  ...responses.reduce((buckets, response) => {
    const bucket = fourHourBucket(response.created_at)
    const existing = buckets.get(bucket) ?? []
    existing.push(response)
    buckets.set(bucket, existing)
    return buckets
  }, new Map()),
].map(([start, items]) => {
  const observedWords = new Set(
    items.flatMap((item) => [...responseWordsById.get(item.id)]),
  )
  const observedComplexities = [...observedWords]
    .map((word) => median(vocabularyComplexitiesByToken.get(word) ?? []))
    .filter((value) => value !== null)
  return {
    start,
    label: formatBucketLabel(start),
    prompts: items.length,
    estimatedGrade: average(
      items.map((item) => item.estimated_grade),
    ),
    spellingChallenges: average(
      items.map((item) => item.spellingChallenges),
    ),
    spellingAttempts: average(
      items.map((item) => item.totalSpellingAttempts),
    ),
    vocabularyComplexity: average(
      items.flatMap((item) =>
        item.vocabularyTransfers.map((transfer) => transfer.complexity),
      ),
    ),
    vocabularyWords: average(
      items.map((item) => item.vocabularyTransferCount),
    ),
    observedVocabularyMedian: median(observedComplexities),
  }
})

const vocabularyBuckets = passageBuckets.map((bucket) => {
  const bucketStart = bucket.start
  const bucketEnd = bucketStart + FOUR_HOURS_MS
  const bucketScenes = scenes.filter((scene) => {
    const timestamp = timestampToMilliseconds(scene.created_at)
    return timestamp >= bucketStart && timestamp < bucketEnd
  })
  return {
    start: bucketStart,
    label: bucket.label,
    scenes: bucketScenes.length,
    averageComplexity: average(
      bucketScenes.map((scene) => scene.exposure.average_complexity),
    ),
    averageHelpInteractions:
      bucketScenes.length === 0
        ? 0
        : bucketScenes.reduce(
            (total, scene) =>
              total + Number(scene.interaction.interactions ?? 0),
            0,
          ) / bucketScenes.length,
  }
})

const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
function formatNumber(value, digits = 1) {
  return value === null || value === undefined
    ? '—'
    : Number(value).toFixed(digits)
}
function formatDate(value) {
  if (!value) return '—'
  return new Date(`${String(value).replace(' ', 'T')}Z`).toLocaleString()
}
function table(headers, rows, className = '') {
  return `<div class="table-wrap"><table class="${className}"><thead><tr>${headers
    .map((header) => `<th>${escapeHtml(header)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`
}

const chartData = {
  responses: responses.map((response) => ({
    x: response.sequence,
    grade: response.estimated_grade,
    complexity: response.complexity_score,
    words: response.words,
    spellingChallenges: response.spellingChallenges,
    failedTypedAttempts: response.failedTypedAttempts,
  })),
  passages: scenes.map((scene) => ({
    x: scene.sequence,
    measured:
      scene.validation?.measured_grade ??
      scene.readingLevel?.measuredGrade ??
      null,
    reviewer:
      scene.validation?.rubric_estimated_grade ??
      scene.readingLevel?.educatorEstimatedGrade ??
      null,
    vocabulary: scene.exposure.average_complexity,
    interactions: scene.interaction.interactions,
    delivered: scene.deliveredGrade,
    feedback: scene.feedback,
    title: scene.title,
  })),
  passageBuckets,
  responseBuckets,
  vocabularyBuckets,
  readingQuizBuckets,
  spellingQuizBuckets,
}
const serializedChartData = JSON.stringify(chartData).replaceAll(
  '<',
  '\\u003c',
)

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(studentName)} Learning Report</title>
<style>
:root{--ink:#25334b;--muted:#68717b;--paper:#fffdf8;--bg:#f4ede2;--line:#ded1c0;--blue:#527d93;--orange:#d2763f;--green:#4c8865;--red:#a9473f;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#34312d;background:var(--bg)}
*{box-sizing:border-box}body{margin:0}.page{width:min(1200px,calc(100% - 32px));margin:24px auto 64px}.hero,.section{border:1px solid var(--line);border-radius:22px;background:var(--paper);box-shadow:0 12px 36px #43332312}.hero{padding:36px;margin-bottom:20px;background:linear-gradient(135deg,#fffdf8,#e8f1f3)}h1,h2,h3{font-family:Georgia,"Times New Roman",serif;color:var(--ink)}h1{margin:0;font-size:clamp(2rem,5vw,3.5rem)}h2{margin:0 0 16px}.eyebrow{margin:0 0 4px;color:#806b53;font-weight:800;letter-spacing:.13em;text-transform:uppercase}.meta{color:var(--muted)}.domain-heading{margin:34px 0 -4px;padding:0 8px}.domain-heading h2{margin:0;font-size:2rem}.domain-heading p{margin:5px 0 0;color:var(--muted)}.section{padding:28px;margin-top:20px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.metrics-3{grid-template-columns:repeat(3,1fr)}.metric{border-radius:14px;padding:18px;background:#eef4f5}.metric strong{display:block;color:var(--ink);font:700 1.8rem Georgia,serif}.metric span{color:var(--muted);font-size:.8rem;font-weight:700}.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:20px}.chart{width:100%;min-height:320px;border:1px solid #e8ddcf;border-radius:14px;background:#fff}.chart-title{color:var(--muted);font-size:.85rem}.legend{display:flex;flex-wrap:wrap;gap:16px;margin:8px 0 14px}.legend span::before{content:"";display:inline-block;width:11px;height:11px;margin-right:6px;border-radius:50%;background:var(--color)}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:.86rem}th,td{padding:10px;border-bottom:1px solid #e8ddcf;text-align:left;vertical-align:top}th{position:sticky;top:0;color:#655b50;background:#faf6ef;text-transform:uppercase;font-size:.72rem}blockquote{margin:4px 0;max-width:760px;color:#4b4741}.pill{display:inline-flex;border-radius:999px;padding:4px 9px;background:#e8f0f3;color:#345477;font-weight:750;font-size:.76rem}.good{color:var(--green)}.warning{color:#8d5c32}.error{color:var(--red)}details{border:1px solid #e4d8c8;border-radius:12px;padding:12px 15px;background:#faf6ef}details+details{margin-top:8px}summary{cursor:pointer;font-weight:750;color:var(--ink)}.feedback-detail summary{display:flex;align-items:center;justify-content:space-between;gap:14px}.feedback-detail-body{padding:10px 4px 2px}.feedback-detail-body h3{margin:14px 0 6px;font-size:1rem}.feedback-detail-body blockquote{border-left:4px solid #c8d8df;padding:10px 14px;background:#fff}.feedback-easy{color:#2e6846;background:#dff1e5}.feedback-hard{color:#8b3832;background:#f7dfdc}.spelling-development-body{padding:10px 4px 2px}.sortable-table th{cursor:pointer;user-select:none}.sortable-table th::after{content:" ↕";color:#9a8f83}.sortable-table th[aria-sort="ascending"]::after{content:" ↑";color:var(--blue)}.sortable-table th[aria-sort="descending"]::after{content:" ↓";color:var(--blue)}footer{margin-top:24px;color:var(--muted);font-size:.8rem;text-align:center}@media(max-width:850px){.metrics{grid-template-columns:repeat(2,1fr)}.grid-2{grid-template-columns:1fr}}@media print{body{background:#fff}.page{width:100%;margin:0}.hero,.section{box-shadow:none;break-inside:avoid}.section{page-break-inside:avoid}}
</style>
</head>
<body>
<main class="page">
<header class="hero">
<p class="eyebrow">Spelling Adventure · Parent Analytics</p>
<h1>${escapeHtml(studentName)} Learning Report</h1>
<p class="meta">Reporting baseline: ${escapeHtml(
  formatDate(analyticsSince),
)} · Generated: ${escapeHtml(new Date().toLocaleString())}</p>
</header>

<div class="domain-heading">
<p class="eyebrow">Capability domain</p>
<h2>Reading Ability</h2>
<p>Evidence from the prose delivered to the child and the child's interactions with that prose.</p>
</div>

<section class="section">
<h2>Narrated prose grade delivered over time</h2>
<p class="chart-title"><strong>Delivered grade</strong> is the validated operating level of the prose actually shown to the child, combining deterministic readability and independent curriculum review. Too Easy/Too Hard labels are the child's trailing feedback about that prose. Values are averaged into four-hour windows.</p>
<div class="legend"><span style="--color:#527d93">Delivered grade</span><span style="--color:#4c8865">Too Easy</span><span style="--color:#a9473f">Too Hard</span></div>
<svg id="delivered-grade-chart" class="chart" viewBox="0 0 960 340" role="img" aria-label="Narrated prose grade delivered over time with difficulty feedback"></svg>
<details class="narration-feedback-detail">
<summary>Student-provided narration difficulty feedback</summary>
<div class="feedback-detail-body">
<p>Only each passage's current selection is stored. Clearing a selection removes its row; repeated button presses are not retained as click history.</p>
${
  passageFeedback.length
    ? passageFeedback
        .map(
          (feedback) => `<details class="feedback-detail">
  <summary>
    <span>${escapeHtml(
      feedback.title ?? `Passage ${feedback.message_id}`,
    )}</span>
    <span class="pill ${
      feedback.feedback === 'too_easy'
        ? 'feedback-easy'
        : 'feedback-hard'
    }">${
      feedback.feedback === 'too_easy' ? 'Too Easy' : 'Too Hard'
    }</span>
  </summary>
  <div class="feedback-detail-body">
    <h3>Student prompt that produced this passage</h3>
    <blockquote>${escapeHtml(
      feedback.student_prompt ?? 'Prompt unavailable',
    )}</blockquote>
    <h3>Narrated passage that was rated</h3>
    <blockquote>${escapeHtml(feedback.passage_text ?? 'Passage unavailable')}</blockquote>
    <p><strong>Feedback selected:</strong> ${escapeHtml(
      formatDate(feedback.updated_at),
    )}</p>
    <p><strong>Applied to the next passage:</strong> ${
      feedback.applied_at
        ? escapeHtml(formatDate(feedback.applied_at))
        : 'Pending'
    }</p>
  </div>
</details>`,
        )
        .join('')
    : '<p>No current difficulty feedback has been recorded.</p>'
}
</div>
</details>
</section>

<section class="section">
<h2>Reading comprehension quizzes</h2>
<p class="chart-title">First-try, eventual-correct, and skip rates for story-comprehension questions. The chart covers the entire reporting dataset in four-hour windows; the drilldown shows quiz activity from the latest 24 hours of app activity.</p>
<div class="metrics">
  <div class="metric"><strong>${readingQuizSummary.total}</strong><span>Questions presented</span></div>
  <div class="metric"><strong>${readingQuizSummary.firstTryCorrect}</strong><span>Correct on the first try</span></div>
  <div class="metric"><strong>${readingQuizSummary.eventualCorrect}</strong><span>Eventually answered correctly</span></div>
  <div class="metric"><strong>${readingQuizSummary.skipped}</strong><span>Questions skipped</span></div>
</div>
<div class="legend"><span style="--color:#4c8865">First-try correct rate</span><span style="--color:#527d93">Eventual correct rate</span><span style="--color:#a9473f">Skip rate</span></div>
${
  readingQuizzes.length
    ? '<svg id="reading-quiz-chart" class="chart" viewBox="0 0 960 320" role="img" aria-label="Reading comprehension quiz performance over time"></svg>'
    : '<p>No reading-comprehension quizzes have been recorded yet.</p>'
}
<details class="reading-quiz-detail">
<summary>Recent reading-comprehension quiz detail · Last 24 hours of app activity</summary>
<div class="feedback-detail-body">
<p>Activity window: ${escapeHtml(
    formatDate(recentActivitySince),
  )} through ${escapeHtml(formatDate(latestActivityAt))}.</p>
${
  recentReadingQuizzes.length
    ? recentReadingQuizzes
        .map((quiz) => {
          const correctOption = quiz.options.find(
            (option) => option.id === quiz.answer.correctOptionId,
          )
          return `<details class="feedback-detail">
  <summary>
    <span>Prompt ${quiz.prompt_ordinal} · ${escapeHtml(quiz.question_text)}</span>
    <span class="pill ${quiz.firstTryCorrect ? 'good' : quiz.skipped ? 'warning' : quiz.eventualCorrect ? 'good' : 'error'}">${
      quiz.firstTryCorrect
        ? 'First try'
        : quiz.skipped
          ? 'Skipped'
          : quiz.eventualCorrect
            ? 'Correct'
            : 'Pending'
    }</span>
  </summary>
  <div class="feedback-detail-body">
    <p><strong>Presented:</strong> ${escapeHtml(formatDate(quiz.created_at))}</p>
    <h3>Answer choices</h3>
    <ul>${quiz.options
      .map(
        (option) =>
          `<li>${escapeHtml(option.text)}${
            option.id === quiz.answer.correctOptionId
              ? ' <span class="good">· Correct answer</span>'
              : ''
          }</li>`,
      )
      .join('')}</ul>
    <p><strong>Correct answer:</strong> ${escapeHtml(
      correctOption?.text ?? 'Unavailable',
    )}</p>
    <h3>Submitted answers</h3>
    ${table(
      ['Time', 'Selected answer', 'Result'],
      quiz.answerAttempts.length
        ? quiz.answerAttempts.map((attempt) => [
            escapeHtml(formatDate(attempt.created_at)),
            escapeHtml(
              quiz.options.find(
                (option) => option.id === attempt.selected_option_id,
              )?.text ?? attempt.selected_option_id ?? '—',
            ),
            attempt.correct
              ? '<span class="good">Correct</span>'
              : '<span class="warning">Incorrect</span>',
          ])
        : [['—', 'No answer submitted', 'Pending']],
    )}
  </div>
</details>`
        })
        .join('')
    : '<p>No reading-comprehension quiz activity was recorded in this window.</p>'
}
</div>
</details>
</section>

<section class="section">
<h2>Vocabulary exposure and help-seeking</h2>
<p class="chart-title">Presented vocabulary complexity and help interactions per narrated scene, averaged within four-hour windows.</p>
<div class="metrics">
  <div class="metric"><strong>${exposureSummary.unique_words}</strong><span>Unique presented words</span></div>
  <div class="metric"><strong>${interactionSummary.unique_words}</strong><span>Unique words receiving help</span></div>
  <div class="metric"><strong>${interactionSummary.pronunciations}</strong><span>Pronunciation requests</span></div>
  <div class="metric"><strong>${interactionSummary.workshops}</strong><span>Detailed workshops</span></div>
</div>
<div class="legend"><span style="--color:#527d93">Presented vocabulary complexity</span><span style="--color:#d2763f">Help interactions per scene</span></div>
<svg id="vocabulary-chart" class="chart" viewBox="0 0 960 320" role="img" aria-label="Vocabulary complexity and help interactions"></svg>
<details class="repeated-words-detail">
<summary>Repeatedly-assisted words · Last 24 hours of app activity</summary>
<div class="feedback-detail-body">
<p>Activity window: ${escapeHtml(
    formatDate(recentActivitySince),
  )} through ${escapeHtml(formatDate(latestActivityAt))}.</p>
${table(
    ['Canonical word', 'Observed forms', 'Interactions', 'Pronunciations', 'Workshops', 'Complexity'],
    repeatedWords.length
      ? repeatedWords.map((word) => [
          escapeHtml(word.canonical_word),
          escapeHtml(word.variants),
          word.interactions,
          word.pronunciations,
          word.workshops,
          formatNumber(word.average_complexity),
        ])
      : [['—', 'No assistance recorded in this activity window', '0', '0', '0', '—']],
  )}
</div>
</details>
</section>

<div class="domain-heading">
<p class="eyebrow">Capability domain</p>
<h2>Writing Ability</h2>
<p>Evidence from the child's own prompts, vocabulary transfer, spelling challenges, and spelling-practice outcomes.</p>
</div>

<section class="section">
<h2>Student prompt grade</h2>
<p class="chart-title">The prompt-grade line estimates complexity from the child's typed story directions; it is writing evidence, not a direct reading-comprehension score. Values are averaged within four-hour windows.</p>
<div class="legend"><span style="--color:#d2763f">Estimated prompt grade</span></div>
<svg id="prompt-grade-chart" class="chart" viewBox="0 0 960 320" role="img" aria-label="Student prompt estimated grade over time"></svg>
</section>

<section class="section">
<h2>Vocabulary mastery</h2>
<p class="chart-title">This measures reading-to-writing transfer: vocabulary first presented in narration and later used independently in the child's original prompts. Words already used by the child before their first narrated presentation are excluded. Complexity is inherited from the earlier narrated vocabulary entry. The chart covers the entire reporting dataset, with values averaged within four-hour windows; only the drilldown below is limited to the latest 24 hours of app activity.</p>
<div class="metrics metrics-3">
  <div class="metric"><strong>${vocabularyMasterySummary.uniqueWords}</strong><span>Unique words · all distinct words used in student prompts</span></div>
  <div class="metric"><strong>${vocabularyMasterySummary.respelledWords}</strong><span>Words respelled · distinct spelling challenges</span></div>
  <div class="metric"><strong>${formatNumber(
    vocabularyMasterySummary.medianComplexity,
  )}</strong><span>Median complexity · ${vocabularyMasterySummary.scoredWords} scored unique words</span></div>
</div>
<div class="legend"><span style="--color:#4c8865">Transferred vocabulary complexity</span><span style="--color:#d2763f">Distinct transferred words per prompt</span><span style="--color:#527d93">Median observed word complexity</span></div>
<svg id="vocabulary-mastery-chart" class="chart" viewBox="0 0 960 320" role="img" aria-label="Student vocabulary transfer complexity and use over time"></svg>
<details class="vocabulary-mastery-detail">
<summary>Independent vocabulary transfer · Last 24 hours of app activity</summary>
<div class="feedback-detail-body">
<p>Activity window: ${escapeHtml(
    formatDate(recentActivitySince),
  )} through ${escapeHtml(formatDate(latestActivityAt))}. A word appears here only when narration introduced it before the student's first recorded use.</p>
${
  recentVocabularyMastery.length
    ? recentVocabularyMastery
        .map(
          (development) => `<details class="feedback-detail vocabulary-transfer-detail">
  <summary>
    <span>${escapeHtml(development.word)}</span>
    <span class="pill good">${development.recentUses.length} recent ${
      development.recentUses.length === 1 ? 'prompt' : 'prompts'
    } · complexity ${formatNumber(development.averageComplexity)}</span>
  </summary>
  <div class="feedback-detail-body">
    <p><strong>First presented:</strong> ${escapeHtml(
      formatDate(development.firstPresentedAt),
    )}</p>
    <h3>Original narrated response that introduced this word</h3>
    <p><strong>${escapeHtml(
      development.firstPresentedTitle ?? 'Untitled passage',
    )}</strong></p>
    <blockquote>${escapeHtml(
      development.firstPresentedPassage ?? 'Narrated response unavailable',
    )}</blockquote>
    <p><strong>First independent use:</strong> ${escapeHtml(
      formatDate(development.firstIndependentUse.createdAt),
    )}</p>
    <p><strong>Total independent prompt uses:</strong> ${
      development.independentUses.length
    }</p>
    <p><strong>Help interactions before first independent use:</strong> ${
      development.helpBeforeFirstUse
    }</p>
    <h3>Prompt evidence in this activity window</h3>
    ${development.recentUses
      .map(
        (use) => `<p><strong>${escapeHtml(
          formatDate(use.createdAt),
        )}</strong></p><blockquote>${escapeHtml(use.prompt)}</blockquote>`,
      )
      .join('')}
  </div>
</details>`,
        )
        .join('')
    : '<p>No previously presented vocabulary was independently used in a later prompt during this activity window.</p>'
}
</div>
</details>
</section>

<section class="section">
<h2>Spelling challenges in student prompts</h2>
<p class="chart-title">Distinct spelling challenges count different words flagged in each prompt. Attempts-to-clear count all recorded spelling attempts for those prompts. Values are averaged within four-hour windows.</p>
<div class="legend"><span style="--color:#527d93">Distinct spelling challenges per prompt</span><span style="--color:#a9473f">Spelling attempts per prompt</span></div>
<svg id="prompt-spelling-chart" class="chart" viewBox="0 0 960 320" role="img" aria-label="Spelling challenges and attempts per prompt"></svg>
<details class="spelling-development-detail">
<summary>Spelling Development · Last 24 hours of app activity</summary>
<div class="spelling-development-body">
<p>Activity window: ${escapeHtml(
    formatDate(recentActivitySince),
  )} through ${escapeHtml(formatDate(latestActivityAt))}.</p>
<details class="spelling-development-subsection">
<summary>Independent Reuse in Later Prompts</summary>
<div class="feedback-detail-body">
<p>These words were previously challenged, then appeared correctly without triggering spelling help in a later prompt during this activity window. Each prompt counts once.</p>
${
  independentlyReusedWords.length
    ? independentlyReusedWords
        .map(
          (development) => `<details class="feedback-detail spelling-reuse-detail">
  <summary>
    <span>${escapeHtml(development.word)}</span>
    <span class="pill good">${development.recentReuses.length} recent independent ${
      development.recentReuses.length === 1 ? 'use' : 'uses'
    }</span>
  </summary>
  <div class="feedback-detail-body">
    <p><strong>First challenged:</strong> ${escapeHtml(
      formatDate(development.firstChallengeAt),
    )}</p>
    <blockquote>${escapeHtml(development.firstChallengePrompt)}</blockquote>
    <p><strong>Guided-practice record:</strong> ${
      development.correctPracticeAttempts
    } correct of ${development.practiceAttempts} attempts</p>
    <p><strong>Independent correct prompts since that challenge:</strong> ${
      development.independentReuses.length
    }</p>
    <h3>Correct independent use in this activity window</h3>
    ${development.recentReuses
      .map(
        (reuse) => `<p><strong>${escapeHtml(
          formatDate(reuse.createdAt),
        )}</strong></p><blockquote>${escapeHtml(reuse.prompt)}</blockquote>`,
      )
      .join('')}
  </div>
</details>`,
        )
        .join('')
    : '<p>No previously challenged words were independently reused in a later prompt during this activity window.</p>'
}
</div>
</details>
<details class="spelling-development-subsection">
<summary>Practice by Word</summary>
<div class="feedback-detail-body">
${table(
  ['Word', 'Attempts', 'Correct attempts', 'Spoken attempts', 'First attempt', 'Last attempt'],
  spellingWords.length
    ? spellingWords.map((word) => [
        escapeHtml(word.intended_word),
        word.attempts,
        word.correct_attempts,
        word.spoken_attempts,
        escapeHtml(formatDate(word.first_attempt)),
        escapeHtml(formatDate(word.last_attempt)),
      ])
    : [['No spelling practice recorded in this activity window', '0', '0', '0', '—', '—']],
  'sortable-table spelling-practice-table',
)}
</div>
</details>
<details class="spelling-development-subsection">
<summary>Attempt History</summary>
<div class="feedback-detail-body">
${table(
  ['Time', 'Target word', 'Student entry', 'Method', 'Attempt', 'Result'],
  spellingAttempts.length
    ? spellingAttempts.map((attempt) => [
        escapeHtml(formatDate(attempt.created_at)),
        escapeHtml(attempt.intended_word),
        escapeHtml(attempt.submitted_value ?? 'spoken'),
        escapeHtml(attempt.method),
        attempt.attempt_number,
        attempt.correct
          ? '<span class="good">Correct</span>'
          : '<span class="warning">Try again</span>',
      ])
    : [['—', '—', '—', '—', '—', 'No attempts in this activity window']],
)}
</div>
</details>
</div>
</details>
</section>

<section class="section">
<h2>Spelling tests</h2>
<p class="chart-title">First-try success, completion without giving up, and give-up rates for scheduled vocabulary spelling tests. The chart covers the entire reporting dataset in four-hour windows; the drilldown shows quiz activity from the latest 24 hours of app activity.</p>
<div class="metrics">
  <div class="metric"><strong>${spellingQuizSummary.total}</strong><span>Spelling tests presented</span></div>
  <div class="metric"><strong>${spellingQuizSummary.firstTryCorrect}</strong><span>Correct on the first try</span></div>
  <div class="metric"><strong>${spellingQuizSummary.gaveUp}</strong><span>Tests entering guided practice</span></div>
  <div class="metric"><strong>${formatNumber(
    spellingQuizSummary.averageAttempts,
  )}</strong><span>Average spelling attempts before success or give-up</span></div>
</div>
<div class="legend"><span style="--color:#4c8865">First-try correct rate</span><span style="--color:#527d93">Completed without give-up rate</span><span style="--color:#a9473f">Give-up rate</span></div>
${
  spellingQuizzes.length
    ? '<svg id="spelling-quiz-chart" class="chart" viewBox="0 0 960 320" role="img" aria-label="Spelling test performance over time"></svg>'
    : '<p>No spelling tests have been recorded yet.</p>'
}
<details class="spelling-quiz-detail">
<summary>Recent spelling-test detail · Last 24 hours of app activity</summary>
<div class="feedback-detail-body">
<p>Activity window: ${escapeHtml(
    formatDate(recentActivitySince),
  )} through ${escapeHtml(formatDate(latestActivityAt))}.</p>
${
  recentSpellingQuizzes.length
    ? recentSpellingQuizzes
        .map((quiz) => `<details class="feedback-detail">
  <summary>
    <span>Prompt ${quiz.prompt_ordinal} · ${escapeHtml(
      quiz.answer.word ?? 'Spelling word unavailable',
    )}</span>
    <span class="pill ${quiz.firstTryCorrect ? 'good' : quiz.gaveUp ? 'warning' : quiz.eventualCorrect ? 'good' : 'error'}">${
      quiz.firstTryCorrect
        ? 'First try'
        : quiz.gaveUp
          ? 'Guided practice'
          : quiz.eventualCorrect
            ? 'Correct'
            : 'Pending'
    }</span>
  </summary>
  <div class="feedback-detail-body">
    <p><strong>Presented:</strong> ${escapeHtml(formatDate(quiz.created_at))}</p>
    <p><strong>Times replayed:</strong> ${quiz.listenCount}</p>
    <p><strong>Gave up:</strong> ${quiz.gaveUp ? 'Yes' : 'No'}</p>
    <p><strong>Guided-practice progress:</strong> ${quiz.guided_completed} of 3 correct</p>
    <h3>Spelling attempts</h3>
    ${table(
      ['Time', 'Phase', 'Student entry', 'Attempt', 'Result'],
      quiz.attempts.filter(
        (attempt) =>
          attempt.action === 'answer' ||
          attempt.action === 'guided',
      ).length
        ? quiz.attempts
            .filter(
              (attempt) =>
                attempt.action === 'answer' ||
                attempt.action === 'guided',
            )
            .map((attempt) => [
              escapeHtml(formatDate(attempt.created_at)),
              attempt.action === 'guided' ? 'Guided practice' : 'Quiz answer',
              escapeHtml(attempt.submitted_value ?? '—'),
              attempt.attempt_number,
              attempt.correct
                ? '<span class="good">Correct</span>'
                : '<span class="warning">Incorrect</span>',
            ])
        : [['—', '—', 'No spelling submitted', '—', 'Pending']],
    )}
  </div>
</details>`)
        .join('')
    : '<p>No spelling-test activity was recorded in this window.</p>'
}
</div>
</details>
</section>

<footer>Private educational record · Generated locally from ${escapeHtml(
  path.basename(databasePath),
)}</footer>
</main>
<script>
const data=${serializedChartData};
const colors=['#527d93','#d2763f','#4c8865','#a9473f'];
function lineChart(id,series,yMin=0,yMax=10,labels=[]){
  const svg=document.getElementById(id);if(!svg)return;const W=960,H=320,p={l:52,r:24,t:22,b:42},w=W-p.l-p.r,h=H-p.t-p.b;
  const dataCount=Math.max(0,...series.map(s=>s.values.length)),count=Math.max(2,dataCount);
  const x=i=>p.l+(i/(count-1))*w,y=v=>p.t+h-((v-yMin)/(yMax-yMin))*h;
  let html='';
  for(let tick=yMin;tick<=yMax;tick+=Math.max(1,Math.ceil((yMax-yMin)/5))){html+=\`<line x1="\${p.l}" y1="\${y(tick)}" x2="\${W-p.r}" y2="\${y(tick)}" stroke="#e5ddd1"/><text x="\${p.l-8}" y="\${y(tick)+4}" text-anchor="end" fill="#68717b" font-size="12">\${tick.toFixed(tick%1?1:0)}</text>\`}
  series.forEach((s,si)=>{const points=s.values.map((v,i)=>v==null?null:\`\${x(i)},\${y(v)}\`).filter(Boolean).join(' ');html+=\`<polyline points="\${points}" fill="none" stroke="\${s.color||colors[si]}" stroke-width="3"/>\`;s.values.forEach((v,i)=>{if(v!=null)html+=\`<circle cx="\${x(i)}" cy="\${y(v)}" r="3.5" fill="\${s.color||colors[si]}"><title>\${s.name} \${i+1}: \${Number(v).toFixed(1)}</title></circle>\`})});
  for(let i=0;i<dataCount;i++){if(i===0||i===dataCount-1||i%Math.ceil(dataCount/8)===0){const label=labels[i]??String(i+1);html+=\`<text x="\${x(i)}" y="\${H-15}" text-anchor="middle" fill="#68717b" font-size="10">\${xmlEscape(label)}</text>\`}}
  svg.innerHTML=html;
}
function xmlEscape(value){return String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function makeSortable(table){
  const headers=[...table.querySelectorAll('thead th')],body=table.tBodies[0];
  if(!body)return;
  const values=column=>[...body.rows].map(row=>row.cells[column]?.textContent.trim()??'').filter(value=>value&&value!=='—');
  const typeFor=column=>{const columnValues=values(column);if(columnValues.length&&columnValues.every(value=>/^-?\\d+(?:\\.\\d+)?%?$/.test(value)))return'number';if(columnValues.length&&columnValues.every(value=>Number.isFinite(Date.parse(value))))return'date';return'text'};
  const sortBy=column=>{const header=headers[column],ascending=header.getAttribute('aria-sort')!=='ascending',type=typeFor(column),direction=ascending?1:-1;headers.forEach(item=>item.removeAttribute('aria-sort'));header.setAttribute('aria-sort',ascending?'ascending':'descending');const rows=[...body.rows];rows.sort((left,right)=>{const a=left.cells[column]?.textContent.trim()??'',b=right.cells[column]?.textContent.trim()??'';if(a==='—')return 1;if(b==='—')return-1;if(type==='number')return(Number.parseFloat(a)-Number.parseFloat(b))*direction;if(type==='date')return(Date.parse(a)-Date.parse(b))*direction;return a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'})*direction});rows.forEach(row=>body.append(row))};
  headers.forEach((header,column)=>{header.tabIndex=0;header.setAttribute('role','button');header.addEventListener('click',()=>sortBy(column));header.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();sortBy(column)}})});
}
document.querySelectorAll('.sortable-table').forEach(makeSortable);
function deliveredGradeChart(id,items){
  const svg=document.getElementById(id),W=960,H=340,p={l:52,r:24,t:42,b:54},w=W-p.l-p.r,h=H-p.t-p.b,count=Math.max(1,items.length),x=i=>count===1?p.l+w/2:p.l+(i/(count-1))*w,y=v=>p.t+h-(Number(v)/12)*h;
  let html='';
  for(let tick=0;tick<=12;tick+=2){html+=\`<line x1="\${p.l}" y1="\${y(tick)}" x2="\${W-p.r}" y2="\${y(tick)}" stroke="#e5ddd1"/><text x="\${p.l-8}" y="\${y(tick)+4}" text-anchor="end" fill="#68717b" font-size="12">\${tick}</text>\`}
  const delivered=items.map((item,i)=>item.deliveredGrade==null?null:\`\${x(i)},\${y(item.deliveredGrade)}\`).filter(Boolean).join(' ');
  html+=\`<polyline points="\${delivered}" fill="none" stroke="#527d93" stroke-width="3"/>\`;
  items.forEach((item,i)=>{
    if(item.deliveredGrade==null)return;
    const feedback=[item.tooEasy?\`Too Easy ×\${item.tooEasy}\`:'',item.tooHard?\`Too Hard ×\${item.tooHard}\`:''].filter(Boolean).join(' · ');
    const color=item.tooHard?'#a9473f':item.tooEasy?'#4c8865':'#527d93';
    html+=\`<circle cx="\${x(i)}" cy="\${y(item.deliveredGrade)}" r="\${feedback?5:3.5}" fill="\${color}"><title>\${xmlEscape(item.label)} · \${item.scenes} scene(s) · delivered grade \${Number(item.deliveredGrade).toFixed(1)}\${feedback?' · '+feedback:''}</title></circle>\`;
    if(feedback){const labelY=y(item.deliveredGrade)-12;html+=\`<text x="\${x(i)}" y="\${labelY}" text-anchor="middle" fill="\${color}" font-size="10" font-weight="700">\${feedback}</text>\`}
    if(i===0||i===items.length-1||i%Math.ceil(items.length/8)===0)html+=\`<text x="\${x(i)}" y="\${H-23}" text-anchor="middle" fill="#68717b" font-size="9">\${xmlEscape(item.label)}</text>\`
  });
  svg.innerHTML=html;
}
deliveredGradeChart('delivered-grade-chart',data.passageBuckets);
lineChart('reading-quiz-chart',[
  {name:'First-try correct rate',values:data.readingQuizBuckets.map(x=>x.firstTryRate),color:'#4c8865'},
  {name:'Eventual correct rate',values:data.readingQuizBuckets.map(x=>x.eventualCorrectRate),color:'#527d93'},
  {name:'Skip rate',values:data.readingQuizBuckets.map(x=>x.skippedRate),color:'#a9473f'}
],0,100,data.readingQuizBuckets.map(x=>x.label));
lineChart('prompt-grade-chart',[
  {name:'Estimated prompt grade',values:data.responseBuckets.map(x=>x.estimatedGrade),color:'#d2763f'}
],0,12,data.responseBuckets.map(x=>x.label));
lineChart('vocabulary-mastery-chart',[
  {name:'Transferred vocabulary complexity',values:data.responseBuckets.map(x=>x.vocabularyComplexity),color:'#4c8865'},
  {name:'Distinct transferred words per prompt',values:data.responseBuckets.map(x=>x.vocabularyWords),color:'#d2763f'},
  {name:'Median observed word complexity',values:data.responseBuckets.map(x=>x.observedVocabularyMedian),color:'#527d93'}
],0,10,data.responseBuckets.map(x=>x.label));
lineChart('prompt-spelling-chart',[
  {name:'Distinct spelling challenges',values:data.responseBuckets.map(x=>x.spellingChallenges),color:'#527d93'},
  {name:'Spelling attempts to clear',values:data.responseBuckets.map(x=>x.spellingAttempts),color:'#a9473f'}
],0,10,data.responseBuckets.map(x=>x.label));
lineChart('spelling-quiz-chart',[
  {name:'First-try correct rate',values:data.spellingQuizBuckets.map(x=>x.firstTryRate),color:'#4c8865'},
  {name:'Completed without give-up rate',values:data.spellingQuizBuckets.map(x=>x.completedWithoutGiveUpRate),color:'#527d93'},
  {name:'Give-up rate',values:data.spellingQuizBuckets.map(x=>x.gaveUpRate),color:'#a9473f'}
],0,100,data.spellingQuizBuckets.map(x=>x.label));
lineChart('vocabulary-chart',[
  {name:'Vocabulary complexity',values:data.vocabularyBuckets.map(x=>x.averageComplexity),color:'#527d93'},
  {name:'Help interactions per scene',values:data.vocabularyBuckets.map(x=>x.averageHelpInteractions),color:'#d2763f'}
],0,10,data.vocabularyBuckets.map(x=>x.label));
</script>
</body>
</html>`

mkdirSync(path.dirname(outputPath), { recursive: true })
writeFileSync(outputPath, html, 'utf8')
database.close()
console.log(outputPath)
