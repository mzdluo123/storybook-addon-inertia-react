/// <reference types="vite/client" />
import {
  Deferred as DeferredProps,
  InfiniteScroll,
  WhenVisible,
  useForm,
  useHttp,
  usePage,
  usePoll,
} from '@inertiajs/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ComponentType } from 'react'
import { inertia } from 'storybook-addon-inertia-react'
import type { Scenario } from 'storybook-addon-inertia-react'
import './style.css'

export default { title: 'Examples/Requests' } satisfies Meta

function example(Component: ComponentType, scenario: Scenario): StoryObj {
  return {
    render: () => (
      <main className="studio">
        <div className="brand">Fieldwork Studio</div>
        <Component />
      </main>
    ),
    parameters: { inertia: { mode: 'navigate', ...scenario } },
  }
}

function Invitation() {
  const invite = useHttp<{ email: string }, { message: string }>({ email: '' })
  return (
    <>
      <h1>Invite a teammate</h1>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void invite.post('/invitations')
        }}
      >
        <label htmlFor="email">Email</label>
        <div className="line">
          <input
            id="email"
            type="email"
            placeholder="alex@example.com"
            aria-invalid={!!invite.errors.email}
            aria-describedby={invite.errors.email ? 'error' : undefined}
            value={invite.data.email}
            onChange={(event) => {
              invite.setData('email', event.target.value)
              invite.clearErrors('email')
            }}
          />
          <button className="primary" disabled={invite.processing}>
            Invite
          </button>
        </div>
        {invite.errors.email && (
          <p id="error" role="alert">
            {invite.errors.email}
          </p>
        )}
        {invite.wasSuccessful && !invite.isDirty && (
          <p role="status">{invite.response?.message}</p>
        )}
      </form>
    </>
  )
}

export const Json = example(Invitation, {
  component: 'Team',
  url: '/team',
  handlers: () => [
    inertia.post('/invitations', async ({ data }) => {
      await inertia.delay(300)
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email))) {
        return inertia.json(
          { errors: { email: ['Enter a valid email address.'] } },
          { status: 422 },
        )
      }
      return inertia.json({ message: 'Invitation sent.' })
    }),
  ],
})

function Insights() {
  const { completion } = usePage<{ completion?: number }>().props
  return (
    <>
      <h1>Studio insights</h1>
      <div role="status">
        <DeferredProps data="completion" fallback={<p>Loading insights…</p>}>
          <strong>{completion}%</strong>
          <small>Tasks completed this week</small>
        </DeferredProps>
      </div>
    </>
  )
}

export const Deferred = example(Insights, {
  component: 'Insights',
  url: '/insights',
  deferred: { completion: 84 },
  delay: 1200,
})

function Activity() {
  const { updates } = usePage<{ updates: number }>().props
  const { start, stop, polling } = usePoll(2000, { only: ['updates'] })
  return (
    <>
      <h1>Studio activity</h1>
      <div className="line">
        <div>
          <strong>{updates}</strong>
          <small>Updates received</small>
        </div>
        <button onClick={polling ? stop : start}>
          {polling ? 'Pause' : 'Resume'}
        </button>
      </div>
    </>
  )
}

export const Polling = example(Activity, {
  component: 'Activity',
  url: '/activity',
  props: { updates: 0 },
  handlers: () => {
    let updates = 0
    return [
      inertia.get('/activity', () =>
        inertia.page('Activity', { updates: ++updates }),
      ),
    ]
  },
})

function Pin() {
  const { pinned } = usePage<{ pinned: boolean }>().props
  const form = useForm({ fail: false })
  return (
    <>
      <h1>Atlas</h1>
      <div className="line">
        <span role="status">{pinned ? 'Pinned' : 'Unpinned'}</span>
        <button
          className="primary"
          disabled={form.processing}
          onClick={() => {
            form
              .optimistic<{ pinned: boolean }>((current) => ({
                pinned: !current.pinned,
              }))
              .post('/pin')
          }}
        >
          {pinned ? 'Unpin' : 'Pin'}
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={form.data.fail}
          onChange={(event) => form.setData('fail', event.target.checked)}
        />{' '}
        Simulate a failed save
      </label>
      {form.errors.fail && <p role="alert">{form.errors.fail}</p>}
    </>
  )
}

export const Optimistic = example(Pin, {
  component: 'Atlas',
  url: '/atlas',
  props: { pinned: false },
  handlers: () => {
    let pinned = false
    return [
      inertia.post('/pin', async ({ data }) => {
        await inertia.delay(900)
        if (data.fail)
          return inertia.errors({ fail: 'Could not save this change.' })
        pinned = !pinned
        return inertia.page('Atlas', { pinned }, '/atlas')
      }),
    ]
  },
})

const entries = [
  'Brief approved',
  'Moodboard shared',
  'Palette selected',
  'Sketches reviewed',
  'Logos delivered',
  'Campaign launched',
]
function batch(page: number) {
  return { entries: { data: entries.slice((page - 1) * 2, page * 2) } }
}
function scroll(page: number) {
  return {
    scrollProps: {
      entries: {
        pageName: 'page',
        currentPage: page,
        nextPage: page < 3 ? page + 1 : null,
        previousPage: null,
        reset: false,
      },
    },
  }
}
function Timeline() {
  const { entries } = usePage<{ entries: { data: string[] } }>().props
  return (
    <>
      <h1>Project timeline</h1>
      <InfiniteScroll
        data="entries"
        as="ol"
        onlyNext
        manual
        preserveUrl
        next={({ fetch, loading, hasMore }) =>
          hasMore ? (
            <button disabled={loading} onClick={() => fetch()}>
              Load more
            </button>
          ) : (
            <small>End of timeline</small>
          )
        }
      >
        {entries.data.map((entry, index) => (
          <li key={entry}>
            <span className="mark">{index + 1}</span>
            {entry}
          </li>
        ))}
      </InfiniteScroll>
    </>
  )
}

export const Infinite = example(Timeline, {
  component: 'Timeline',
  url: '/timeline',
  props: batch(1),
  page: scroll(1),
  handlers: () => [
    inertia.get('/timeline', async ({ url }) => {
      const page = Number(url.searchParams.get('page'))
      await inertia.delay(300)
      return inertia.page('Timeline', batch(page), '/timeline', scroll(page))
    }),
  ],
})

function Credits() {
  const [open, setOpen] = useState(false)
  const { lead } = usePage<{ lead?: string }>().props
  return (
    <>
      <h1>Project credits</h1>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide credits' : 'Show credits'}
      </button>
      {open && (
        <WhenVisible
          data="lead"
          fallback={<p role="status">Loading credits…</p>}
        >
          <p role="status">Design lead · {lead}</p>
        </WhenVisible>
      )}
    </>
  )
}

export const Visible = example(Credits, {
  component: 'Credits',
  url: '/credits',
  handlers: () => [
    inertia.get('/credits', async () => {
      await inertia.delay(500)
      return inertia.page('Credits', { lead: 'Mira Chen' })
    }),
  ],
})
