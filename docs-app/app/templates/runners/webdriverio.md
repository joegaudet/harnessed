# WebdriverIO

```bash
npm i -D @harnessed-ts/core @harnessed-ts/webdriverio   # WebdriverIO 10
```

Build the env from the testrunner's `browser`. Then give it to any harness or page. Register the
matchers once, from a spec or the config's `before` hook:

```ts
import { wdio } from '@harnessed-ts/webdriverio'
import '@harnessed-ts/webdriverio/matchers' // toBeAbsent, toBeSelected, toReadAs
import { browser, expect } from '@wdio/globals'

it('signs in', async () => {
  const login = new LoginPage(wdio(browser))
  await login.goto() // browser.url(), resolved against baseUrl
  await login.form.fillIn({ email: 'ada@example.com', password: 'hopper' })
  await expect(login.form.errorQuery).toBeAbsent()
})
```

On a harness or a query, `toBeSelected` is harnessed's (`aria-pressed`). On a WebdriverIO element,
it is still expect-webdriverio's own (`isSelected`).

Under Mocha you can assert in Chai's style instead: `chai.use(harnessedChai)`
from `@harnessed-ts/chai`, then `await expect(banner).to.be.absent`.

The driver injects the shared resolver into each document on first use. Under BiDi, it also
registers the resolver as a preload script, so later documents start with it. `testIdAttribute`
travels with every call. Differences from the other drivers:

- **Frames**: the driver enters frames through WebDriver, so cross-origin frames work. Under BiDi,
  it uses the frame's own browsing context. Under Classic, it uses `switchFrame` and switches back
  afterwards. An error inside a frame names the scope chain from that frame inward.
- **`isVisible()`** is WebDriver's `isDisplayed()`, a layout check. The driver applies it to the
  target and to every iframe on the way to the target. Like Playwright's, it answers at once. It
  does not wait for the target.
- **`currentUrl`** is the top-level URL as of the driver's last round-trip: `goto()`,
  `assertPathname()`, or any query. After an in-app navigation, `await page.assertPathname(...)`
  before you read it.
- **`fill()` and `clear()`** select the existing value and delete it by keyboard, so a controlled
  input sees the edit. The driver sets date, time, colour and range inputs directly, as WebdriverIO
  does.
- **`press()`** takes Playwright's key names and `+` chords (`'Shift+Tab'`,
  `'ControlOrMeta+a'`). Bindings are the platform's: `Control+a` does not select
  all on macOS.
- **Waits** run inside the page, so a `timeout` above the session's script
  timeout (30s by default) needs `browser.setTimeout({ script })`.

**Should style:** run `npm i -D @harnessed-ts/should`. Then import `@harnessed-ts/should/register`
from the top of each spec, or from `wdio.conf.ts`. Every harness and target gets a `.should`. Await
each assertion:

```ts
await form.error.should.be.null() // expect(await form.error()).toBeNull()
await form.error.should.not.be.null()
await page.banner.should.be.absent() // a @ChildHarness, or form.self
```

See [Should assertions](../writing-harnesses/should-assertions.md).

**Mocking:** call `mock(wdio(browser))` from `@harnessed-ts/webdriverio/mock`, which mocks over
WebDriver BiDi. See [Mocking APIs](../mocking/mocking-apis.md).
