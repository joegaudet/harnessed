# Configuration

```ts
// harnessed.config.ts
import { defineConfig } from '@harnessed-ts/core'

export default defineConfig({
  testIdAttribute: 'data-testid',
  defaultTimeout: 5000,
  retryAssertions: false,
  layout: { components: 'src/components', pages: 'src/pages', harnesses: 'harness' },
  testIdPattern: { widget: 'ui-<kebab>', page: 'page-<kebab>' },
})
```

Everything that needs these settings reads them from this one file. `@harnessed-ts/eslint-plugin`
and `@harnessed-ts/claude` load the file themselves. The linter searches upward from the file that
it checks. So a monorepo and an editor started anywhere both find the right file.

`testIdAttribute` also configures Testing Library and Playwright for you. Its value is a plain
attribute name, which matches by value (`data-testid`, `data-test`). Or it is a prefix that ends in
`*`, which matches by presence (`data-test-*`, for ember-test-selectors). See
[Selectors](selectors.md).

The runtime half is explicit. Your test setup already transforms TypeScript, and a bundler-free
loader has no reason to run there:

```ts
// vitest setup file
import { applyConfig } from '@harnessed-ts/core'
import config from '../harnessed.config'

applyConfig(config)
```

`retryAssertions` makes a [should assertion](should-assertions.md) read again
until it passes or `defaultTimeout` runs out, instead of reading once.
`@harnessed-ts/cypress/support` turns it on, to match Cypress's own `.should`.
