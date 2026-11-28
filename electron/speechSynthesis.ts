import { spawn } from 'node:child_process'

const MAX_AUDIO_BYTES = 5 * 1024 * 1024

export async function synthesizeSpeech(
  text: string,
): Promise<string | null> {
  if (process.platform !== 'linux') return null

  return new Promise((resolve, reject) => {
    const process = spawn(
      'espeak-ng',
      ['--stdout', '-s', '145', '-v', 'en-us', text],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    const audio: Buffer[] = []
    let audioBytes = 0
    let standardError = ''

    process.stdout.on('data', (chunk: Buffer) => {
      audioBytes += chunk.length
      if (audioBytes > MAX_AUDIO_BYTES) {
        process.kill()
        reject(new Error('Generated speech exceeded the size limit.'))
        return
      }
      audio.push(chunk)
    })
    process.stderr.setEncoding('utf8')
    process.stderr.on('data', (chunk: string) => {
      standardError += chunk
    })
    process.once('error', (error) => {
      reject(
        error.message.includes('ENOENT')
          ? new Error('Ubuntu speech support is not installed.')
          : error,
      )
    })
    process.once('exit', (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `Speech generation failed with code ${code}: ${standardError.trim()}`,
          ),
        )
        return
      }
      const wav = Buffer.concat(audio)
      resolve(`data:audio/wav;base64,${wav.toString('base64')}`)
    })
  })
}
