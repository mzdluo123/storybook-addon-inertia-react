/// <reference types="vite/client" />
import { Form, router, usePage, useRemember } from '@inertiajs/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { inertia, type Scenario } from 'storybook-addon-inertia-react'
import './style.css'

export default { title: 'Examples/Advanced' } satisfies Meta

function story(render: () => React.ReactNode, scenario: Scenario): StoryObj {
  return {
    render: () => (
      <main className="studio">
        <div className="brand">Fieldwork Studio</div>
        {render()}
      </main>
    ),
    parameters: { inertia: { mode: 'navigate', ...scenario } },
  }
}

function Artwork() {
  const { filename } = usePage<{ filename?: string }>().props
  return (
    <>
      <h1>Project artwork</h1>
      <Form action="/artwork" method="post" resetOnSuccess>
        {({ processing, progress, errors }) => (
          <>
            <label htmlFor="artwork">Artwork</label>
            <input id="artwork" type="file" name="artwork" required />
            {errors.artwork && <p role="alert">{errors.artwork}</p>}
            {processing && (
              <progress
                aria-label="Upload progress"
                value={progress?.percentage}
                max={100}
              />
            )}
            <button className="primary" disabled={processing}>
              Upload
            </button>
            {filename && !processing && (
              <p role="status">Uploaded {filename}</p>
            )}
          </>
        )}
      </Form>
    </>
  )
}

export const Upload = story(() => <Artwork />, {
  component: 'Artwork',
  url: '/artwork',
  handlers: () => [
    inertia.post('/artwork', async ({ data }) => {
      await inertia.delay(400)
      const file = data.artwork
      if (!(file instanceof File) || !file.size)
        return inertia.errors({ artwork: 'Choose a non-empty file.' })
      return inertia.page('Artwork', { filename: file.name })
    }),
  ],
})

function Handle() {
  const { saved } = usePage<{ saved?: string }>().props
  return (
    <>
      <h1>Studio profile</h1>
      <Form
        action="/profile"
        method="post"
        setDefaultsOnSuccess
        validationTimeout={150}
      >
        {({ processing, validating, validate, valid, errors, isDirty }) => (
          <>
            <label htmlFor="handle">Studio handle</label>
            <small id="hint">Try atlas to see a taken handle.</small>
            <input
              name="handle"
              id="handle"
              required
              aria-invalid={!!errors.handle}
              aria-describedby={errors.handle ? 'hint error' : 'hint'}
              onBlur={() => validate('handle')}
            />
            {errors.handle ? (
              <p role="alert" id="error">
                {errors.handle}
              </p>
            ) : (
              <p role="status">
                {validating
                  ? 'Checking…'
                  : saved && !isDirty
                    ? 'Saved ' + saved
                    : valid('handle')
                      ? 'Available'
                      : ''}
              </p>
            )}
            <button className="primary" disabled={processing}>
              Save
            </button>
          </>
        )}
      </Form>
    </>
  )
}

export const Precognition = story(() => <Handle />, {
  component: 'Profile',
  url: '/profile',
  handlers: () => [
    inertia.post('/profile', ({ request, data }) => {
      const handle = String(data.handle ?? '').trim()
      const issue = !handle
        ? 'Enter a handle.'
        : handle.toLowerCase() === 'atlas'
          ? 'That handle is taken.'
          : null
      if (request.headers.has('Precognition'))
        return inertia.validation(issue ? { handle: issue } : {})
      return issue
        ? inertia.errors({ handle: issue })
        : inertia.page('Profile', { saved: handle })
    }),
  ],
})

type Task = { title: string; done: boolean }
function Tasks() {
  const { tasks } = usePage<{ tasks: Task[] }>().props
  const [draft, setDraft] = useRemember('', 'tasks.draft')
  return (
    <>
      <h1>Studio tasks</h1>
      <form
        className="line"
        onSubmit={(event) => {
          event.preventDefault()
          router.appendToProp('tasks', { title: draft.trim(), done: false })
          setDraft('')
        }}
      >
        <input
          aria-label="Task"
          placeholder="Review the brief"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button className="primary" disabled={!draft.trim()}>
          Add task
        </button>
      </form>
      <ul aria-label="Tasks">
        {tasks.map(({ title, done }, index) => (
          <li key={index}>
            <span className="name">{title}</span>
            <button
              disabled={done}
              onClick={() => router.replaceProp(`tasks.${index}.done`, true)}
            >
              {done ? 'Done' : 'Complete'}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

export const Client = story(() => <Tasks />, {
  component: 'Tasks',
  url: '/tasks',
  props: { tasks: [] },
})
