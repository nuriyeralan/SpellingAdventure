import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { CopilotClient, CreateSessionOptions } from '@microsoft/copilot-sdk'

const configurationSchema = z.object({
  model: z.string().trim().min(1),
  contextTier: z.enum(['default', 'long_context']),
  reasoningEffort: z.string().trim().min(1),
  minimumContextTokens: z.number().int().positive(),
})

export type ModelConfiguration = z.infer<typeof configurationSchema>

const defaultConfiguration: ModelConfiguration = {
  model: 'gpt-5.6-sol',
  contextTier: 'long_context',
  reasoningEffort: 'low',
  minimumContextTokens: 1_000_000,
}

export function loadModelConfiguration(
  userDataDirectory: string,
): ModelConfiguration {
  const configurationPath = path.join(
    userDataDirectory,
    'model-config.json',
  )
  let fileConfiguration: Partial<ModelConfiguration> = {}
  if (existsSync(configurationPath)) {
    fileConfiguration = JSON.parse(
      readFileSync(configurationPath, 'utf8'),
    ) as Partial<ModelConfiguration>
  }

  const configuration = configurationSchema.parse({
    ...defaultConfiguration,
    ...fileConfiguration,
    model:
      process.env.SPELLING_ADVENTURE_MODEL ??
      fileConfiguration.model ??
      defaultConfiguration.model,
    contextTier:
      process.env.SPELLING_ADVENTURE_CONTEXT_TIER ??
      fileConfiguration.contextTier ??
      defaultConfiguration.contextTier,
    reasoningEffort:
      process.env.SPELLING_ADVENTURE_REASONING_EFFORT ??
      fileConfiguration.reasoningEffort ??
      defaultConfiguration.reasoningEffort,
  })

  if (!existsSync(configurationPath)) {
    writeFileSync(
      configurationPath,
      `${JSON.stringify(configuration, null, 2)}\n`,
      'utf8',
    )
  }
  return configuration
}

export async function validateModelConfiguration(
  client: CopilotClient,
  configuration: ModelConfiguration,
): Promise<void> {
  const models = await client.listModels()
  const model = models.find(
    (candidate) => candidate.id === configuration.model,
  )
  if (!model) {
    throw new Error(
      `Configured model '${configuration.model}' is unavailable for this account.`,
    )
  }
  if (
    model.supportedReasoningEfforts &&
    !model.supportedReasoningEfforts.includes(
      configuration.reasoningEffort,
    )
  ) {
    throw new Error(
      `Model '${configuration.model}' does not support reasoning effort '${configuration.reasoningEffort}'.`,
    )
  }
  const contextWindow =
    model.capabilities?.limits?.max_context_window_tokens ?? 0
  if (contextWindow < configuration.minimumContextTokens) {
    throw new Error(
      `Model '${configuration.model}' offers ${contextWindow} context tokens; ${configuration.minimumContextTokens} are required.`,
    )
  }
  if (model.policy?.state && model.policy.state !== 'enabled') {
    throw new Error(
      `Model '${configuration.model}' is disabled by the current Copilot policy.`,
    )
  }
}

export function getSessionModelOptions(
  configuration: ModelConfiguration,
): Pick<CreateSessionOptions, 'model' | 'inference'> {
  return {
    model: configuration.model,
    inference: {
      contextTier: configuration.contextTier,
      reasoningEffort: configuration.reasoningEffort,
      reasoningSummary: 'none',
    },
  }
}
