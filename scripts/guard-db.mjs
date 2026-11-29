export function guardDatabase(expected) {
  const url = new URL(process.env.DATABASE_URL || 'invalid:')
  const mode = process.env.APP_ENV
  const valid =
    mode === expected &&
    (expected === 'test'
      ? url.hostname === 'db-test' &&
        url.pathname === '/budgetflow_test' &&
        url.username === 'budgetflow_test'
      : expected === 'development' &&
        url.hostname === 'db' &&
        url.pathname === '/fintrack' &&
        url.username === 'fintrack')
  if (!valid)
    throw new Error(
      'Refusing seed/reset: only the explicitly managed development or test database is permitted.',
    )
}
if (process.argv[1]?.endsWith('guard-db.mjs')) guardDatabase(process.argv[2])
