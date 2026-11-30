import { chromium } from '@playwright/test'
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  await page.setContent(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fictional statement</title></head><body><p>20/11/2026 Groceries -12.34</p><p>20/11/2026 Transfer to savings -25.00</p></body></html>',
  )
  await page.pdf({ path: 'tests/fixtures/statement.pdf', format: 'A4' })
} finally {
  await browser.close()
}
