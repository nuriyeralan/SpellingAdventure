import { useEffect, useRef, useState } from 'react'
import type { ParentReport } from '../shared/learning'

function formatNumber(value: number | null, digits = 1): string {
  return value === null ? 'Not enough data' : value.toFixed(digits)
}

function TrendBars({
  values,
}: {
  values: Array<{ label: string; value: number; detail: string }>
}) {
  const maximum = Math.max(1, ...values.map((entry) => entry.value))
  if (values.length === 0) return <p>No data has been recorded in this period.</p>

  return (
    <div className="trend-bars">
      {values.map((entry) => (
        <div className="trend-row" key={entry.label}>
          <span>{entry.label}</span>
          <div>
            <i style={{ width: `${Math.max(3, (entry.value / maximum) * 100)}%` }} />
          </div>
          <strong>{entry.detail}</strong>
        </div>
      ))}
    </div>
  )
}

export function ParentReportDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [report, setReport] = useState<ParentReport>()
  const [error, setError] = useState<string>()
  const [confirmReset, setConfirmReset] = useState(false)
  const [isResetting, setIsResetting] = useState(false)

  async function loadReport() {
    try {
      setReport(await window.spellingAdventure.getParentReport())
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The parent report could not be loaded.',
      )
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    void window.spellingAdventure
      .getParentReport()
      .then(setReport)
      .catch((caughtError: unknown) => {
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : 'The parent report could not be loaded.',
        )
      })
  }, [])

  async function resetAnalytics() {
    setIsResetting(true)
    setError(undefined)
    try {
      await window.spellingAdventure.resetAnalytics()
      setConfirmReset(false)
      await loadReport()
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Analytics could not be reset.',
      )
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="parent-report-dialog"
      aria-labelledby="parent-report-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="parent-report-content">
        <button
          type="button"
          className="dialog-close"
          aria-label="Close parent report"
          onClick={() => dialogRef.current?.close()}
        >
          ×
        </button>
        <p className="chapter-label">Local learning analytics</p>
        <h2 id="parent-report-title">Parent analytics</h2>

        {!report && !error && <p>Preparing the report…</p>}
        {error && <p className="error-message">{error}</p>}
        {report && (
          <>
            <div className="report-period">
              Reporting activity since {report.analyticsSince}
            </div>
            <section className="report-metrics" aria-label="Learning summary">
              <article>
                <strong>{report.scenesPresented}</strong>
                <span>Scenes explored</span>
              </article>
              <article>
                <strong>{formatNumber(report.averageEstimatedGrade)}</strong>
                <span>Estimated reading grade</span>
              </article>
              <article>
                <strong>
                  {report.spellingAccuracy === null
                    ? 'No attempts'
                    : `${Math.round(report.spellingAccuracy * 100)}%`}
                </strong>
                <span>Spelling accuracy</span>
              </article>
              <article>
                <strong>{report.workshopsOpened}</strong>
                <span>Word workshops opened</span>
              </article>
              <article>
                <strong>{report.wordsPronounced}</strong>
                <span>Pronunciation requests</span>
              </article>
              <article>
                <strong>{formatNumber(report.averageComplexity)}</strong>
                <span>Response complexity</span>
              </article>
            </section>

            <section className="report-section">
              <h3>Pronunciation requests over time</h3>
              <p>Tracks how often help was requested and how many unique words were involved.</p>
              <TrendBars
                values={report.pronunciationsByDay.map((day) => ({
                  label: day.date,
                  value: day.requests,
                  detail: `${day.requests} requests · ${day.uniqueWords} unique`,
                }))}
              />
            </section>

            <section className="report-section">
              <h3>Complexity of words presented</h3>
              <TrendBars
                values={report.presentedComplexityByDay.map((day) => ({
                  label: day.date,
                  value: day.averageComplexity,
                  detail: `${day.averageComplexity.toFixed(1)} average · ${day.wordsPresented} words`,
                }))}
              />
            </section>

            <section className="report-section">
              <h3>Complexity where help was requested</h3>
              <TrendBars
                values={report.assistedComplexityByDay.map((day) => ({
                  label: day.date,
                  value: day.averageComplexity ?? 0,
                  detail: `${formatNumber(day.averageComplexity)} average · ${day.interactions} interactions`,
                }))}
              />
            </section>

            <section className="report-section">
              <h3>Student response complexity and grade trend</h3>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Responses</th>
                    <th>Complexity</th>
                    <th>Grade estimate</th>
                  </tr>
                </thead>
                <tbody>
                  {report.responseComplexityByDay.map((day) => (
                    <tr key={day.date}>
                      <td>{day.date}</td>
                      <td>{day.responses}</td>
                      <td>{day.averageComplexity.toFixed(1)}</td>
                      <td>{day.averageGrade.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="report-section">
              <h3>Repeated words and variations</h3>
              {report.repeatedWords.length === 0 ? (
                <p>No words have required repeated help in this period.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Canonical word</th>
                      <th>Observed forms</th>
                      <th>Pronunciations</th>
                      <th>Workshops</th>
                      <th>Complexity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.repeatedWords.map((word) => (
                      <tr key={word.canonicalWord}>
                        <td>{word.canonicalWord}</td>
                        <td>{word.variants.join(', ')}</td>
                        <td>{word.pronunciations}</td>
                        <td>{word.workshops}</td>
                        <td>{formatNumber(word.averageComplexity)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="report-section">
              <h3>Words needing spelling practice</h3>
              {report.wordsNeedingPractice.length === 0 ? (
                <p>No spelling difficulties have been recorded in this period.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Word</th>
                      <th>Attempts</th>
                      <th>Correct</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.wordsNeedingPractice.map((word) => (
                      <tr key={word.word}>
                        <td>{word.word}</td>
                        <td>{word.attempts}</td>
                        <td>{word.correctAttempts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="analytics-reset">
              <h3>Reset analytics baseline</h3>
              <p>
                Resetting starts a new reporting and adaptation period. Saved adventures and
                historical records are preserved and never deleted.
              </p>
              {confirmReset ? (
                <div>
                  <button
                    type="button"
                    className="danger-button"
                    disabled={isResetting}
                    onClick={() => void resetAnalytics()}
                  >
                    {isResetting ? 'Resetting…' : 'Confirm new baseline'}
                  </button>
                  <button type="button" onClick={() => setConfirmReset(false)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmReset(true)}>
                  Reset analytics
                </button>
              )}
            </section>
          </>
        )}
      </div>
    </dialog>
  )
}
