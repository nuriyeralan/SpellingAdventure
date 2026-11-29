import { useEffect, useState } from 'react'
import type {
  AdventureSnapshot,
  SavedAdventureSummary,
} from '../shared/learning'
import { GRADE_LEVELS } from '../shared/grade'

export function AdventureHome({
  gradeLevel,
  onGradeLevelChange,
  onOpen,
  onAchievements,
  onParentConfiguration,
}: {
  gradeLevel: number
  onGradeLevelChange: (gradeLevel: number) => void
  onOpen: (adventure: AdventureSnapshot) => void
  onAchievements: () => void
  onParentConfiguration: () => void
}) {
  const [adventures, setAdventures] = useState<SavedAdventureSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [openingId, setOpeningId] = useState<string>()
  const [confirmArchiveId, setConfirmArchiveId] = useState<string>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    void window.spellingAdventure
      .listAdventures()
      .then(setAdventures)
      .catch((caughtError: unknown) => {
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Saved adventures could not be loaded.',
        )
      })
      .finally(() => setIsLoading(false))
  }, [])

  async function embark() {
    setOpeningId('new')
    setError(undefined)
    try {
      onOpen(await window.spellingAdventure.createAdventure({ gradeLevel }))
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'A new adventure could not be started.',
      )
      setOpeningId(undefined)
    }
  }

  async function resume(adventureId: string) {
    setOpeningId(adventureId)
    setError(undefined)
    try {
      onOpen(await window.spellingAdventure.resumeAdventure({ adventureId }))
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'That adventure could not be opened.',
      )
      setOpeningId(undefined)
    }
  }

  async function archive(adventureId: string) {
    setOpeningId(adventureId)
    setError(undefined)
    try {
      await window.spellingAdventure.archiveAdventure({ adventureId })
      const archivedAt = new Date().toISOString()
      setAdventures((current) =>
        current.map((adventure) =>
          adventure.id === adventureId
            ? { ...adventure, archivedAt }
            : adventure,
        ),
      )
      setConfirmArchiveId(undefined)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'That adventure could not be archived.',
      )
    } finally {
      setOpeningId(undefined)
    }
  }

  return (
    <main className="home-screen">
      <header className="app-header">
        <div>
          <p className="eyebrow">Creative reading & spelling</p>
          <h1>Spelling Adventure</h1>
        </div>
        <button
          type="button"
          className="achievements-button"
          onClick={(event) => {
            if (event.ctrlKey && event.shiftKey) {
              onParentConfiguration()
            } else {
              onAchievements()
            }
          }}
        >
          🏆 My Achievements
        </button>
      </header>

      <section className="embark-card">
        <div>
          <p className="chapter-label">A brand-new story</p>
          <h2>Embark on an adventure</h2>
          <p>Create a new world shaped by your own ideas.</p>
        </div>
        <div className="embark-actions">
          <label className="grade-control">
            Starting grade suggestion
            <select
              value={gradeLevel}
              onChange={(event) => onGradeLevelChange(Number(event.target.value))}
              disabled={Boolean(openingId)}
            >
              {GRADE_LEVELS.map((grade) => (
                <option key={grade} value={grade}>
                  Grade {grade}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => void embark()} disabled={Boolean(openingId)}>
            {openingId === 'new' ? 'Opening…' : 'Embark Adventure'}
          </button>
        </div>
      </section>

      <section className="saved-adventures">
        <div>
          <p className="chapter-label">Continue where you left off</p>
          <h2>Saved adventures</h2>
        </div>
        {isLoading && <p>Finding your adventures…</p>}
        {!isLoading && adventures.length === 0 && (
          <p className="empty-adventures">
            Your completed scenes will appear here automatically.
          </p>
        )}
        <div className="adventure-list">
          {adventures.map((adventure) => (
            <article
              key={adventure.id}
              className={adventure.archivedAt ? 'archived' : undefined}
            >
              <div>
                <h3>{adventure.title}</h3>
                <p>
                  {adventure.sceneCount}{' '}
                  {adventure.sceneCount === 1 ? 'scene' : 'scenes'} · Grade{' '}
                  {adventure.gradeLevel} · Last played{' '}
                  {new Date(adventure.updatedAt).toLocaleDateString()}
                  {adventure.archivedAt ? ' · Archived' : ''}
                </p>
              </div>
              <div className="adventure-actions">
                {!adventure.archivedAt && (
                  <>
                    <button
                      type="button"
                      onClick={() => void resume(adventure.id)}
                      disabled={Boolean(openingId)}
                    >
                      {openingId === adventure.id ? 'Opening…' : 'Resume'}
                    </button>
                    {confirmArchiveId === adventure.id ? (
                      <>
                        <button
                          type="button"
                          className="archive-confirm"
                          onClick={() => void archive(adventure.id)}
                          disabled={Boolean(openingId)}
                        >
                          Confirm archive
                        </button>
                        <button
                          type="button"
                          className="archive-cancel"
                          onClick={() => setConfirmArchiveId(undefined)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="archive-button"
                        onClick={() => setConfirmArchiveId(adventure.id)}
                      >
                        Archive
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
        {error && <p className="error-message">{error}</p>}
      </section>
    </main>
  )
}
