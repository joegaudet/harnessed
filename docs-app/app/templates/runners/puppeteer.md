# Puppeteer

```bash
npm i -D @harnessed-ts/core @harnessed-ts/puppeteer puppeteer
```

Puppeteer has no test runner, so choose one: Vitest or Jest. Under Vitest, add
`harnessedDecorators()` to the Vitest config (see
[Required setup](../getting-started/installation.md#required-setup)). Then register the matchers
from a setup file:

```ts
// vitest.setup.ts
import '@harnessed-ts/puppeteer/matchers'
// Jest: import { harnessMatchers } from '@harnessed-ts/core'; expect.extend(harnessMatchers)
```

Build the env from a Puppeteer `Page`. In `goto()`, a page's relative `path` resolves against
`baseURL`. Puppeteer, unlike Playwright, has no base URL of its own:

```ts
import { puppeteer } from '@harnessed-ts/puppeteer'
import { launch } from 'puppeteer'

const browser = await launch()
const page = await browser.newPage()
const env = puppeteer(page, { baseURL: 'http://localhost:3000' })

const login = new LoginPage(env)
await login.goto()
await login.form.fillIn({ email: 'ada@example.com' })
await expect(login.form.errorQuery).toBeAbsent()
```

The driver injects `@harnessed-ts/resolve` into each document that it queries. So roles, labels and
strictness resolve exactly as they do under the dom driver. The driver acts through
`ElementHandle`s, so clicks and keys are real browser input.

Differences worth knowing:

- **Frames, cross-origin included.** The driver resolves each `frame()` link in the document around
  it, and enters the frame with `contentFrame()`. So the driver reaches frames that no in-page
  resolver can reach.
- **`isVisible()` uses real layout**, by the same rule as Playwright's. A node with an empty box or
  `visibility: hidden` reads as hidden. So does a node inside a hidden frame. A `display: contents`
  node is as visible as what it contains. Like the dom driver, it waits for the target first. When
  you mean "not on screen", ask `isAbsent()`.
- **`fill()` replaces** the value, as Playwright's does. It selects the current value and inserts
  the new text as one input event. `fill('')` clears the value. It waits, within the timeout, for
  the target to be editable and focused. It rejects a disabled or readonly target. It does not type
  into the element that had focus.
- **Navigation mid-lookup**: the driver retries the lookup in the next document until the timeout.
  So a query that spans a full-page load waits for the load.
- **`press()`** takes Playwright's key names and chords (`Shift+ArrowLeft`).
- **`selectOption()`** matches an option's value, then its label, and replaces a
  multi-select's selection.

**Should style:** run `npm i -D @harnessed-ts/should`. Then import `@harnessed-ts/should/register`
from `vitest.setup.ts`, beside the matchers. Every harness and target gets a `.should`. Await each
assertion:

```ts
await form.error.should.be.null() // expect(await form.error()).toBeNull()
await form.error.should.not.be.null()
await page.banner.should.be.absent() // a @ChildHarness, or form.self
```

See [Should assertions](../writing-harnesses/should-assertions.md).

**Mocking:** call `mock(puppeteer(page))` from `@harnessed-ts/puppeteer/mock` before `goto()`. See
[Mocking APIs](../mocking/mocking-apis.md).
