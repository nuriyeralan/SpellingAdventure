import { copyFileSync, mkdirSync } from 'node:fs'
import { userInfo } from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { LearningDatabase } from './learningDatabase.js'

const SMB_ROOT =
  process.env.SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT?.trim()
const WINDOWS_ROOT =
  process.env.SPELLING_ADVENTURE_ANALYTICS_WINDOWS_ROOT?.trim()
const SYNC_TIMEOUT_MS = 30_000

function runCommand(
  executable: string,
  args: string[],
  allowFailure = false,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const process = spawn(executable, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    })
    let standardError = ''
    process.stderr.setEncoding('utf8')
    process.stderr.on('data', (chunk: string) => {
      standardError += chunk
    })
    const timeout = setTimeout(() => {
      process.kill()
      reject(new Error(`${executable} timed out.`))
    }, SYNC_TIMEOUT_MS)

    process.once('error', (error) => {
      clearTimeout(timeout)
      reject(error)
    })
    process.once('exit', (code) => {
      clearTimeout(timeout)
      if (code === 0 || allowFailure) {
        resolve()
      } else {
        reject(
          new Error(
            `${executable} exited with code ${code}: ${standardError.trim()}`,
          ),
        )
      }
    })
  })
}

async function ensureGioDirectory(uri: string): Promise<void> {
  try {
    await runCommand('gio', ['info', uri])
  } catch {
    await runCommand('gio', ['mkdir', uri])
  }
}

function getAccountName(): string {
  const account = userInfo().username.replace(/[^a-zA-Z0-9._-]/g, '_')
  if (!account) throw new Error('The local user account name is unavailable.')
  return account
}

export async function syncAnalyticsDatabase(
  database: LearningDatabase,
  snapshotDirectory: string,
): Promise<void> {
  const account = getAccountName()
  mkdirSync(snapshotDirectory, { recursive: true })
  const snapshotPath = path.join(snapshotDirectory, 'spelling-adventure.db')
  database.createConsistentBackup(snapshotPath)

  if (process.platform === 'win32') {
    if (!WINDOWS_ROOT) return
    const accountDirectory = path.join(WINDOWS_ROOT, account)
    mkdirSync(accountDirectory, { recursive: true })
    copyFileSync(snapshotPath, path.join(accountDirectory, 'spelling-adventure.db'))
    return
  }

  if (process.platform === 'linux') {
    if (!SMB_ROOT) return
    const accountUri = `${SMB_ROOT}/${encodeURIComponent(account)}`
    await ensureGioDirectory(SMB_ROOT)
    await ensureGioDirectory(accountUri)
    const destinationUri = `${accountUri}/spelling-adventure.db`
    await runCommand('gio', ['remove', destinationUri], true)
    await runCommand('gio', [
      'copy',
      snapshotPath,
      destinationUri,
    ])
    return
  }

  throw new Error(`Analytics sync is unsupported on ${process.platform}.`)
}
