import { fileURLToPath } from 'node:url'
import type { StorybookConfig } from '@storybook/react-vite'
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../stories/**/*.stories.tsx'],
  addons: [
    fileURLToPath(import.meta.resolve('storybook-addon-inertia-react/preset')),
  ],
  typescript: { reactDocgen: false },
}
export default config
