import path from 'node:path'
import type { AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

const SAMPLE_RATE = 16_000
const MAX_RECORDING_SECONDS = 10

export class LocalSpeechRecognizer {
  readonly #cacheDirectory: string
  #transcriber?: Promise<AutomaticSpeechRecognitionPipeline>

  constructor(userDataDirectory: string) {
    this.#cacheDirectory = path.join(userDataDirectory, 'speech-models')
  }

  async transcribe(samples: number[]): Promise<string> {
    if (
      samples.length < SAMPLE_RATE / 4 ||
      samples.length > SAMPLE_RATE * MAX_RECORDING_SECONDS ||
      samples.some((sample) => !Number.isFinite(sample) || Math.abs(sample) > 1)
    ) {
      throw new Error('Record between one quarter of a second and ten seconds.')
    }
    const rootMeanSquare = Math.sqrt(
      samples.reduce((total, sample) => total + sample * sample, 0) /
        samples.length,
    )
    if (rootMeanSquare < 0.005) {
      throw new Error('I did not hear a word. Please speak a little louder.')
    }

    const transcriber = await this.#getTranscriber()
    const result = await transcriber(Float32Array.from(samples))

    return result.text.trim()
  }

  async #getTranscriber(): Promise<AutomaticSpeechRecognitionPipeline> {
    if (!this.#transcriber) {
      this.#transcriber = import('@huggingface/transformers').then(
        async ({ pipeline }) =>
          pipeline(
            'automatic-speech-recognition',
            'onnx-community/whisper-tiny.en',
            {
              cache_dir: this.#cacheDirectory,
              dtype: 'q8',
            },
          ),
      )
    }

    return this.#transcriber
  }
}
