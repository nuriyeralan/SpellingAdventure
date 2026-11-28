import {
  appendFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs'
import path from 'node:path'

const MAX_LOG_BYTES = 5 * 1024 * 1024
let logPath: string | undefined

for (const stream of [process.stdout, process.stderr]) {
  stream?.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EPIPE') {
      writeDiagnostic('error', 'process-stream', error)
    }
  })
}

function formatValue(value: unknown): string {
  if (value instanceof Error) return value.stack ?? value.message
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function writeDiagnostic(
  level: 'info' | 'warning' | 'error',
  event: string,
  details?: unknown,
): void {
  if (!logPath) return
  try {
    const suffix =
      details === undefined ? '' : ` ${formatValue(details)}`
    appendFileSync(
      logPath,
      `${new Date().toISOString()} ${level.toUpperCase()} [${event}]${suffix}\n`,
      'utf8',
    )
  } catch {
    // Diagnostics must never affect application behavior.
  }
}

export function configureLogging(
  userDataDirectory: string,
  redirectConsole: boolean,
): void {
  const directory = path.join(userDataDirectory, 'logs')
  mkdirSync(directory, { recursive: true })
  logPath = path.join(directory, 'main.log')
  if (
    existsSync(logPath) &&
    statSync(logPath).size > MAX_LOG_BYTES
  ) {
    const previousPath = path.join(directory, 'main.previous.log')
    rmSync(previousPath, { force: true })
    renameSync(logPath, previousPath)
  }

  if (redirectConsole) {
    console.log = (...values: unknown[]) =>
      writeDiagnostic('info', 'console', values)
    console.info = (...values: unknown[]) =>
      writeDiagnostic('info', 'console', values)
    console.warn = (...values: unknown[]) =>
      writeDiagnostic('warning', 'console', values)
    console.error = (...values: unknown[]) =>
      writeDiagnostic('error', 'console', values)
  }
}

export const logInfo = (event: string, details?: unknown) =>
  writeDiagnostic('info', event, details)
export const logWarning = (event: string, details?: unknown) =>
  writeDiagnostic('warning', event, details)
export const logError = (event: string, details?: unknown) =>
  writeDiagnostic('error', event, details)
