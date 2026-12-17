import { Link, router, useForm, usePage, useRemember } from '@inertiajs/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { inertia } from 'storybook-addon-inertia-react'
import './style.css'

type Project = { name: string; category: string; progress: number }
const initialProjects: Project[] = [
  { name: 'Atlas', category: 'Brand identity', progress: 85 },
  { name: 'Bloom', category: 'Packaging', progress: 60 },
  { name: 'Canvas', category: 'Web design', progress: 35 },
  { name: 'Drift', category: 'Photography', progress: 90 },
  { name: 'Ember', category: 'Art direction', progress: 40 },
  { name: 'Foxtrot', category: 'Typography', progress: 70 },
]

function paginate(projects: Project[], query = '', page = 1) {
  const matches = projects.filter(({ name }) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return {
    projects: matches.slice((page - 1) * 3, page * 3),
    page,
    pages: Math.max(1, Math.ceil(matches.length / 3)),
    query,
  }
}

function ProjectList() {
  const { projects, query, page, pages, notice } = usePage<
    ReturnType<typeof paginate> & { notice?: string }
  >().props
  const [term, setTerm] = useRemember(query, 'projects.search')
  function search(q: string, number: number) {
    router.get(
      '/projects',
      { q, page: number },
      {
        only: ['projects', 'query', 'page', 'pages', 'notice'],
        preserveState: true,
        preserveScroll: true,
      },
    )
  }
  return (
    <main className="studio">
      <div className="brand">Fieldwork Studio</div>
      <div className="line">
        <h1>Projects</h1>
        <Link className="primary" href="/projects/create" prefetch>
          New project
        </Link>
      </div>
      {notice && <p role="status">{notice}</p>}
      <form
        role="search"
        className="line"
        onSubmit={(event) => {
          event.preventDefault()
          search(term, 1)
        }}
      >
        <input
          type="search"
          aria-label="Search projects"
          placeholder="Search projects"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
        <button>Search</button>
      </form>
      <ul aria-label="Projects">
        {projects.map(({ name, category, progress }, index) => (
          <li key={index}>
            <span className="mark" aria-hidden="true">
              {['◐', '✳', '◒'][index]}
            </span>
            <div className="name">
              {name}
              <small>{category}</small>
            </div>
            <progress
              aria-label={name + ' progress'}
              max={100}
              value={progress}
            />
            <span className="percent">{progress}%</span>
          </li>
        ))}
      </ul>
      {!projects.length && (
        <p role="status">No projects found. Try another name.</p>
      )}
      <nav className="line" aria-label="Pagination">
        <button disabled={page <= 1} onClick={() => search(query, page - 1)}>
          Previous
        </button>
        <small aria-live="polite">
          Page {page} of {pages}
        </small>
        <button
          disabled={page >= pages}
          onClick={() => search(query, page + 1)}
        >
          Next
        </button>
      </nav>
    </main>
  )
}

function CreateProject() {
  const form = useForm({ name: '' })
  return (
    <main className="studio">
      <div className="brand">Fieldwork Studio</div>
      <h1>New project</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          form.post('/projects')
        }}
      >
        <label htmlFor="name">Project name</label>
        <input
          id="name"
          placeholder="e.g. Northwind"
          value={form.data.name}
          onChange={(event) => {
            form.setData('name', event.target.value)
            form.clearErrors('name')
          }}
          aria-invalid={!!form.errors.name}
          aria-describedby={form.errors.name ? 'error' : undefined}
        />
        {form.errors.name && (
          <p role="alert" id="error">
            {form.errors.name}
          </p>
        )}
        <div className="line">
          <Link href="/projects">Cancel</Link>
          <button className="primary" disabled={form.processing}>
            {form.processing ? 'Creating…' : 'Create project'}
          </button>
        </div>
      </form>
    </main>
  )
}

function handlers() {
  const records = [...initialProjects]
  return [
    inertia.get('/projects', ({ url }) =>
      inertia.page(
        'Projects/Index',
        {
          ...paginate(
            records,
            url.searchParams.get('q') ?? '',
            Number(url.searchParams.get('page')) || 1,
          ),
          notice: null,
        },
        url.pathname + url.search,
      ),
    ),
    inertia.get('/projects/create', () =>
      inertia.page('Projects/Create', {}, '/projects/create'),
    ),
    inertia.post('/projects', async ({ data }) => {
      await inertia.delay(300)
      const name = String(data.name ?? '').trim()
      if (!name) return inertia.errors({ name: 'Enter a project name.' })
      records.unshift({ name, category: 'New project', progress: 0 })
      return inertia.page(
        'Projects/Index',
        { ...paginate(records), notice: 'Project created.' },
        '/projects',
      )
    }),
  ]
}

const shared = {
  mode: 'navigate',
  handlers,
  pages: { 'Projects/Index': ProjectList, 'Projects/Create': CreateProject },
}
export default { title: 'Examples/Projects' } satisfies Meta

export const List: StoryObj = {
  render: () => <ProjectList />,
  parameters: {
    inertia: {
      ...shared,
      component: 'Projects/Index',
      url: '/projects',
      props: paginate(initialProjects),
    },
  },
}
export const Create: StoryObj = {
  render: () => <CreateProject />,
  parameters: {
    inertia: {
      ...shared,
      component: 'Projects/Create',
      url: '/projects/create',
      props: {},
    },
  },
}
