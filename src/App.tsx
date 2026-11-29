import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { AdventureHome } from './components/AdventureHome'
import {
  AchievementToast,
  AchievementsDialog,
} from './components/AchievementsDialog'
import { SpellingPracticePanel } from './components/SpellingPracticePanel'
import { QuizPanel } from './components/QuizPanel'
import { StudentProfileDialog } from './components/StudentProfileDialog'
import type { AchievementAward } from './shared/achievements'
import type {
  AdventureMessage,
  AdventureSnapshot,
  CapabilitySummary,
  SpellingPractice,
  SpellingRetryResult,
} from './shared/learning'
import type { Quiz, QuizAttemptResult } from './shared/quiz'
import { GRADE_LEVELS } from './shared/grade'
import { selectBraveWords } from './shared/braveWords'
import type { Scene, VocabularyWord } from './shared/scene'
import './App.css'

const starterPrompt =
  'A curious fox discovers a tiny door hidden inside an old library book.'

let activeSpeechAudio: HTMLAudioElement | undefined

async function speak(text: string) {
  speechSynthesis.cancel()
  activeSpeechAudio?.pause()
  activeSpeechAudio = undefined
  const audioDataUrl = await window.spellingAdventure.synthesizeSpeech({ text })
  if (audioDataUrl) {
    const audio = new Audio(audioDataUrl)
    activeSpeechAudio = audio
    await audio.play()
    return
  }

  const utterance = new SpeechSynthesisUtterance(text)
  utterance.rate = 0.82
  speechSynthesis.speak(utterance)
}

function normalizeWord(word: string) {
  return word.toLocaleLowerCase()
}

