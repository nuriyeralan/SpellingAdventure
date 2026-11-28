import { useEffect, useRef, useState } from 'react'
import type {
  AchievementAward,
  AchievementSummary,
} from '../shared/achievements'

function playAchievementJingle() {
  try {
    const context = new AudioContext()
    const frequencies = [523.25, 659.25, 783.99]
    const now = context.currentTime
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, now + index * 0.13)
      gain.gain.linearRampToValueAtTime(
        0.12,
        now + index * 0.13 + 0.02,
      )
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + index * 0.13 + 0.38,
      )
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now + index * 0.13)
      oscillator.stop(now + index * 0.13 + 0.4)
    })
    window.setTimeout(() => void context.close(), 1_000)
  } catch {
    // Audio celebration is optional; the visual award remains accessible.
  }
}

export function AchievementToast({
  award,
  onDismiss,
}: {
  award: AchievementAward
  onDismiss: () => void
}) {
  useEffect(() => {
    playAchievementJingle()
    const timeout = window.setTimeout(onDismiss, 5_500)
    return () => window.clearTimeout(timeout)
  }, [award.code, award.awardedAt, onDismiss])

  return (
    <aside className="achievement-toast" aria-live="polite">
      <span className="achievement-toast-icon" aria-hidden="true">
        {award.icon}
      </span>
      <div>
        <p>Achievement earned</p>
        <h2>{award.title}</h2>
        <span>{award.description}</span>
        {award.totalCount > 1 && (
          <strong>Earned {award.totalCount} times</strong>
        )}
      </div>
      <button type="button" aria-label="Dismiss achievement" onClick={onDismiss}>
        ×
      </button>
    </aside>
  )
}

export function AchievementsDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [achievements, setAchievements] = useState<AchievementSummary[]>([])
  const [error, setError] = useState<string>()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    void window.spellingAdventure
      .getAchievements()
      .then((items) =>
        setAchievements(
          [...items].sort(
            (left, right) =>
              Number(right.totalCount > 0) -
                Number(left.totalCount > 0) ||
              left.category.localeCompare(right.category) ||
              left.title.localeCompare(right.title),
          ),
        ),
      )
      .catch((caughtError: unknown) =>
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'Achievements could not be loaded.',
        ),
      )
  }, [])

  const unlocked = achievements.filter(
    (achievement) => achievement.totalCount > 0,
  )
  const totalAwards = achievements.reduce(
    (total, achievement) => total + achievement.totalCount,
    0,
  )

  return (
    <dialog
      ref={dialogRef}
      className="achievements-dialog"
      aria-labelledby="achievements-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="achievements-content">
        <button
          type="button"
          className="dialog-close"
          aria-label="Close achievements"
          onClick={() => dialogRef.current?.close()}
        >
          ×
        </button>
        <p className="chapter-label">Your accomplishments</p>
        <h2 id="achievements-title">My Achievements</h2>
        <p className="achievement-summary">
          {unlocked.length} of {achievements.length} achievements unlocked ·{' '}
          {totalAwards} total awards
        </p>
        {error && <p className="error-message">{error}</p>}
        <div className="achievement-grid">
          {achievements.map((achievement) => (
            <article
              key={achievement.code}
              className={achievement.totalCount > 0 ? 'unlocked' : 'locked'}
            >
              <span aria-hidden="true">{achievement.icon}</span>
              <div>
                <h3>{achievement.title}</h3>
                <p>{achievement.description}</p>
                <small>{achievement.category}</small>
              </div>
              <strong>
                {achievement.totalCount > 0
                  ? `×${achievement.totalCount}`
                  : 'Locked'}
              </strong>
            </article>
          ))}
        </div>
      </div>
    </dialog>
  )
}
