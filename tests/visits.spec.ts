import { expect, test } from '@playwright/test'

test('WhenMounted reveals the client link, then an instant visit keeps the cached studio through both renders', async ({
  page,
}) => {
  await page.goto('/iframe.html?viewMode=story&id=examples-visits--instant')
  const app = page.frameLocator('iframe[data-inertia]')
  const studio = app.getByText('Fieldwork Studio', { exact: true })
  await expect(studio).toBeVisible()
  await expect(app.getByText('Preparing preview…')).toHaveCount(0)
  await app.getByRole('link', { name: 'Open brief' }).click()
  await expect(app.getByRole('heading', { name: 'Atlas' })).toBeVisible()
  await expect(app.getByRole('status')).toHaveText('Loading brief…')
  await expect(studio).toBeVisible()
  await expect(app.getByRole('status')).toHaveText(
    'Pair topographic lines with a forest green palette.',
  )
  await expect(studio).toBeVisible()
})
