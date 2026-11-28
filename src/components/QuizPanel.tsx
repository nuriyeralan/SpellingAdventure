import { useEffect, useState, type FormEvent } from 'react'
import type {
  Quiz,
  QuizAttemptResult,
  SpellingQuiz,
} from '../shared/quiz'
import {
  playIncorrectSound,
  playSuccessJingle,
} from '../audioFeedback'

function replacePracticeWord(sentence: string, word: string): string {
  const index = sentence.toLocaleLowerCase().indexOf(word.toLocaleLowerCase())
  if (index < 0) return sentence
  return `${sentence.slice(0, index)}________${sentence.slice(index + word.length)}`
}

async function playSpellingPrompt(quizId: string) {
  const spoken = await window.spellingAdventure.speakQuizPrompt({ quizId })
  if (spoken.audioDataUrl) {
    await new Audio(spoken.audioDataUrl).play()
    return
  }
  speechSynthesis.cancel()
  speechSynthesis.speak(new SpeechSynthesisUtterance(spoken.text))
}

function SpellingQuizPanel({
  quiz,
  feedback,
  busy,
  setBusy,
  setFeedback,
  onResult,
  onError,
}: {
  quiz: SpellingQuiz
  feedback?: string
  busy: boolean
  setBusy: (busy: boolean) => void
  setFeedback: (feedback: string | undefined) => void
  onResult: (result: QuizAttemptResult) => void
  onError: (message: string | undefined) => void
}) {
  const [spelling, setSpelling] = useState('')

  useEffect(() => {
    if (!quiz.guidedPractice) {
      void playSpellingPrompt(quiz.id).catch((error: unknown) =>
        onError(
          error instanceof Error
            ? error.message
            : 'The spelling word could not be pronounced.',
        ),
      )
    }
  }, [quiz.id, quiz.guidedPractice, onError])

  async function replay() {
    setBusy(true)
    onError(undefined)
    try {
      await playSpellingPrompt(quiz.id)
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : 'The spelling word could not be pronounced.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!spelling.trim()) return
    setBusy(true)
    onError(undefined)
    try {
      const result = await window.spellingAdventure.submitQuizAnswer({
        quizId: quiz.id,
        answer: spelling,
      })
      setSpelling('')
      setFeedback(result.feedback)
      onResult(result)
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : 'The spelling answer could not be checked.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function giveUp() {
    setBusy(true)
    onError(undefined)
    try {
      const result = await window.spellingAdventure.giveUpQuiz({
        quizId: quiz.id,
      })
      setFeedback(result.feedback)
      onResult(result)
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : 'Guided spelling practice could not be opened.',
      )
    } finally {
      setBusy(false)
    }
  }

  const guided = quiz.guidedPractice
  return (
    <>
      <p className="quiz-category">Spelling test</p>
      <h2 id="quiz-title">
        {guided ? 'Practice the quiz word' : 'Listen, then spell the word'}
      </h2>
      {guided ? (
        <div className="guided-spelling quiz-guided-spelling">
          <p className="guided-heading">
            The word is <strong>{guided.word}</strong>.
          </p>
          <button
            type="button"
            className="hear-practice-word"
            onClick={() =>
              void window.spellingAdventure
                .synthesizeSpeech({ text: guided.word })
                .then((audioDataUrl) => {
                  if (audioDataUrl) {
                    void new Audio(audioDataUrl).play()
                  } else {
                    speechSynthesis.speak(
                      new SpeechSynthesisUtterance(guided.word),
                    )
                  }
                })
            }
          >
            🔊 Hear the word
          </button>
          <p className="guided-letters">{guided.spelledLetters}</p>
          <p>
            Type the word correctly {guided.required} times to continue.
          </p>
          <p className="guided-sentence">
            {replacePracticeWord(
              guided.sentences[
                Math.min(
                  guided.completed,
                  guided.sentences.length - 1,
                )
              ],
              guided.word,
            )}
          </p>
          <p className="attempt-count">
            {guided.completed} of {guided.required} correct
          </p>
        </div>
      ) : (
        <>
          <p>
            The story guide will say one vocabulary word. Listen as many times
            as you need, then type its spelling.
          </p>
          <button
            type="button"
            className="quiz-listen-button"
            onClick={() => void replay()}
            disabled={busy}
          >
            🔊 Hear “Spell the word…” again
          </button>
        </>
      )}
      {feedback && <p className="quiz-feedback">{feedback}</p>}
      <form className="quiz-spelling-form" onSubmit={submit}>
        <label htmlFor="quiz-spelling">
          {guided ? 'Practice spelling' : 'Your spelling'}
        </label>
        <div>
          <input
            id="quiz-spelling"
            value={spelling}
            onChange={(event) => setSpelling(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
          />
          <button type="submit" disabled={busy || !spelling.trim()}>
            {guided ? 'Check my practice' : 'Check my spelling'}
          </button>
        </div>
      </form>
      {!guided && (
        <div className="quiz-attempt-actions">
          <span>
            {quiz.attempts === 0
              ? 'This is your first try.'
              : `${quiz.attempts} ${quiz.attempts === 1 ? 'attempt' : 'attempts'} so far.`}
          </span>
          {quiz.canGiveUp && (
            <button type="button" onClick={() => void giveUp()} disabled={busy}>
              I give up
            </button>
          )}
        </div>
      )}
    </>
  )
}

export function QuizPanel({
  quiz,
  onQuizChange,
  onComplete,
}: {
  quiz: Quiz
  onQuizChange: (quiz: Quiz) => void
  onComplete: (result: Extract<QuizAttemptResult, { status: 'completed' }>) => void
}) {
  const [selectedOption, setSelectedOption] = useState('')
  const [feedback, setFeedback] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  function applyResult(result: QuizAttemptResult) {
    if (result.status === 'completed') {
      onComplete(result)
    } else {
      onQuizChange(result.quiz)
    }
  }

  async function submitReadingAnswer(event: FormEvent) {
    event.preventDefault()
    if (!selectedOption) return
    setBusy(true)
    setError(undefined)
    try {
      const result = await window.spellingAdventure.submitQuizAnswer({
        quizId: quiz.id,
        answer: selectedOption,
      })
      if (result.correct && result.achievements.length === 0) {
        playSuccessJingle()
      } else {
        if (!result.correct) playIncorrectSound()
      }
      setFeedback(result.feedback)
      setSelectedOption('')
      applyResult(result)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The quiz answer could not be checked.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function skipReading() {
    setBusy(true)
    setError(undefined)
    try {
      const result = await window.spellingAdventure.skipQuiz({
        quizId: quiz.id,
      })
      setFeedback(result.feedback)
      applyResult(result)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The question could not be skipped.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="quiz-panel" aria-labelledby="quiz-title">
      <p className="chapter-label">Quiz break · Prompt {quiz.promptOrdinal}</p>
      {quiz.category === 'spelling' ? (
        <SpellingQuizPanel
          quiz={quiz}
          feedback={feedback}
          busy={busy}
          setBusy={setBusy}
          setFeedback={setFeedback}
          onResult={applyResult}
          onError={setError}
        />
      ) : (
        <>
          <p className="quiz-category">Reading comprehension</p>
          <h2 id="quiz-title">{quiz.question}</h2>
          <form onSubmit={submitReadingAnswer}>
            <fieldset disabled={busy}>
              <legend>Choose one answer</legend>
              {quiz.options.map((option) => (
                <label key={option.id} className="quiz-option">
                  <input
                    type="radio"
                    name="reading-quiz-answer"
                    value={option.id}
                    checked={selectedOption === option.id}
                    onChange={() => setSelectedOption(option.id)}
                  />
                  <span>{option.text}</span>
                </label>
              ))}
            </fieldset>
            {feedback && <p className="quiz-feedback">{feedback}</p>}
            <div className="quiz-reading-actions">
              <button type="submit" disabled={busy || !selectedOption}>
                Submit answer
              </button>
              {quiz.canSkip && (
                <button
                  type="button"
                  className="quiz-skip-button"
                  onClick={() => void skipReading()}
                  disabled={busy}
                >
                  Skip question
                </button>
              )}
            </div>
          </form>
        </>
      )}
      {busy && <p className="speech-status">Checking your answer…</p>}
      {error && <p className="error-message">{error}</p>}
    </section>
  )
}
