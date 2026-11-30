import { PrismaClient, Prisma } from '@prisma/client'
import { createHash } from 'node:crypto'
import { guardDatabase } from './guard-db.mjs'
const mode = process.env.APP_ENV === 'test' ? 'test' : 'development'
guardDatabase(mode)
const db = new PrismaClient()
async function main() {
  const prefix = mode === 'test' ? 'test-' : 'demo-',
    users = await db.user.findMany({
      where: { id: { startsWith: prefix } },
      orderBy: { id: 'asc' },
      select: { id: true, email: true },
    }),
    ids = users.map((u) => u.id)
  const accounts = await db.bankAccount.findMany({
    where: { userId: { in: ids } },
    orderBy: { id: 'asc' },
  })
  for (const a of accounts) {
    const total = await db.transaction.aggregate({
      where: { accountId: a.id },
      _sum: { amount: true },
    })
    if (!a.openingBalance.add(total._sum.amount || 0).eq(a.balance))
      throw new Error('Account balance mismatch')
  }
  const goals = await db.savingsGoal.findMany({
    where: { userId: { in: ids } },
    include: { contributions: true },
    orderBy: { id: 'asc' },
  })
  for (const g of goals) {
    const total = g.contributions.reduce(
      (s, c) => s.add(c.amount),
      new Prisma.Decimal(0),
    )
    if (total.gt(g.target) || total.lt(0))
      throw new Error('Goal progress mismatch')
  }
  const counts = {
    users: users.length,
    accounts: accounts.length,
    transactions: await db.transaction.count({
      where: { account: { userId: { in: ids } } },
    }),
    budgets: await db.budget.count({ where: { userId: { in: ids } } }),
    goals: goals.length,
    contributions: await db.savingsContribution.count({
      where: { goal: { userId: { in: ids } } },
    }),
  }
  const fingerprint = createHash('sha256')
    .update(JSON.stringify({ users, accounts, goals, counts }))
    .digest('hex')
  console.log(
    JSON.stringify({
      mode,
      ...counts,
      financialInvariants: 'passed',
      fingerprint,
    }),
  )
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
