import { Form } from '@inertiajs/react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { inertia, type Scenario } from 'storybook-addon-inertia-react'
import './style.css'

function Frame({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <main className="studio">
      <h1>{title}</h1>
      {children}
    </main>
  )
}

function Editor({ status }: { status?: string }) {
  return (
    <Form method="post" action="/drafts/7?_method=PATCH">
      {({ errors, processing }) => (
        <>
          <label htmlFor="subject">Subject</label>
          <input id="subject" name="subject" />
          {errors.subject && <p role="alert">{errors.subject}</p>}
          <button disabled={processing}>Save draft</button>
          {status && <p role="status">{status}</p>}
        </>
      )}
    </Form>
  )
}
Editor.layout = ({ number }: { number: number }) => ({
  title: 'Edit draft ' + number,
})

export default { title: 'Examples/Editor', component: Editor } satisfies Meta<
  typeof Editor
>
export const Update: StoryObj<typeof Editor> = {
  parameters: {
    inertia: {
      mode: 'navigate',
      component: 'Editor',
      url: '/drafts/7/edit',
      props: { number: 7 },
      layout: () => Frame,
      handlers: () => [
        inertia.route({ url: '/drafts/7', method: 'patch' }, ({ data }) =>
          data.subject
            ? inertia.success({ status: 'Saved ' + data.subject })
            : inertia.errors({ subject: 'Add a subject.' }),
        ),
      ],
    } satisfies Scenario,
  },
}
