# Installation

```bash
npm i -D @harnessed-ts/core

# plus the driver(s) you use
npm i -D @harnessed-ts/dom             # Testing Library / jsdom
npm i -D @harnessed-ts/playwright      # Playwright
npm i -D @harnessed-ts/ember           # Ember: ember-qunit, ember-exam, Vitest
npm i -D @harnessed-ts/cypress         # Cypress: e2e and component tests
npm i -D @harnessed-ts/webdriverio     # WebdriverIO 10
npm i -D @harnessed-ts/vitest-browser  # Vitest browser mode
npm i -D @harnessed-ts/puppeteer       # Puppeteer
npm i -D @harnessed-ts/testcafe        # TestCafe
npm i -D @harnessed-ts/nightwatch      # Nightwatch 3: e2e and component tests
npm i -D @harnessed-ts/angular         # Angular 21+, zoneless: TestBed or a bootstrapped app
npm i -D @harnessed-ts/page            # page objects: screens composed of harnesses
npm i -D @harnessed-ts/gherkin         # Gherkin: world, page registry, {page}

# plus the assertion style your runner uses, if it is not `expect.extend`-based
npm i -D @harnessed-ts/qunit        # assert.harness(x) — ember-qunit, QUnit
npm i -D @harnessed-ts/chai         # expect(x).to.be.absent — Mocha, Cypress

# or should style, under any runner
npm i -D @harnessed-ts/should       # await form.error.should.be.null()
```

`@harnessed-ts/core` depends on no driver. A jsdom-only project never resolves Playwright. A Cypress
project never resolves Puppeteer. Each runner's page under Runners lists exactly what that runner
needs.

## Required setup

You write harnesses with standard decorators and `accessor` fields. These need two things.

**1. Three compiler options.** Extend the shipped config to get them:

```jsonc
// tsconfig.json
{
  "extends": "@harnessed-ts/core/tsconfig.json",
  // → target: ES2022, useDefineForClassFields: true, lib includes ESNext.Decorators
}
```

**2. A transform that lowers them.** No JavaScript runtime can parse `accessor` yet. Vite's default
transform does not change it. Add the plugin first in the list:

```ts
import { harnessedDecorators } from '@harnessed-ts/core/vite'

export default defineConfig({
  plugins: [harnessedDecorators(), react()],
})
```

Both your Vite config and your Vitest config need it. Playwright's own transform handles decorators
already, so its config does not. Without Vite, a loader does the same lowering. Use
`node --import @harnessed-ts/core/register` for node:test, and the `@harnessed-ts/core/bun` preload
for `bun test` (see [node:test](../runners/node-test.md) and [Bun](../runners/bun.md)).

> If you omit one of the two steps, the failure comes at runtime, not at typecheck. Each decorated
> field becomes a syntax error or loses its getter with no error.

**Ember, and any app compiled by Babel with legacy decorators.** Your app's `@tracked`, `@service`
and `@action` need the legacy transform. So the app cannot switch all its files at once.

`@harnessed-ts/core/babel` takes only harness files: `*.harness.*` and `*.page.*` files, and each
file under a `harness/` or `harnesses/` directory. It matches these names against the path relative
to the Babel root. It compiles these files with the standard transform before the app's own
decorator plugins see them. It does not change other files. List it first:

```js
// babel.config.cjs — Embroider + Vite (the Ember 6+ blueprint)
module.exports = {
  plugins: [
    require.resolve('@harnessed-ts/core/babel'),
    // …the blueprint's plugins, decorator-transforms among them
  ],
}

// ember-cli-build.js — classic builds
const app = new EmberApp(defaults, {
  babel: { plugins: [require.resolve('@harnessed-ts/core/babel')] },
})
```

```bash
npm i -D @babel/plugin-proposal-decorators @babel/plugin-transform-typescript @babel/plugin-transform-class-static-block
```

The plugin needs Babel 7.24 or later. If your harnesses are in a different place, pass
`[require.resolve('@harnessed-ts/core/babel'), { include: ['tests/pages/'] }]`. Also pass it if your
app's own legacy-decorated files use one of those names. A string matches as a substring of the
root-relative path. A RegExp also works.

Type-checking needs the same split. An Ember `tsconfig.json` sets `experimentalDecorators`, and with
that option you cannot decorate `accessor` fields. Give the harness directory its own project.
Reference that project from the app's project. Then check with `ember-tsc --build` (or
`tsc --build`):

```jsonc
// tests/harness/tsconfig.json
{
  "extends": "@harnessed-ts/core/tsconfig.json",
  "compilerOptions": { "composite": true, "emitDeclarationOnly": true, "outDir": "../../tmp/harness-types" },
  "include": ["**/*.ts"],
}

// tsconfig.json — the app's
{ "exclude": ["tests/harness"], "references": [{ "path": "./tests/harness" }] }
```
