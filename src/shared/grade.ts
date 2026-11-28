export const MIN_GRADE_LEVEL = 1
export const MAX_GRADE_LEVEL = 12
export const GRADE_LEVELS = Array.from(
  { length: MAX_GRADE_LEVEL - MIN_GRADE_LEVEL + 1 },
  (_, index) => MIN_GRADE_LEVEL + index,
)
