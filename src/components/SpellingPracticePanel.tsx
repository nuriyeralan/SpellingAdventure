import { useEffect, useRef, useState, type FormEvent } from 'react'
import type {
  SpellingPractice,
  SpellingRetryResult,
} from '../shared/learning'

const TARGET_SAMPLE_RATE = 16_000
const MAX_RECORDING_MILLISECONDS = 8_000

interface RecordingSession {
  context: AudioContext
  stream: MediaStream
  source: MediaStreamAudioSourceNode
  processor: ScriptProcessorNode
  mutedOutput: GainNode
  chunks: Float32Array[]
  sampleRate: number
}

function downsample(input: Float32Array, inputSampleRate: number): number[] {
  if (inputSampleRate === TARGET_SAMPLE_RATE) return Array.from(input)

  const ratio = inputSampleRate / TARGET_SAMPLE_RATE
  const outputLength = Math.floor(input.length / ratio)
  const output = new Array<number>(outputLength)
  for (let outputIndex = 0; outputIndex < outputLength; outputIndex += 1) {
    const start = Math.floor(outputIndex * ratio)
    const end = Math.max(start + 1, Math.floor((outputIndex + 1) * ratio))
    let total = 0
    for (let inputIndex = start; inputIndex < end; inputIndex += 1) {
      total += input[inputIndex] ?? 0
    }
    output[outputIndex] = total / (end - start)
  }
  return output
}

