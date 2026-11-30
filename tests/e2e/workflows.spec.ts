import { test, expect } from '@playwright/test'
test('invalid login, sign in, dashboard and keyboard navigation', async ({
  page,
}) => {
  await page.goto('/login')
  await page
    .getByLabel('Email', { exact: true })
    .fill('test3@budgetflow.example')
  await page.getByLabel('Password', { exact: true }).fill('wrong-password')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page.getByText('Invalid email or password')).toBeVisible()
  await page.getByLabel('Password', { exact: true }).fill('TestPass123!')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/dashboard/)
  await expect(
    page.getByRole('heading', { name: 'Dashboard', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('CAD', { exact: true }).first()).toBeVisible()
  const accountToggle = page.getByRole('button', {
    name: 'Include Everyday checking in dashboard',
  })
  await accountToggle.focus()
  await page.keyboard.press('Space')
  await expect(accountToggle).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  await expect(accountToggle).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Savings goals', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Savings goals', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'New goal', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
test('create savings goal and allocate existing funds', async ({ page }) => {
  await page.goto('/login')
  await page
    .getByLabel('Email', { exact: true })
    .fill('test3@budgetflow.example')
  await page.getByLabel('Password', { exact: true }).fill('TestPass123!')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/dashboard/)
  await page.goto('/savings')
  await page.getByRole('button', { name: 'New goal', exact: true }).click()
  await page.getByLabel('Goal name').fill('Browser holiday goal')
  await page.getByLabel('Target amount').fill('50.00')
  await page.getByRole('button', { name: 'Save goal', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const card = page
    .locator('article')
    .filter({
      has: page.getByRole('heading', {
        name: 'Browser holiday goal',
        exact: true,
      }),
    })
    .last()
  await card.getByRole('button', { name: 'Contribute', exact: true }).click()
  await page.getByLabel('Contribution amount').fill('50.00')
  await page
    .getByRole('button', { name: 'Allocate savings', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(card.getByText('completed', { exact: true })).toBeVisible()
})
test('account and expense creation, transaction editing and search', async ({
  page,
}) => {
  await page.goto('/login')
  await page
    .getByLabel('Email', { exact: true })
    .fill('test3@budgetflow.example')
  await page.getByLabel('Password', { exact: true }).fill('TestPass123!')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/dashboard/)
  await page.goto('/accounts')
  await page
    .getByRole('button', { name: 'Add Account', exact: true })
    .first()
    .click()
  await page
    .getByLabel('Account name', { exact: true })
    .fill('Browser checking')
  await page.getByLabel('Bank name', { exact: true }).fill('Fictional bank')
  await page
    .getByLabel('Current balance', { exact: true })
    .fill('999999999999999.99')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Add Account', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page
    .getByRole('link', { name: 'View Browser checking', exact: true })
    .click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByLabel('Current balance', { exact: true })).toHaveValue(
    '999999999999999.99',
  )
  await page
    .getByLabel('Account name', { exact: true })
    .fill('Browser checking edited')
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByText('CA$999,999,999,999,999.99', { exact: true }),
  ).toBeVisible()
  await page.goto('/transactions')
  await page
    .getByRole('button', { name: 'Add Transaction', exact: true })
    .click()
  await page
    .getByLabel('Description', { exact: true })
    .fill('Browser groceries')
  await page.getByLabel('Amount', { exact: false }).first().fill('12.34')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Add Transaction', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page
    .getByPlaceholder('Search transactions...')
    .fill('Browser groceries')
  await expect(
    page.getByText('Browser groceries', { exact: true }).first(),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Edit Browser groceries', exact: true })
    .first()
    .click()
  await page
    .getByLabel('Description', { exact: true })
    .fill('Browser groceries edited')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
test('mobile navigation remains usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  await page
    .getByLabel('Email', { exact: true })
    .fill('test3@budgetflow.example')
  await page.getByLabel('Password', { exact: true }).fill('TestPass123!')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/dashboard/)
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'Savings goals', exact: true }).click()
  await expect(page).toHaveURL(/savings/)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy()
})
test('capture portfolio screenshots from fictional seeded data', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/login')
  await page
    .getByLabel('Email', { exact: true })
    .fill('test2@budgetflow.example')
  await page.getByLabel('Password', { exact: true }).fill('TestPass123!')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/dashboard/)
  await expect(
    page.getByText('Your savings milestones', { exact: true }),
  ).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'docs/budgetflow-dashboard.png',
    fullPage: true,
    animations: 'disabled',
  })
  await page.goto('/savings')
  await expect(
    page.getByRole('heading', { name: 'Emergency fund', exact: true }),
  ).toBeVisible()
  await page.screenshot({
    path: 'docs/budgetflow-savings.png',
    fullPage: true,
    animations: 'disabled',
  })
})
