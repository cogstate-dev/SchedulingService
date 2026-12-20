import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs the prototype with the CTOP Setup Application's own dependencies and
// source. Start it from manage-availability-ui/ (see README.md).
const here = path.dirname(fileURLToPath(import.meta.url))
const app = path.resolve(here, '../../../../../manage-availability-ui')

export default ({
  root: here,
  resolve: {
    alias: {
      react: path.join(app, 'node_modules/react'),
      'react-dom': path.join(app, 'node_modules/react-dom'),
    },
  },
  oxc: { jsx: { runtime: 'automatic' } },
  server: {
    port: 5174,
    fs: { allow: [path.resolve(here, '../../../../..')] },
  },
})
