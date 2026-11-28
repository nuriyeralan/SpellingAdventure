export type ChallengeBand = 'support' | 'core' | 'stretch'

export function chooseChallengeBand(
  sceneOrdinal: number,
  supportNeeded: boolean,
): ChallengeBand {
  if (!Number.isInteger(sceneOrdinal) || sceneOrdinal < 1) {
    throw new RangeError('Scene ordinal must be a positive integer.')
  }
  if (sceneOrdinal % 4 === 0) return 'stretch'
  if (sceneOrdinal % 4 === 1 && supportNeeded) return 'support'
  return 'core'
}
