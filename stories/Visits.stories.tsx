import { Link, usePage, WhenMounted } from '@inertiajs/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { inertia, type Scenario } from 'storybook-addon-inertia-react'
import './style.css'

type BriefProps = { studio: string; title: string; summary?: string }

function Brief() {
  const { studio, title, summary } = usePage<BriefProps>().props
  return (
    <main className="studio">
      <div className="brand">{studio}</div>
      <h1>{title}</h1>
      <p role="status">{summary ?? 'Loading brief…'}</p>
    </main>
  )
}

function Library() {
  const { studio } = usePage<{ studio: string }>().props
  return (
    <main className="studio">
      <div className="brand">{studio}</div>
      <h1>Brief library</h1>
      <p>Review the art direction for Atlas.</p>
      <WhenMounted fallback={<span>Preparing preview…</span>}>
        <Link
          href="/briefs/atlas"
          component="Brief"
          pageProps={{ title: 'Atlas' }}
          className="primary"
        >
          Open brief
        </Link>
      </WhenMounted>
    </main>
  )
}

const onceProps = { identity: { prop: 'studio' } }
export default { title: 'Examples/Visits' } satisfies Meta
export const Instant: StoryObj = {
  render: () => <Library />,
  parameters: {
    inertia: {
      mode: 'navigate',
      component: 'Library',
      url: '/briefs',
      props: { studio: 'Fieldwork Studio' },
      page: { onceProps },
      pages: { Brief },
      handlers: () => [
        inertia.get('/briefs/atlas', async () => {
          await inertia.delay(1200)
          return inertia.page(
            'Brief',
            {
              studio: 'Fieldwork Studio · refreshed',
              title: 'Atlas',
              summary: 'Pair topographic lines with a forest green palette.',
            },
            '/briefs/atlas',
            { onceProps },
          )
        }),
      ],
    } satisfies Scenario,
  },
}