function mergeChunks(chunks: Float32Array[]): Float32Array {
  const length = chunks.reduce((total, chunk) => total + chunk.length, 0)
  const merged = new Float32Array(length)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

function closeRecordingSession(session: RecordingSession): void {
  session.processor.onaudioprocess = null
  session.source.disconnect()
  session.processor.disconnect()
  session.mutedOutput.disconnect()
  session.stream.getTracks().forEach((track) => track.stop())
  void session.context.close()
}

function replacePracticeWord(sentence: string, word: string): string {
  const index = sentence.toLocaleLowerCase().indexOf(word.toLocaleLowerCase())
  if (index < 0) return sentence
  return `${sentence.slice(0, index)}________${sentence.slice(index + word.length)}`
}

function OriginalMessage({ practice }: { practice: SpellingPractice }) {
  const misspellings = new Set(
    practice.misspellings.map((word) => word.typedWord.toLocaleLowerCase()),
  )
  const tokens = practice.originalMessage.split(
    /(\p{L}+(?:['’-]\p{L}+)*)/gu,
  )

  return (
    <aside className="original-message">
      <h3>Your original idea</h3>
      <blockquote>
        {tokens.map((token, index) =>
          misspellings.has(token.toLocaleLowerCase()) ? (
            <mark key={`${token}-${index}`}>{token}</mark>
          ) : (
            <span key={`${token}-${index}`}>{token}</span>
          ),
        )}
      </blockquote>
      <p>Highlighted words are the spellings the learning guide is checking.</p>
    </aside>
  )
}

export function SpellingPracticePanel({
  practice,
  onResult,
}: {
  practice: SpellingPractice
  onResult: (result: SpellingRetryResult) => void
}) {
  const [spellings, setSpellings] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState(practice.capability.feedback)
  const [busyWordId, setBusyWordId] = useState<string>()
  const [recordingWordId, setRecordingWordId] = useState<string>()
  const [microphoneLevel, setMicrophoneLevel] = useState(0)
  const [speechStatus, setSpeechStatus] = useState<string>()
  const [processingMessage, setProcessingMessage] = useState<string>()
  const [error, setError] = useState<string>()
  const recordingRef = useRef<RecordingSession | undefined>(undefined)
  const recordingTimeoutRef = useRef<number | undefined>(undefined)
  const processingTimerRef = useRef<number | undefined>(undefined)
  const lastLevelUpdateRef = useRef(0)

  useEffect(
    () => () => {
      window.clearTimeout(recordingTimeoutRef.current)
      window.clearTimeout(processingTimerRef.current)
      const session = recordingRef.current
      if (session) closeRecordingSession(session)
    },
    [],
  )

  function beginChecking(initialMessage: string) {
    window.clearTimeout(processingTimerRef.current)
    setProcessingMessage(initialMessage)
    processingTimerRef.current = window.setTimeout(() => {
      setProcessingMessage(
        'The spelling check is complete. The story guide may now be preparing the next narration and illustration…',
      )
    }, 1_500)
  }

  function finishChecking() {
    window.clearTimeout(processingTimerRef.current)
    setProcessingMessage(undefined)
  }

  async function submitSpelling(event: FormEvent, wordId: string) {
    event.preventDefault()
    const spelling = spellings[wordId]?.trim()
    if (!spelling) return

    setBusyWordId(wordId)
    setError(undefined)
    beginChecking('Checking your spelling…')
    try {
      const result = await window.spellingAdventure.retrySpelling({
        attemptId: practice.attemptId,
        wordId,
        spelling,
      })
      setFeedback(result.feedback)
      setSpellings((current) => ({ ...current, [wordId]: '' }))
      onResult(result)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The spelling attempt could not be checked.',
      )
    } finally {
      finishChecking()
      setBusyWordId(undefined)
    }
  }

  async function submitGuidedPractice(
    event: FormEvent,
    word: SpellingPractice['misspellings'][number],
  ) {
    event.preventDefault()
    const spelling = spellings[word.id]?.trim()
    if (!spelling) return

    setBusyWordId(word.id)
    setError(undefined)
    beginChecking(
      word.guidedPractice?.completed ===
        (word.guidedPractice?.required ?? 0) - 1
        ? 'Checking your final practice spelling…'
        : 'Checking your practice spelling…',
    )
    try {
      const result = await window.spellingAdventure.submitGuidedPractice({
        attemptId: practice.attemptId,
        wordId: word.id,
        spelling,
      })
      setFeedback(result.feedback)
      setSpellings((current) => ({ ...current, [word.id]: '' }))
      onResult(result)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The practice word could not be checked.',
      )
    } finally {
      finishChecking()
      setBusyWordId(undefined)
    }
  }

  async function startRecording(wordId: string) {
    setError(undefined)
    setSpeechStatus('Opening the microphone…')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      const context = new AudioContext()
      await context.resume()
      const source = context.createMediaStreamSource(stream)
      const processor = context.createScriptProcessor(4096, 1, 1)
      const mutedOutput = context.createGain()
      mutedOutput.gain.value = 0
      const chunks: Float32Array[] = []
      const session: RecordingSession = {
        context,
        stream,
        source,
        processor,
        mutedOutput,
        chunks,
        sampleRate: context.sampleRate,
      }
      recordingRef.current = session

      processor.onaudioprocess = (event) => {
        const samples = event.inputBuffer.getChannelData(0)
        chunks.push(new Float32Array(samples))
        const now = performance.now()
        if (now - lastLevelUpdateRef.current > 80) {
          const rootMeanSquare = Math.sqrt(
            samples.reduce(
              (total, sample) => total + sample * sample,
              0,
            ) / samples.length,
          )
          setMicrophoneLevel(Math.min(1, rootMeanSquare * 12))
          lastLevelUpdateRef.current = now
        }
      }
      source.connect(processor)
      processor.connect(mutedOutput)
      mutedOutput.connect(context.destination)

      setRecordingWordId(wordId)
      setSpeechStatus('Listening… say the word clearly.')
      recordingTimeoutRef.current = window.setTimeout(
        () => void stopRecording(),
        MAX_RECORDING_MILLISECONDS,
      )
    } catch (caughtError) {
      const session = recordingRef.current
      if (session) closeRecordingSession(session)
      recordingRef.current = undefined
      setSpeechStatus(undefined)
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Microphone access is unavailable.',
      )
    }
  }

  async function stopRecording() {
    window.clearTimeout(recordingTimeoutRef.current)
    const session = recordingRef.current
    const wordId = recordingWordId
    if (!session || !wordId) return

    recordingRef.current = undefined
    setRecordingWordId(undefined)
    setMicrophoneLevel(0)
    setBusyWordId(wordId)
    setSpeechStatus('Preparing your recording…')

    const samples = downsample(
      mergeChunks(session.chunks),
      session.sampleRate,
    )
    closeRecordingSession(session)

    try {
      setSpeechStatus(
        'Understanding your word… The first time may take a few minutes.',
      )
      const result = await window.spellingAdventure.speakSpelling({
        attemptId: practice.attemptId,
        wordId,
        samples,
      })
      setFeedback(result.feedback)
      onResult(result)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The spoken word could not be understood.',
      )
    } finally {
      setSpeechStatus(undefined)
      setBusyWordId(undefined)
    }
  }

  return (
    <section className="spelling-practice" aria-labelledby="spelling-practice-title">
      <p className="chapter-label">Idea workshop</p>
      <h2 id="spelling-practice-title">Give these words another try</h2>
      <p>{feedback}</p>
      <OriginalMessage practice={practice} />
      <ul className="strength-list">
        {practice.capability.strengths.map((strength) => (
          <li key={strength}>{strength}</li>
        ))}
      </ul>

      <div className="spelling-words">
        {practice.misspellings.map((word) => (
          <form
            key={word.id}
            className="spelling-word"
            onSubmit={(event) =>
              word.guidedPractice
                ? void submitGuidedPractice(event, word)
                : void submitSpelling(event, word.id)
            }
          >
            {word.guidedPractice ? (
              <div className="guided-spelling">
                <p className="guided-heading">
                  You meant <strong>{word.guidedPractice.word}</strong>.
                </p>
                <button
                  type="button"
                  className="hear-practice-word"
                  onClick={() =>
                    void window.spellingAdventure
                      .synthesizeSpeech({ text: word.guidedPractice!.word })
                      .then((audioDataUrl) => {
                        if (audioDataUrl) void new Audio(audioDataUrl).play()
                      })
                  }
                >
                  🔊 Hear the word
                </button>
                <p
                  className="guided-letters"
                  aria-label={`${word.guidedPractice.word}, spelled by letter`}
                >
                  {word.guidedPractice.spelledLetters}
                </p>
                <p>
                  Type the missing word to complete each sentence. You must spell it
                  correctly {word.guidedPractice.required} times.
                </p>
                <p className="guided-sentence">
                  {replacePracticeWord(
                    word.guidedPractice.sentences[
                      Math.min(
                        word.guidedPractice.completed,
                        word.guidedPractice.sentences.length - 1,
                      )
                    ],
                    word.guidedPractice.word,
                  )}
                </p>
                <p className="attempt-count">
                  {word.guidedPractice.completed} of{' '}
                  {word.guidedPractice.required} correct
                </p>
              </div>
            ) : (
              <label htmlFor={`spelling-${word.id}`}>
                You wrote <strong>{word.typedWord}</strong>. Listen to its sounds
                and try spelling the word again.
              </label>
            )}
            <div>
              <input
                id={`spelling-${word.id}`}
                value={spellings[word.id] ?? ''}
                onChange={(event) =>
                  setSpellings((current) => ({
                    ...current,
                    [word.id]: event.target.value,
                  }))
                }
                autoComplete="off"
                spellCheck={false}
                disabled={Boolean(busyWordId)}
              />
              <button
                type="submit"
                disabled={Boolean(busyWordId) || !spellings[word.id]?.trim()}
              >
                {word.guidedPractice ? 'Check my practice' : 'Check my spelling'}
              </button>
            </div>
            {!word.guidedPractice && (
              <>
                <p className="attempt-count">
                  {word.attempts === 0
                    ? 'Your first retry is a fresh start.'
                    : `${word.attempts} ${word.attempts === 1 ? 'attempt' : 'attempts'} so far.`}
                </p>
                {word.speechAvailable && (
                  <>
                    <button
                      type="button"
                      className={
                        recordingWordId === word.id
                          ? 'recording-button active'
                          : 'recording-button'
                      }
                      onClick={() =>
                        recordingWordId === word.id
                          ? void stopRecording()
                          : void startRecording(word.id)
                      }
                      disabled={
                        Boolean(busyWordId) ||
                        Boolean(
                          recordingWordId && recordingWordId !== word.id,
                        )
                      }
                    >
                      {recordingWordId === word.id
                        ? '■ Stop and check my word'
                        : busyWordId === word.id
                          ? 'Understanding your word…'
                          : '● Say the word instead'}
                    </button>
                    {recordingWordId === word.id && (
                      <div
                        className="microphone-meter"
                        role="meter"
                        aria-label="Microphone input level"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(microphoneLevel * 100)}
                      >
                        <i style={{ width: `${microphoneLevel * 100}%` }} />
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </form>
        ))}
      </div>

      {processingMessage && (
        <div className="learning-processing" role="status" aria-live="polite">
          <span className="processing-spinner" aria-hidden="true" />
          <div>
            <strong>{processingMessage}</strong>
            <p>
              Keep this window open. Preparing a validated passage and generated
              picture can take a little while.
            </p>
          </div>
        </div>
      )}
      {speechStatus && (
        <p className="speech-status" aria-live="polite">
          {speechStatus}
        </p>
      )}
      <p className="privacy-note">
        Speech is transcribed locally. Audio is not stored or sent to the agent.
        The speech model downloads once on first use.
      </p>
      {error && <p className="error-message">{error}</p>}
    </section>
  )
}
