import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import {
  artStylePresets,
  challengePacingOptions,
  colorMoods,
  encouragementStyles,
  visualDetailLevels,
  type ParentCoachMessage,
  type StudentProfile,
} from '../shared/studentProfile'

function label(value: string): string {
  return value
    .split('-')
    .map((part) => part[0].toLocaleUpperCase() + part.slice(1))
    .join(' ')
}

function RangeField({
  title,
  value,
  onChange,
}: {
  title: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <label className="profile-range-field">
      <span>{title}</span>
      <strong>{value}</strong>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

export function StudentProfileDialog({
  onClose,
}: {
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const [profile, setProfile] = useState<StudentProfile>()
  const [draft, setDraft] = useState<StudentProfile>()
  const [messages, setMessages] = useState<ParentCoachMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [status, setStatus] = useState<string>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    void window.spellingAdventure
      .getStudentProfileState()
      .then((state) => {
        setProfile(state.profile)
        const latestProposal = [...state.messages]
          .reverse()
          .find((message) => message.proposal)
          ?.proposal
        setDraft(latestProposal ?? state.profile)
        setMessages(state.messages)
      })
      .catch((caughtError: unknown) =>
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'The student profile could not be loaded.',
        ),
      )
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending])

  function updateDraft(
    update: (current: StudentProfile) => StudentProfile,
  ) {
    setDraft((current) => current ? update(current) : current)
    setStatus(undefined)
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault()
    const message = chatInput.trim()
    if (!message) return
    const temporaryMessage: ParentCoachMessage = {
      id: -Date.now(),
      role: 'user',
      content: message,
      createdAt: new Date().toISOString(),
    }
    setMessages((current) => [...current, temporaryMessage])
    setChatInput('')
    setIsSending(true)
    setError(undefined)
    try {
      const response =
        await window.spellingAdventure.sendParentCoachMessage({ message })
      setMessages((current) => [
        ...current.filter((item) => item.id !== temporaryMessage.id),
        temporaryMessage,
        response.message,
      ])
      if (response.message.proposal) {
        setDraft(response.message.proposal)
        setStatus('A new proposal is ready for your review. Nothing has been applied yet.')
      }
    } catch (caughtError) {
      setMessages((current) =>
        current.filter((item) => item.id !== temporaryMessage.id),
      )
      setChatInput(message)
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The configuration coach could not respond.',
      )
    } finally {
      setIsSending(false)
    }
  }

  async function applyProfile() {
    if (!draft) return
    setIsApplying(true)
    setError(undefined)
    try {
      const applied = await window.spellingAdventure.applyStudentProfile({
        profile: draft,
      })
      setProfile(applied)
      setDraft(applied)
      setStatus('Student profile applied. New agent requests will use these settings.')
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The student profile could not be saved.',
      )
    } finally {
      setIsApplying(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="student-profile-dialog"
      aria-labelledby="student-profile-title"
      onClose={onClose}
    >
      <div className="student-profile-content">
        <header>
          <div>
            <p className="chapter-label">Parent configuration</p>
            <h2 id="student-profile-title">Student Profile Coach</h2>
            <p>
              Discuss goals with the coach, review its proposal, then explicitly
              apply the settings. Ctrl+Shift-click is hidden access, not security.
            </p>
          </div>
          <button
            type="button"
            className="dialog-close"
            aria-label="Close parent configuration"
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </header>

        <div className="student-profile-layout">
          <section className="profile-coach-chat">
            <h3>Configuration discussion</h3>
            <p className="profile-help">
              The coach may run read-only SELECT queries against local learning
              telemetry. Ask it to explain evidence before recommending changes.
            </p>
            <div className="profile-chat-messages" aria-live="polite">
              {messages.length === 0 && (
                <p className="profile-empty-chat">
                  Try: “Review the learning history and help me decide whether
                  this student needs more support with reading or writing.”
                </p>
              )}
              {messages.map((message) => (
                <article key={message.id} className={message.role}>
                  <strong>{message.role === 'user' ? 'Parent' : 'Coach'}</strong>
                  <p>{message.content}</p>
                  {message.proposal && <span>Structured proposal attached</span>}
                </article>
              ))}
              {isSending && <p className="speech-status">Coach is reviewing…</p>}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={sendMessage}>
              <label htmlFor="parent-coach-message">Message the coach</label>
              <textarea
                id="parent-coach-message"
                rows={5}
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                maxLength={4000}
                disabled={isSending}
                placeholder="Describe goals, concerns, preferences, or ask the coach to examine a specific trend."
              />
              <button
                type="submit"
                disabled={isSending || !chatInput.trim()}
              >
                Send
              </button>
            </form>
          </section>

          <section className="profile-settings">
            <div className="profile-settings-heading">
              <div>
                <h3>Review student settings</h3>
                <p>
                  Edit any proposed value before applying it.
                </p>
              </div>
              {profile && draft && JSON.stringify(profile) !== JSON.stringify(draft) && (
                <span className="profile-unsaved">Not applied</span>
              )}
            </div>
            {!draft ? (
              <p>Loading settings…</p>
            ) : (
              <>
                <fieldset>
                  <legend>Illustration</legend>
                  <label>
                    Art style
                    <select
                      value={draft.artStylePreset}
                      onChange={(event) =>
                        updateDraft((current) => ({
                          ...current,
                          artStylePreset:
                            event.target.value as StudentProfile['artStylePreset'],
                        }))
                      }
                    >
                      {artStylePresets.map((value) => (
                        <option key={value} value={value}>{label(value)}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Color mood
                    <select
                      value={draft.colorMood}
                      onChange={(event) =>
                        updateDraft((current) => ({
                          ...current,
                          colorMood:
                            event.target.value as StudentProfile['colorMood'],
                        }))
                      }
                    >
                      {colorMoods.map((value) => (
                        <option key={value} value={value}>{label(value)}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Visual detail
                    <select
                      value={draft.visualDetail}
                      onChange={(event) =>
                        updateDraft((current) => ({
                          ...current,
                          visualDetail:
                            event.target.value as StudentProfile['visualDetail'],
                        }))
                      }
                    >
                      {visualDetailLevels.map((value) => (
                        <option key={value} value={value}>{label(value)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="profile-wide-field">
                    Custom art guidance
                    <textarea
                      rows={3}
                      value={draft.customArtGuidance}
                      onChange={(event) =>
                        updateDraft((current) => ({
                          ...current,
                          customArtGuidance: event.target.value,
                        }))
                      }
                      maxLength={2000}
                    />
                  </label>
                </fieldset>

                <fieldset>
                  <legend>Learning emphasis</legend>
                  <RangeField
                    title="Reading emphasis"
                    value={draft.readingEmphasis}
                    onChange={(value) =>
                      updateDraft((current) => ({
                        ...current,
                        readingEmphasis: value,
                      }))
                    }
                  />
                  <RangeField
                    title="Writing emphasis"
                    value={draft.writingEmphasis}
                    onChange={(value) =>
                      updateDraft((current) => ({
                        ...current,
                        writingEmphasis: value,
                      }))
                    }
                  />
                  <RangeField
                    title="Spelling quiz percentage"
                    value={draft.spellingQuizPercent}
                    onChange={(value) =>
                      updateDraft((current) => ({
                        ...current,
                        spellingQuizPercent: value,
                      }))
                    }
                  />
                  <label>
                    Encouragement style
                    <select
                      value={draft.encouragementStyle}
                      onChange={(event) =>
                        updateDraft((current) => ({
                          ...current,
                          encouragementStyle:
                            event.target.value as StudentProfile['encouragementStyle'],
                        }))
                      }
                    >
                      {encouragementStyles.map((value) => (
                        <option key={value} value={value}>{label(value)}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Challenge pacing
                    <select
                      value={draft.challengePacing}
                      onChange={(event) =>
                        updateDraft((current) => ({
                          ...current,
                          challengePacing:
                            event.target.value as StudentProfile['challengePacing'],
                        }))
                      }
                    >
                      {challengePacingOptions.map((value) => (
                        <option key={value} value={value}>{label(value)}</option>
                      ))}
                    </select>
                  </label>
                </fieldset>

                <details className="profile-advanced-instructions">
                  <summary>Advanced additive agent instructions</summary>
                  <p>
                    These supplement—but cannot override—permanent safety,
                    curriculum, fidelity, and schema requirements.
                  </p>
                  {(
                    [
                      ['storyGuide', 'Story guide'],
                      ['educator', 'Writing and spelling educator'],
                      ['illustrator', 'Illustrator'],
                      ['quizGuide', 'Quiz guide'],
                      ['curriculumReviewer', 'Curriculum reviewer'],
                    ] as const
                  ).map(([key, title]) => (
                    <label key={key}>
                      {title}
                      <textarea
                        rows={4}
                        value={draft.additiveInstructions[key]}
                        onChange={(event) =>
                          updateDraft((current) => ({
                            ...current,
                            additiveInstructions: {
                              ...current.additiveInstructions,
                              [key]: event.target.value,
                            },
                          }))
                        }
                        maxLength={4000}
                      />
                    </label>
                  ))}
                </details>
                <div className="profile-apply-actions">
                  <button
                    type="button"
                    onClick={() => void applyProfile()}
                    disabled={isApplying}
                  >
                    {isApplying ? 'Applying…' : 'Apply student profile'}
                  </button>
                  {profile && (
                    <button
                      type="button"
                      className="profile-revert-button"
                      onClick={() => {
                        setDraft(profile)
                        setStatus('Unapplied edits were discarded.')
                      }}
                      disabled={isApplying}
                    >
                      Revert unapplied edits
                    </button>
                  )}
                </div>
              </>
            )}
            {status && <p className="success-message">{status}</p>}
            {error && <p className="error-message">{error}</p>}
          </section>
        </div>
      </div>
    </dialog>
  )
}
