import { clientJson } from '../../lib/client-json'
import {
  sumMoney,
  subtractMoney,
  compareMoney,
  currencyText,
} from '../../lib/client-money'
import { parseStatementDate } from '../../lib/pdf-parser'
import { parseAmount } from '../../lib/utils'
import { encryptToken, decryptToken } from '../../lib/bank-security'
import { test, expect } from '@playwright/test'
import { login } from '../fixtures/auth'
const date = '2026-11-20'
async function account(
  request: any,
  type = 'CHECKING',
  currency = 'CAD',
  balance = '1000.00',
) {
  const r = await request.post('/api/accounts', {
    data: {
      name: `API ${type}`,
      bankName: 'Fictional Bank',
      type,
      currency,
      balance,
    },
  })
  expect(r.status()).toBe(201)
  return r.json()
}
test('authentication, exact balances, transfer edits, filters and deletion', async ({
  request,
}) => {
  await login(request)
  const a = await account(request),
    b = await account(request)
  const income = await request.post('/api/transactions', {
    data: {
      accountId: a.id,
      date,
      description: 'Precision salary',
      amount: '0.10',
      type: 'INCOME',
    },
  })
  expect(income.status()).toBe(201)
  const tx = await income.json()
  expect(
    (
      await request.put(`/api/transactions/${tx.id}`, {
        data: { amount: '0.30' },
      })
    ).ok(),
  ).toBeTruthy()
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('1000.3')
  const out = await request.post('/api/transactions', {
    data: {
      accountId: a.id,
      transferToId: b.id,
      date,
      description: 'Internal move',
      amount: '200.00',
      type: 'TRANSFER',
    },
  })
  expect(out.status()).toBe(201)
  const t = await out.json()
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('800.3')
  expect(
    (await (await request.get(`/api/accounts/${b.id}`)).json()).balance,
  ).toBe('1200')
  expect(
    (
      await request.put(`/api/transactions/${t.id}`, {
        data: { amount: '150.00' },
      })
    ).ok(),
  ).toBeTruthy()
  expect(
    (await (await request.get(`/api/accounts/${b.id}`)).json()).balance,
  ).toBe('1150')
  const transfers = await (
    await request.get(
      `/api/transactions?accountId=${a.id}&type=TRANSFER&search=Internal`,
    )
  ).json()
  expect(transfers.total).toBe(1)
  expect(transfers.totals.CAD.income).toBe('0.00')
  expect(
    (
      await request.delete(`/api/transactions/${transfers.transactions[0].id}`)
    ).ok(),
  ).toBeTruthy()
  await request.delete(`/api/transactions/${tx.id}`)
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('1000')
})
test('cross currency transfers require explicit received amount', async ({
  request,
}) => {
  await login(request)
  const a = await account(request),
    b = await account(request, 'CHECKING', 'USD')
  const body = {
    accountId: a.id,
    transferToId: b.id,
    date,
    description: 'CAD to USD',
    amount: '100.00',
    type: 'TRANSFER',
  }
  expect(
    (await request.post('/api/transactions', { data: body })).status(),
  ).toBe(400)
  expect(
    (
      await request.post('/api/transactions', {
        data: { ...body, receivedAmount: '72.50' },
      })
    ).status(),
  ).toBe(201)
  expect(
    (await (await request.get(`/api/accounts/${b.id}`)).json()).balance,
  ).toBe('1072.5')
})
test('goals allocate once, complete, reopen and archive without changing balances', async ({
  request,
}) => {
  await login(request)
  const a = await account(request, 'SAVINGS')
  const r = await request.post('/api/savings-goals', {
    data: { name: 'Test milestone', accountId: a.id, target: '250.00' },
  })
  expect(r.status()).toBe(201)
  const g = await r.json()
  const url = `/api/savings-goals/${g.id}`,
    body = { amount: '250.00', date, requestId: 'complete-once' }
  expect(
    (await request.post(`${url}/contributions`, { data: body })).status(),
  ).toBe(201)
  const again = await (
    await request.post(`${url}/contributions`, { data: body })
  ).json()
  expect(again.saved).toBe('250.00')
  expect(again.status).toBe('COMPLETED')
  expect(again.contributions).toHaveLength(1)
  expect(
    (await request.patch(url, { data: { target: '200.00' } })).status(),
  ).toBe(400)
  expect(
    (
      await request.patch(url, {
        data: { target: '300.00', name: 'Updated milestone' },
      })
    ).ok(),
  ).toBeTruthy()
  expect(
    (
      await request.post(`${url}/contributions`, {
        data: { amount: '51.00', date, requestId: 'over' },
      })
    ).status(),
  ).toBe(400)
  expect((await request.delete(url)).status()).toBe(409)
  expect(
    (await request.patch(url, { data: { archived: true } })).ok(),
  ).toBeTruthy()
  expect(
    (
      await request.post(`${url}/contributions`, {
        data: { amount: '1.00', date, requestId: 'archived' },
      })
    ).status(),
  ).toBe(409)
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('1000')
  expect(
    (await (await request.get(`/api/transactions?accountId=${a.id}`)).json())
      .total,
  ).toBe(0)
})
test('ownership, invalid amounts and unauthorized requests', async ({
  request,
  playwright,
}) => {
  const anonymous = await playwright.request.newContext({
    baseURL: process.env.BASE_URL || 'http://app-test:3000',
  })
  expect((await anonymous.get('/api/accounts')).status()).toBe(401)
  await login(request)
  const a = await account(request)
  const tx = {
    accountId: a.id,
    date,
    description: 'Invalid',
    amount: '0.001',
    type: 'EXPENSE',
    categoryId: 'test-2-cat-0',
  }
  expect((await request.post('/api/transactions', { data: tx })).status()).toBe(
    400,
  )
  expect(
    (
      await request.post('/api/transactions', {
        data: { ...tx, amount: '10.00' },
      })
    ).status(),
  ).toBe(404)
  expect((await request.get('/api/accounts/test-2-checking')).status()).toBe(
    404,
  )
  expect(
    (
      await request.patch('/api/savings-goals/test-2-goal-1', {
        data: { name: 'Stolen' },
      })
    ).status(),
  ).toBe(404)
  expect(
    (
      await request.post('/api/savings-goals/test-2-goal-1/contributions', {
        data: { amount: '1', date, requestId: 'steal' },
      })
    ).status(),
  ).toBe(404)
  expect(
    (
      await request.post('/api/budgets', {
        data: { categoryId: 'test-2-cat-0', amount: '10', currency: 'CAD' },
      })
    ).status(),
  ).toBe(404)
  expect(
    (
      await request.post('/api/transactions', {
        data: {
          ...tx,
          categoryId: null,
          amount: '10',
          type: 'TRANSFER',
          transferToId: 'test-2-checking',
        },
      })
    ).status(),
  ).toBe(404)
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('1000')
  await anonymous.dispose()
})
test('budgets respect month and currency; recurring occurrence is logged once', async ({
  request,
}) => {
  await login(request)
  const a = await account(request),
    categories = await (await request.get('/api/categories')).json(),
    categoryId = categories.find((c: any) => c.name === 'Groceries').id
  await request.post('/api/budgets', {
    data: { categoryId, amount: '50.00', currency: 'CAD', month: '2026-10' },
  })
  await request.post('/api/transactions', {
    data: {
      accountId: a.id,
      date: '2026-10-05',
      description: 'Budget grocery',
      amount: '20.00',
      type: 'EXPENSE',
      categoryId,
    },
  })
  const budgets = await (
    await request.get('/api/budgets?month=2026-10&currency=CAD')
  ).json()
  const b = budgets.budgets.find((v: any) => v.categoryId === categoryId)
  expect(Number(b.spent)).toBeGreaterThanOrEqual(20)
  expect(b.amount).toBe('50')
  const r = await request.post('/api/recurring', {
    data: {
      accountId: a.id,
      description: 'A regular payment',
      amount: '10',
      type: 'EXPENSE',
      nextDate: date,
    },
  })
  const recurring = await r.json()
  expect(
    (
      await request.patch(`/api/recurring/${recurring.id}`, {
        data: { applyNow: true, occurrenceDate: date },
      })
    ).ok(),
  ).toBeTruthy()
  expect(
    (
      await request.patch(`/api/recurring/${recurring.id}`, {
        data: { applyNow: true, occurrenceDate: date },
      })
    ).status(),
  ).toBe(409)
})
test('concurrent savings allocation cannot overreserve; spending reports a shortfall', async ({
  request,
}) => {
  await login(request)
  const a = await account(request, 'SAVINGS', 'CAD', '100.00')
  const goals = await Promise.all(
    ['A', 'B'].map(async (name) =>
      (
        await request.post('/api/savings-goals', {
          data: { name, accountId: a.id, target: '100.00' },
        })
      ).json(),
    ),
  )
  const responses = await Promise.all(
    goals.map((g) =>
      request.post(`/api/savings-goals/${g.id}/contributions`, {
        data: { amount: '80', date, requestId: 'parallel' },
      }),
    ),
  )
  expect(responses.map((r) => r.status()).sort()).toEqual([201, 409])
  await request.post('/api/transactions', {
    data: {
      accountId: a.id,
      date,
      description: 'Actual spending',
      amount: '50',
      type: 'EXPENSE',
    },
  })
  const rows = await (await request.get('/api/savings-goals')).json()
  expect(rows.find((g: any) => g.id === goals[0].id).shortfall).toBe('30.00')
})
test('PDF imports are atomic, retry-safe, signed, and export safely', async ({
  request,
}) => {
  await login(request)
  const a = await account(request)
  const { readFileSync } = await import('node:fs'),
    pdf = readFileSync('tests/fixtures/statement.pdf')
  const upload = () =>
    request.post('/api/parse-statement', {
      multipart: {
        accountId: a.id,
        file: {
          name: 'fictional.pdf',
          mimeType: 'application/pdf',
          buffer: pdf,
        },
      },
    })
  const first = await upload()
  expect(first.status(), await first.text()).toBe(200)
  expect((await first.json()).imported).toBe(2)
  const retry = await upload()
  expect((await retry.json()).imported).toBe(0)
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('962.66')
  await request.post('/api/transactions', {
    data: {
      accountId: a.id,
      date,
      description: '=SUM(A1:A2)',
      amount: '1.00',
      type: 'EXPENSE',
    },
  })
  const csv = await request.get(`/api/export?accountId=${a.id}`)
  expect(csv.headers()['content-type']).toContain('text/csv')
  expect(await csv.text()).toContain("'=SUM(A1:A2)")
  const invalid = await request.post('/api/parse-statement', {
    multipart: {
      accountId: a.id,
      file: {
        name: 'bad.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('not a PDF'),
      },
    },
  })
  expect(invalid.status()).toBe(400)
  expect(
    (await (await request.get('/api/banking/status')).json()).enabled,
  ).toBe(false)
  expect(
    (
      await request.post('/api/banking/sync', { data: { accountId: a.id } })
    ).status(),
  ).toBe(404)
})
test('contribution removal reopens a completed goal and foreign deletion fails', async ({
  request,
}) => {
  await login(request)
  const a = await account(request, 'SAVINGS'),
    g = await (
      await request.post('/api/savings-goals', {
        data: { name: 'Remove allocation', accountId: a.id, target: '10' },
      })
    ).json()
  const result = await (
    await request.post(`/api/savings-goals/${g.id}/contributions`, {
      data: { amount: '10', date, requestId: 'remove' },
    })
  ).json()
  expect(result.status).toBe('COMPLETED')
  const removed = await request.delete(
    `/api/savings-goals/${g.id}/contributions/${result.contributions[0].id}`,
  )
  expect((await removed.json()).status).toBe('ACTIVE')
  expect(
    (
      await request.delete(
        `/api/savings-goals/test-2-goal-1/contributions/test-2-goal-1-c-0`,
      )
    ).status(),
  ).toBe(404)
  expect((await request.delete(`/api/savings-goals/${g.id}`)).ok()).toBeTruthy()
})
test('fixtures use only the isolated test database and production guards refuse mutations', async () => {
  const { PrismaClient } = await import('@prisma/client'),
    db = new PrismaClient()
  try {
    expect(new URL(process.env.DATABASE_URL!).pathname).toBe('/budgetflow_test')
    expect(
      await db.user.count({ where: { id: { startsWith: 'demo-' } } }),
    ).toBe(0)
    expect(
      await db.user.count({
        where: { id: { in: ['test-1', 'test-2', 'test-3'] } },
      }),
    ).toBe(3)
  } finally {
    await db.$disconnect()
  }
  const { execFileSync } = await import('node:child_process')
  expect(() =>
    execFileSync('node', ['scripts/guard-db.mjs', 'development'], {
      env: { ...process.env, APP_ENV: 'production' },
      stdio: 'pipe',
    }),
  ).toThrow()
})
test('amount parsing preserves signed European and North American values', async () => {
  expect(parseStatementDate('31 Feb 2026 purchase -2.00')).toBeNull()
  expect(parseStatementDate('2026-02-30 purchase -2.00')).toBeNull()
  expect(
    parseStatementDate('15 Jan 2026 purchase -2.00')
      ?.toISOString()
      .slice(0, 10),
  ).toBe('2026-01-15')
  expect(parseAmount('-1.234,56')).toBe(-1234.56)
  expect(parseAmount('1,234.56')).toBe(1234.56)
  expect(parseAmount('(1,234.56)')).toBe(-1234.56)
  expect(Number.isNaN(parseAmount('garbage'))).toBeTruthy()
})
test('registration normalizes email and creates private defaults', async ({
  request,
}) => {
  const email = `registration-${Date.now()}@budgetflow.example`
  const created = await request.post('/api/auth/register', {
    data: {
      name: 'Fictional new user',
      email: `  ${email.toUpperCase()}  `,
      password: 'TestPass123!',
    },
  })
  expect(created.status()).toBe(201)
  expect(
    (
      await request.post('/api/auth/register', {
        data: { name: 'Duplicate', email, password: 'TestPass123!' },
      })
    ).status(),
  ).toBe(409)
  await login(request, email)
  expect(await (await request.get('/api/accounts')).json()).toEqual([])
  expect((await (await request.get('/api/categories')).json()).length).toBe(14)
})
test('bank credentials use authenticated encryption', async () => {
  const old = process.env.BANK_TOKEN_KEY
  process.env.BANK_TOKEN_KEY = 'ab'.repeat(32)
  try {
    const encrypted = encryptToken('fictional-bank-token')
    expect(encrypted).not.toContain('fictional-bank-token')
    expect(decryptToken(encrypted)).toBe('fictional-bank-token')
    expect(() =>
      decryptToken(
        encrypted.slice(0, -2) + (encrypted.endsWith('00') ? '01' : '00'),
      ),
    ).toThrow()
    expect(() => decryptToken('legacy-plaintext')).toThrow()
  } finally {
    if (old === undefined) delete process.env.BANK_TOKEN_KEY
    else process.env.BANK_TOKEN_KEY = old
  }
})
test('invalid financial strings and failed pair edits leave balances unchanged', async ({
  request,
}) => {
  await login(request)
  const a = await account(request),
    b = await account(request)
  for (const amount of ['garbage', 'NaN', '0', '-1', '1.234'])
    expect(
      (
        await request.post('/api/transactions', {
          data: {
            accountId: a.id,
            date,
            description: 'Invalid money',
            amount,
            type: 'EXPENSE',
          },
        })
      ).status(),
    ).toBe(400)
  expect(
    (
      await request.post('/api/transactions', {
        data: {
          accountId: a.id,
          date: '2026-02-30',
          description: 'Invalid date',
          amount: '1',
          type: 'EXPENSE',
        },
      })
    ).status(),
  ).toBe(400)
  const t = await (
    await request.post('/api/transactions', {
      data: {
        accountId: a.id,
        transferToId: b.id,
        date,
        description: 'Rollback pair',
        amount: '100',
        type: 'TRANSFER',
      },
    })
  ).json()
  expect(
    (
      await request.put(`/api/transactions/${t.id}`, {
        data: { amount: '50', receivedAmount: '99' },
      })
    ).status(),
  ).toBe(400)
  expect(
    (await (await request.get(`/api/accounts/${a.id}`)).json()).balance,
  ).toBe('900')
  expect(
    (await (await request.get(`/api/accounts/${b.id}`)).json()).balance,
  ).toBe('1100')
})

