import { test, expect } from '@playwright/test'

test('capture, browser title, args, blocked requests and Storybook play', async ({
  page,
}) => {
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('unconfigured')) outgoing.push(r.url())
  })
  await page.goto(
    '/iframe.html?id=examples-integration--capture&viewMode=story&args=label:Details',
  )
  const app = page.frameLocator('iframe[data-inertia]')
  await app.getByRole('link', { name: 'Details' }).click()
  const child = page.frames()[1]
  await expect.poll(() => child.title()).toContain('Studio')
  expect(child.url()).toMatch(/\/preview$/)
  expect(
    await child.evaluate(
      async () => (await fetch('/unconfigured', { method: 'POST' })).status,
    ),
  ).toBe(404)
  expect(outgoing).toEqual([])
  await expect(page.locator('body')).not.toHaveClass(/sb-show-errordisplay/)
})
test('cancel, retry and flash', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=examples-integration--lifecycle&viewMode=story',
  )
  const app = page.frameLocator('iframe[data-inertia]')
  await app.getByText('Save').click()
  await expect(app.getByRole('status')).toHaveText('Saving…')
  await app.getByText('Cancel', { exact: true }).click()
  await expect(app.getByRole('status')).toHaveText('Cancelled')
  await app.getByText('Save', { exact: true }).click()
  await expect(app.getByRole('status')).toHaveText('Saved')
  await expect(app.getByText('Your settings were updated.')).toBeVisible()
})
test('browser back and forward restore the isolated application', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=examples-projects--list&viewMode=story')
  const app = page.frameLocator('iframe[data-inertia]')
  await app.getByLabel('Search projects').fill('remember me')
  await app.getByText('New project').click()
  await expect(app.getByLabel('Project name')).toBeVisible()
  await page.frames()[1].evaluate(() => history.back())
  await expect(app.getByLabel('Search projects')).toHaveValue('remember me')
  await page.frames()[1].evaluate(() => history.forward())
  await expect(app.getByLabel('Project name')).toBeVisible()
})
test('manager controls and actions bridge, remount on story switch', async ({
  page,
}) => {
  await page.goto('/?path=/story/examples-integration--capture')
  const app = page
    .frameLocator('#storybook-preview-iframe')
    .frameLocator('iframe[data-inertia]')
  await expect(app.getByRole('link')).toHaveText('Open project')
  await page.getByPlaceholder('Edit string...').fill('Inspect')
  await expect(app.getByRole('link')).toHaveText('Inspect')
  await app.getByRole('link').click()
  await page.getByRole('tab', { name: /Actions/ }).click()
  await expect(page.getByText(/inertia:before/).first()).toBeVisible()
  await expect(page.getByText(/projects\/atlas/).first()).toBeVisible()
  await page.getByText('Lifecycle', { exact: true }).click()
  await expect(app.getByRole('heading')).toHaveText('Studio settings')
})

test('page layout callbacks and method-spoofed form updates survive validation', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=examples-editor--update&viewMode=story')
  const app = page.frameLocator('iframe[data-inertia]')
  await expect(app.getByRole('heading', { name: 'Edit draft 7' })).toBeVisible()
  await app.getByRole('button', { name: 'Save draft' }).click()
  await expect(app.getByRole('alert')).toHaveText('Add a subject.')
  await app.getByLabel('Subject').fill('Launch')
  await app.getByRole('button', { name: 'Save draft' }).click()
  await expect(app.getByRole('status')).toHaveText('Saved Launch')
  await expect(app.getByRole('heading', { name: 'Edit draft 7' })).toBeVisible()
})
