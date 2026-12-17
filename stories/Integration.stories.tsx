import { Head, Link, router, usePage } from '@inertiajs/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import {
  getInertiaCanvas,
  inertia,
  type Scenario,
} from 'storybook-addon-inertia-react'
import { expect, within } from 'storybook/test'
import './style.css'

export default { title: 'Examples/Integration' } satisfies Meta
export const Capture: StoryObj<{ label: string }> = {
  args: { label: 'Open project' },
  render: ({ label }) => (
    <main className="studio">
      <Head title="Studio" />
      <h1>Navigation preview</h1>
      <p>Actions records the destination of this link.</p>
      <Link href={{ method: 'get', url: '/projects/atlas' }}>{label}</Link>
    </main>
  ),
  parameters: {
    inertia: {
      component: 'Preview',
      url: '/preview',
      mode: 'capture',
    } satisfies Scenario,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(await getInertiaCanvas(canvasElement))
    await expect(await canvas.findByRole('link')).toHaveAttribute(
      'href',
      '/projects/atlas',
    )
  },
}

function Settings() {
  const [status, setStatus] = useState('Ready')
  const page = usePage()
  return (
    <main className="studio">
      <h1>Studio settings</h1>
      <p role="status">{status}</p>
      <div className="line">
        <button
          onClick={() =>
            router.patch(
              '/settings',
              {},
              {
                onStart: () => setStatus('Saving…'),
                onCancel: () => setStatus('Cancelled'),
                onSuccess: () => setStatus('Saved'),
              },
            )
          }
        >
          Save
        </button>
        <button onClick={() => router.cancelAll()}>Cancel</button>
      </div>
      {!!page.flash?.message && <p>{String(page.flash.message)}</p>}
    </main>
  )
}

export const Lifecycle: StoryObj = {
  render: () => <Settings />,
  parameters: {
    inertia: {
      component: 'Settings',
      url: '/settings',
      mode: 'navigate',
      handlers: () => [
        inertia.patch('/settings', async () => {
          await inertia.delay(850)
          return inertia.redirect('/settings', {
            flash: { message: 'Your settings were updated.' },
          })
        }),
      ],
    } satisfies Scenario,
  },
}