test('budget spending never combines different currencies', async ({
  request,
}) => {
  await login(request)
  const cad = await account(request),
    usd = await account(request, 'CHECKING', 'USD')
  const category = await (
    await request.post('/api/categories', {
      data: { name: `Currency budget ${Date.now()}` },
    })
  ).json()
  await request.post('/api/budgets', {
    data: {
      categoryId: category.id,
      amount: '50',
      currency: 'CAD',
      month: '2026-09',
    },
  })
  for (const [accountId, amount] of [
    [cad.id, '20.00'],
    [usd.id, '30.00'],
  ])
    expect(
      (
        await request.post('/api/transactions', {
          data: {
            accountId,
            amount,
            date: '2026-09-10',
            description: 'Currency separated expense',
            type: 'EXPENSE',
            categoryId: category.id,
          },
        })
      ).status(),
    ).toBe(201)
  const data = await (
      await request.get('/api/budgets?month=2026-09&currency=CAD')
    ).json(),
    budget = data.budgets.find((b: any) => b.categoryId === category.id)
  expect(budget.spent).toBe('20.00')
  expect(budget.remaining).toBe('30.00')
  expect(budget.percentUsed).toBe(40)
})

test('legacy budget templates preserve history and can be stopped', async ({
  request,
}) => {
  await login(request)
  const category = await (
    await request.post('/api/categories', {
      data: { name: `Template ${Date.now()}` },
    })
  ).json()
  const payload = {
    categoryId: category.id,
    amount: '50',
    currency: 'CAD',
    month: 'template',
  }
  expect((await request.post('/api/budgets', { data: payload })).status()).toBe(
    201,
  )
  await request.get('/api/budgets?month=2026-07')
  await request.post('/api/budgets', {
    data: { ...payload, month: '2026-08', amount: '80' },
  })
  const august = await (await request.get('/api/budgets?month=2026-08')).json()
  expect(
    august.budgets.find((b: any) => b.categoryId === category.id).amount,
  ).toBe('80')
  expect(
    (
      await request.delete(
        `/api/budgets?categoryId=${category.id}&month=2026-08&currency=CAD`,
      )
    ).ok(),
  ).toBeTruthy()
  const july = await (await request.get('/api/budgets?month=2026-07')).json()
  expect(
    july.budgets.find((b: any) => b.categoryId === category.id).amount,
  ).toBe('50')
  const future = await (await request.get('/api/budgets?month=2026-09')).json()
  expect(future.budgets.some((b: any) => b.categoryId === category.id)).toBe(
    false,
  )
})

test('monetary DTOs, totals and formatting preserve cents beyond Number precision', async () => {
  const value = '999999999999999.99'
  expect(await clientJson(Response.json({ balance: value }))).toEqual({
    balance: value,
  })
  expect(sumMoney([value, '0.01'])).toBe('1000000000000000.00')
  expect(subtractMoney('0.30', '0.10')).toBe('0.20')
  expect(compareMoney('50.00', '100.00')).toBe(-1)
  expect(currencyText(value, 'CAD')).toBe('CA$999,999,999,999,999.99')
  expect(currencyText('-0.01', 'CAD')).toBe('-CA$0.01')
})
