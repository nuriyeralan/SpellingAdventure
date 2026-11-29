const nodeSqliteModule = 'node:sqlite'
const {
  DatabaseSync,
  constants,
} = await import(nodeSqliteModule)

const MAX_QUERY_LENGTH = 8_000
const MAX_ROWS = 200
const MAX_CELL_CHARACTERS = 2_000

const allowedActions = new Set([
  constants.SQLITE_SELECT,
  constants.SQLITE_READ,
  constants.SQLITE_FUNCTION,
  constants.SQLITE_RECURSIVE,
])

function normalizeCell(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Uint8Array) {
    return `[binary data: ${value.byteLength} bytes]`
  }
  if (
    typeof value === 'string' &&
    value.length > MAX_CELL_CHARACTERS
  ) {
    return `${value.slice(0, MAX_CELL_CHARACTERS)}…`
  }
  return value
}

export function validateReadOnlySql(sql: string): string {
  const trimmed = sql.trim()
  if (!trimmed) throw new Error('Provide a SELECT query.')
  if (trimmed.length > MAX_QUERY_LENGTH) {
    throw new Error(`SQL queries are limited to ${MAX_QUERY_LENGTH} characters.`)
  }
  const withoutTrailingSemicolon = trimmed.replace(/;\s*$/u, '')
  if (withoutTrailingSemicolon.includes(';')) {
    throw new Error('Only one SQL statement is allowed.')
  }
  if (!/^(?:SELECT|WITH)\b/iu.test(withoutTrailingSemicolon)) {
    throw new Error('Only SELECT and WITH queries are allowed.')
  }
  return withoutTrailingSemicolon
}

export function queryReadOnlyTelemetry(
  databasePath: string,
  sql: string,
): {
  rows: Record<string, unknown>[]
  truncated: boolean
} {
  const validatedSql = validateReadOnlySql(sql)
  const database = new DatabaseSync(databasePath, {
    readOnly: true,
    allowExtension: false,
  })
  database.setAuthorizer((actionCode: number) =>
    allowedActions.has(actionCode)
      ? constants.SQLITE_OK
      : constants.SQLITE_DENY,
  )
  try {
    const statement = database.prepare(validatedSql)
    const rows: Record<string, unknown>[] = []
    let truncated = false
    for (const rawRow of statement.iterate() as Iterable<
      Record<string, unknown>
    >) {
      if (rows.length >= MAX_ROWS) {
        truncated = true
        break
      }
      rows.push(
        Object.fromEntries(
          Object.entries(rawRow).map(([key, value]) => [
            key,
            normalizeCell(value),
          ]),
        ),
      )
    }
    return { rows, truncated }
  } finally {
    database.close()
  }
}
