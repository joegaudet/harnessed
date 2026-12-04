# Vue

Nothing about a harness changes. Render with `@testing-library/vue`. Then build the env as for any
Testing Library test:

```ts
// vite.config.ts / vitest.config.ts: harnessedDecorators() first
plugins: [harnessedDecorators(), vue()]
```

```ts
import { dom } from '@harnessed-ts/dom'
import userEvent from '@testing-library/user-event'
import { render } from '@testing-library/vue'

const { baseElement } = render(LoginForm)
const form = new LoginFormHarness(
  dom({ user: userEvent.setup(), container: baseElement as HTMLElement }),
)
await form.signInAs('ada@example.com', 'hunter2')
```

A `{ global: true }` field can reach `<Teleport to="body">` content. In Vitest browser mode, use
`await render(LoginForm)` from `vitest-browser-vue`. Then use
`vitestBrowser({ container: baseElement })`. Vue does not add `px` to numbers in a style object. So
write `'12px'` where a layout depends on the value.
