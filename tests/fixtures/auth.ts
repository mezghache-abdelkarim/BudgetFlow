import { APIRequestContext, expect } from '@playwright/test'
export async function login(
  api: APIRequestContext,
  email = 'test1@budgetflow.example',
) {
  const token = await api.get('/api/auth/csrf')
  const { csrfToken } = await token.json()
  const res = await api.post('/api/auth/callback/credentials', {
    form: { csrfToken, email, password: 'TestPass123!', json: 'true' },
  })
  expect(res.ok()).toBeTruthy()
  expect((await (await api.get('/api/auth/session')).json()).user?.email).toBe(
    email,
  )
}