function VocabularyDialog({
  entry,
  onClose,
}: {
  entry: VocabularyWord
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [practice, setPractice] = useState('')
  const isCorrect = normalizeWord(practice.trim()) === normalizeWord(entry.word)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="word-dialog"
      aria-labelledby="word-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="word-dialog-content">
        <button
          type="button"
          className="dialog-close"
          aria-label="Close word study"
          onClick={() => dialogRef.current?.close()}
        >
          ×
        </button>
        <p className="chapter-label">Word workshop</p>
        <div className="word-heading">
          <h2 id="word-dialog-title">{entry.word}</h2>
          <button type="button" onClick={() => void speak(entry.word)}>
            <span aria-hidden="true">🔊</span> Hear it
          </button>
        </div>
        <p className="spelled-word" aria-label={`${entry.word}, spelled by letter`}>
          {Array.from(entry.word.toLocaleUpperCase()).join(' · ')}
        </p>

        <div className="definitions">
          {entry.definitions.map((definition, index) => (
            <section key={`${definition.meaning}-${index}`}>
              <p className="definition-number">
                {index + 1}. <em>{definition.partOfSpeech}</em>
              </p>
              <p>{definition.meaning}</p>
              <p className="synonyms">
                <strong>Similar words:</strong> {definition.synonyms.join(', ')}
              </p>
              <div className="examples">
                <strong>{definition.examples.length === 1 ? 'Example' : 'Examples'}:</strong>
                <ul>
                  {definition.examples.map((example) => (
                    <li key={example}>{example}</li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </div>

        <label className="practice-field">
          Practice typing the word
          <input
            value={practice}
            onChange={(event) => setPractice(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {practice && (
          <p className={isCorrect ? 'practice-success' : 'practice-hint'} aria-live="polite">
            {isCorrect ? 'Excellent! You spelled it correctly.' : 'Keep going—you can do it.'}
          </p>
        )}
      </div>
    </dialog>
  )
}

function InteractiveNarration({
  scene,
  onStudy,
  onInteraction,
}: {
  scene: Scene
  onStudy: (entry: VocabularyWord) => void
  onInteraction: (
    word: string,
    action: 'pronounced' | 'workshop-opened',
  ) => void
}) {
  const [lastSpokenWord, setLastSpokenWord] = useState<string>()
  const vocabularyByWord = useMemo(
    () =>
      new Map(
        scene.vocabulary.map((entry) => [normalizeWord(entry.word), entry]),
      ),
    [scene.vocabulary],
  )
  const paragraphs = useMemo(
    () =>
      scene.narration
        .split(/\n\s*\n/gu)
        .filter((paragraph) => paragraph.trim())
        .map((paragraph) =>
          paragraph.split(/(\p{L}+(?:['’-]\p{L}+)*)/gu),
        ),
    [scene.narration],
  )

  function selectWord(word: string, entry?: VocabularyWord) {
    void speak(word)
    onInteraction(word, 'pronounced')
    if (!entry) {
      setLastSpokenWord(undefined)
      return
    }

    const normalized = normalizeWord(entry.word)
    if (lastSpokenWord === normalized) {
      onInteraction(entry.word, 'workshop-opened')
      onStudy(entry)
      setLastSpokenWord(undefined)
    } else {
      setLastSpokenWord(normalized)
    }
  }

  return (
    <div className="narration">
      {paragraphs.map((tokens, paragraphIndex) => (
        <p key={`paragraph-${paragraphIndex}`}>
          {tokens.map((token, tokenIndex) => {
            const isWord = /^\p{L}+(?:['’-]\p{L}+)*$/u.test(token)
            if (!isWord) {
              return (
                <span key={`${token}-${tokenIndex}`}>{token}</span>
              )
            }

            const entry = vocabularyByWord.get(normalizeWord(token))
            return (
              <button
                type="button"
                className={
                  entry ? 'readable-word vocabulary-word' : 'readable-word'
                }
                key={`${token}-${tokenIndex}`}
                onClick={() => selectWord(token, entry)}
                aria-label={
                  entry
                    ? `${token}. Click to hear it; click again to study it.`
                    : `${token}. Click to hear it.`
                }
                title={
                  entry ? 'Click to hear; click again to explore' : 'Click to hear'
                }
              >
                {token}
              </button>
            )
          })}
        </p>
      ))}
    </div>
  )
}

function SceneIllustration({
  scene,
  onImageReady,
}: {
  scene: Scene
  onImageReady: (imageDataUrl: string) => void
}) {
  const [isRetrying, setIsRetrying] = useState(false)
  const [error, setError] = useState<string>()

  if (!scene.imageDataUrl) {
    return (
      <div className="scene-image-pending" role="status">
        <div aria-hidden="true">✦</div>
        <h2>Your story is ready. The picture needs another moment.</h2>
        <p>Nothing was lost—you can try the picture again.</p>
        <button
          type="button"
          disabled={isRetrying || !scene.messageId}
          onClick={() => {
            if (!scene.messageId) return
            setIsRetrying(true)
            setError(undefined)
            void window.spellingAdventure
              .retrySceneImage({ messageId: scene.messageId })
              .then((result) => onImageReady(result.imageDataUrl))
              .catch((caughtError: unknown) => {
                setError(
                  caughtError instanceof Error
                    ? caughtError.message
                    : 'The picture is not ready yet.',
                )
              })
              .finally(() => setIsRetrying(false))
          }}
        >
          {isRetrying ? 'Painting the scene…' : 'Try the picture again'}
        </button>
        {error && <p className="error-message">{error}</p>}
      </div>
    )
  }

  return (
    <img
      className="scene-image"
      src={scene.imageDataUrl}
      alt={`${scene.title}: ${scene.illustration.character} near a ${scene.illustration.landmark}`}
    />
  )
}

function PassageFeedback({
  scene,
  onChange,
}: {
  scene: Scene
  onChange: (selected: 'too_easy' | 'too_hard' | null) => void
}) {
  const [isSaving, setIsSaving] = useState(false)
  if (!scene.feedbackVisible || !scene.messageId) return null

  async function choose(feedback: 'too_easy' | 'too_hard') {
    setIsSaving(true)
    try {
      const result = await window.spellingAdventure.setPassageFeedback({
        messageId: scene.messageId!,
        feedback,
      })
      onChange(result.selected)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="passage-feedback" aria-label="Optional passage difficulty feedback">
      <span>Optional difficulty feedback</span>
      <div>
        <button
          type="button"
          className={scene.difficultyFeedback === 'too_easy' ? 'selected' : undefined}
          aria-pressed={scene.difficultyFeedback === 'too_easy'}
          disabled={isSaving}
          onClick={() => void choose('too_easy')}
        >
          Too Easy
        </button>
        <button
          type="button"
          className={scene.difficultyFeedback === 'too_hard' ? 'selected' : undefined}
          aria-pressed={scene.difficultyFeedback === 'too_hard'}
          disabled={isSaving}
          onClick={() => void choose('too_hard')}
        >
          Too Hard
        </button>
      </div>
    </div>
  )
}

function App() {
  const [prompt, setPrompt] = useState(starterPrompt)
  const [gradeLevel, setGradeLevel] = useState(4)
  const [scene, setScene] = useState<Scene>()
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string>()
  const [studyWord, setStudyWord] = useState<VocabularyWord>()
  const [spellingPractice, setSpellingPractice] = useState<SpellingPractice>()
  const [quiz, setQuiz] = useState<Quiz>()
  const [capability, setCapability] = useState<CapabilitySummary>()
  const [adventure, setAdventure] = useState<AdventureSnapshot>()
  const [messages, setMessages] = useState<AdventureMessage[]>([])
  const [pendingStudentMessage, setPendingStudentMessage] = useState<string>()
  const [achievementQueue, setAchievementQueue] = useState<AchievementAward[]>(
    [],
  )
  const [showAchievements, setShowAchievements] = useState(false)
  const [showParentConfiguration, setShowParentConfiguration] =
    useState(false)

  const dismissAchievement = useCallback(() => {
    setAchievementQueue((current) => current.slice(1))
  }, [])

  function openAdventure(snapshot: AdventureSnapshot) {
    setAdventure(snapshot)
    setMessages(snapshot.messages)
    setScene(snapshot.currentScene)
    setGradeLevel(snapshot.gradeLevel)
    setPrompt(snapshot.messages.length === 0 ? starterPrompt : '')
    setCapability(undefined)
    setSpellingPractice(undefined)
    setQuiz(undefined)
    setError(undefined)
  }

  function appendTurn(studentMessage: string, nextScene: Scene) {
    const now = new Date().toISOString()
    const temporaryId = -Date.now()
    setMessages((current) => [
      ...current,
      {
        id: temporaryId,
        role: 'student',
        content: studentMessage,
        createdAt: now,
      },
      {
        id: temporaryId - 1,
        role: 'narrator',
        content: nextScene.narration,
        scene: nextScene,
        createdAt: now,
      },
    ])
    setAdventure((current) =>
      current ? { ...current, title: nextScene.title } : current,
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void submitIdea()
  }

  async function submitIdea() {
    const studentMessage = prompt
    setIsGenerating(true)
    setError(undefined)
    speechSynthesis.cancel()
    try {
      const result = await window.spellingAdventure.submitIdea({
        prompt,
        gradeLevel,
      })
      if (result.status === 'quiz-required') {
        setQuiz(result.quiz)
      } else if (result.status === 'scene-ready') {
        setPrompt('')
        setScene(result.scene)
        appendTurn(studentMessage, result.scene)
        setCapability(result.capability)
        setSpellingPractice(undefined)
        setPendingStudentMessage(undefined)
        setAchievementQueue((current) => [
          ...current,
          ...result.achievements,
        ])
      } else {
        setPrompt('')
        setCapability(result.practice.capability)
        setSpellingPractice(result.practice)
        setPendingStudentMessage(studentMessage)
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The story guide could not analyze that idea.',
      )
    } finally {
      setIsGenerating(false)
    }
  }

  function applySpellingResult(result: SpellingRetryResult) {
    if (result.status === 'scene-ready') {
      setScene(result.scene)
      if (pendingStudentMessage) {
        appendTurn(pendingStudentMessage, result.scene)
      }
      setCapability(result.capability)
      setSpellingPractice(undefined)
      setStudyWord(undefined)
      setPendingStudentMessage(undefined)
      setAchievementQueue((current) => [
        ...current,
        ...result.achievements,
      ])
    } else {
      setSpellingPractice(result.practice)
    }
  }

  function completeQuiz(
    result: Extract<QuizAttemptResult, { status: 'completed' }>,
  ) {
    setQuiz(undefined)
    setAchievementQueue((current) => [
      ...current,
      ...result.achievements,
    ])
    void submitIdea()
  }

  function recordVocabularyInteraction(
    word: string,
    action: 'pronounced' | 'workshop-opened',
  ) {
    void window.spellingAdventure
      .recordVocabularyInteraction({ word, action })
      .catch((caughtError: unknown) => {
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'The learning interaction could not be recorded.',
        )
      })
  }

  function applyImage(imageDataUrl: string) {
    setScene((current) =>
      current
        ? { ...current, imageDataUrl }
        : current,
    )
    setMessages((current) => {
      const lastNarratorIndex = current.findLastIndex(
        (message) => message.role === 'narrator',
      )
      if (lastNarratorIndex < 0) return current
      return current.map((message, index) =>
        index === lastNarratorIndex && message.scene
          ? {
              ...message,
              scene: {
                ...message.scene,
                imageDataUrl,
              },
            }
          : message,
      )
    })
  }

  function applyPassageFeedback(
    selected: 'too_easy' | 'too_hard' | null,
  ) {
    setScene((current) =>
      current ? { ...current, difficultyFeedback: selected } : current,
    )
    setMessages((current) =>
      current.map((message) => {
        if (
          !message.scene ||
          message.scene.messageId !== scene?.messageId
        ) {
          return message
        }
        return {
          ...message,
          scene: { ...message.scene, difficultyFeedback: selected },
        }
      }),
    )
  }

  if (!adventure) {
    return (
      <>
        <AdventureHome
          gradeLevel={gradeLevel}
          onGradeLevelChange={setGradeLevel}
          onOpen={openAdventure}
          onAchievements={() => setShowAchievements(true)}
          onParentConfiguration={() => setShowParentConfiguration(true)}
        />
        {showAchievements && (
          <AchievementsDialog onClose={() => setShowAchievements(false)} />
        )}
        {showParentConfiguration && (
          <StudentProfileDialog
            onClose={() => setShowParentConfiguration(false)}
          />
        )}
        {achievementQueue[0] && (
          <AchievementToast
            award={achievementQueue[0]}
            onDismiss={dismissAchievement}
          />
        )}
      </>
    )
  }

  const braveWords = scene ? selectBraveWords(scene) : []

  return (
    <main>
      <header className="app-header">
        <div>
          <p className="eyebrow">Creative reading & spelling</p>
          <h1>Spelling Adventure</h1>
          <p className="active-adventure-title">{adventure.title}</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="achievements-button"
            onClick={(event) => {
              if (event.ctrlKey && event.shiftKey) {
                setShowParentConfiguration(true)
              } else {
                setShowAchievements(true)
              }
            }}
          >
            🏆 My Achievements
          </button>
          <button
            type="button"
            className="home-button"
            onClick={() => setAdventure(undefined)}
          >
            Saved adventures
          </button>
          <label className="grade-control">
            Grade suggestion
            <select
              value={gradeLevel}
              onChange={(event) => setGradeLevel(Number(event.target.value))}
              disabled={isGenerating || Boolean(quiz)}
            >
              {GRADE_LEVELS.map((grade) => (
                <option key={grade} value={grade}>
                  Grade {grade}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {scene ? (
        <section className="story-flow" aria-live="polite">
          <div className="scene-card">
            <SceneIllustration
              scene={scene}
              onImageReady={applyImage}
            />
          </div>
          <article className="narration-card">
            <p className="chapter-label">Your adventure</p>
            <h2>{scene.title}</h2>
            {scene.readingLevel && (
              <span
                className="passage-level-pill"
                title={`Target grade ${scene.readingLevel.targetGrade}; measured readability ${scene.readingLevel.measuredGrade.toFixed(1)}; educator estimate ${scene.readingLevel.educatorEstimatedGrade.toFixed(1)}`}
              >
                Grade {scene.readingLevel.operatingGrade.toFixed(1)} passage
              </span>
            )}
            <InteractiveNarration
              scene={scene}
              onStudy={setStudyWord}
              onInteraction={recordVocabularyInteraction}
            />
            {braveWords.length > 0 && (
              <div className="focus-words">
                <h3>Brave words to try</h3>
                <div>
                  {braveWords.map((entry) => (
                  <button
                    type="button"
                    key={entry.word}
                    onClick={() => {
                      void speak(entry.word)
                      recordVocabularyInteraction(entry.word, 'pronounced')
                    }}
                    onDoubleClick={() => {
                      recordVocabularyInteraction(entry.word, 'workshop-opened')
                      setStudyWord(entry)
                    }}
                    title="Click to hear; double-click to explore"
                  >
                    {entry.word}
                  </button>
                  ))}
                </div>
              </div>
            )}
            <PassageFeedback
              scene={scene}
              onChange={applyPassageFeedback}
            />
          </article>
        </section>
      ) : (
        <section className="welcome-card">
          <div className="welcome-art" aria-hidden="true">
            <span>✦</span>
            <strong>Once upon a prompt...</strong>
            <span>✦</span>
          </div>
          <h2>Where should our story begin?</h2>
          <p>Imagine a character, a place, a mystery, or all three.</p>
        </section>
      )}

      {messages.length > 0 && (
        <details className="adventure-history">
          <summary>Adventure so far · {messages.length} messages</summary>
          <div className="history-messages">
            {messages.map((message) => (
              <article
                key={message.id}
                className={`history-message ${message.role}`}
              >
                <strong>
                  {message.role === 'student' ? 'Student' : 'Story guide'}
                </strong>
                {message.scene && <h3>{message.scene.title}</h3>}
                {message.scene?.imageDataUrl && (
                  <img
                    className="history-scene-image"
                    src={message.scene.imageDataUrl}
                    alt={`${message.scene.title}: ${message.scene.illustration.character} near a ${message.scene.illustration.landmark}`}
                    loading="lazy"
                  />
                )}
                <p>{message.content}</p>
              </article>
            ))}
          </div>
        </details>
      )}

      {capability && !spellingPractice && (
        <aside className="coach-note">
          <strong>Your learning guide noticed:</strong> {capability.feedback}
        </aside>
      )}

      {quiz ? (
        <QuizPanel
          quiz={quiz}
          onQuizChange={setQuiz}
          onComplete={completeQuiz}
        />
      ) : (
        <form className="prompt-box" onSubmit={submit}>
          <label htmlFor="adventure-prompt">
            {scene ? 'What should happen next?' : 'Your story idea'}
          </label>
          <div>
            <textarea
              id="adventure-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe what you want to happen next."
              rows={8}
              maxLength={1000}
              disabled={isGenerating || Boolean(spellingPractice)}
              required
            />
            <button
              type="submit"
              disabled={isGenerating || Boolean(spellingPractice) || !prompt.trim()}
            >
              {isGenerating
                ? 'Imagining…'
                : scene
                  ? 'Continue the adventure'
                  : 'Create my scene'}
            </button>
          </div>
          {error && <p className="error-message">{error}</p>}
          <p className="auth-note">Uses the signed-in GitHub Copilot account on this computer.</p>
        </form>
      )}

      {spellingPractice && (
        <SpellingPracticePanel
          practice={spellingPractice}
          onResult={applySpellingResult}
        />
      )}

      {studyWord && (
        <VocabularyDialog entry={studyWord} onClose={() => setStudyWord(undefined)} />
      )}
      {showAchievements && (
        <AchievementsDialog onClose={() => setShowAchievements(false)} />
      )}
      {showParentConfiguration && (
        <StudentProfileDialog
          onClose={() => setShowParentConfiguration(false)}
        />
      )}
      {achievementQueue[0] && (
        <AchievementToast
          award={achievementQueue[0]}
          onDismiss={dismissAchievement}
        />
      )}
    </main>
  )
}

export default App
