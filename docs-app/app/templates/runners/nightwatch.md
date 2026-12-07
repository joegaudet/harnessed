# Nightwatch

```bash
npm i -D @harnessed-ts/core @harnessed-ts/nightwatch @harnessed-ts/chai chai # Nightwatch 3
```

Build the env from Nightwatch's `browser`. Then give it to any harness or page. Assert with
`@harnessed-ts/chai`, on Chai's own `expect`. Do not use the `expect` global that Nightwatch
installs for its element assertions. The same spec runs under Nightwatch's own runner and under its
Mocha runner (`test_runner: { type: 'mocha' }`):

```ts
import { harnessedChai } from '@harnessed-ts/chai'
import { nightwatch } from '@harnessed-ts/nightwatch'
import * as chai from 'chai'

chai.use(harnessedChai)

describe('sign in', function () {
  it('signs in', async function () {
    const login = new LoginPage(nightwatch(browser))
    await login.goto() // browser.navigateTo(), resolved against launch_url
    await login.form.signInAs('ada@example.com', 'hunter2')
    await chai.expect(login.form.errorBanner).to.be.absent
  })
})
```

The driver injects the shared resolver into each document on first use, through selenium-webdriver's
`executeScript` on `browser.driver`. `testIdAttribute` travels with every call. Actions use the
WebElement and the Actions API. Differences from the other drivers:

- **Frames**: the driver enters a frame with `switchTo().frame()` and leaves it afterwards. So
  cross-origin frames work.
- **`isVisible()`** is the shared layout check in the page (Playwright's rule). It does not use
  selenium's `isDisplayed()`. An `opacity: 0` node is visible.
- **`currentUrl`** is the top-level URL as of the driver's last round-trip. After an in-app
  navigation, `await page.assertPathname(...)` before you read it.
- **`goto()`** resolves a relative path against `launch_url`. Without one, the driver refuses the
  call.
- **`press()`** takes Playwright's key names and `+` chords.
- **`upload()`** first writes each file to disk. So the browser must share the test's file system.

**Should style:** run `npm i -D @harnessed-ts/should`. Then import `@harnessed-ts/should/register`
from the top of each test file, or from a module that your globals file imports. Every harness and
target gets a `.should`. Await each assertion:

```ts
await form.error.should.be.null() // expect(await form.error()).toBeNull()
await form.error.should.not.be.null()
await page.banner.should.be.absent() // a @ChildHarness, or form.self
```

See [Should assertions](../writing-harnesses/should-assertions.md).

## Component testing

`@nightwatch/react` and `@nightwatch/vue` mount a component through Vite. Mount the component. Then
build the env as in e2e:

```ts
await browser.mountComponent('/src/LoginForm.tsx')
const form = new LoginFormHarness(nightwatch(browser))
```

Under React 19, point the plugin's generated mount script at `react-dom/client` (see
`test-apps/nightwatch-ct/vite.react.config.ts`). Otherwise `@nightwatch/react` 3.1 falls back to
`ReactDOM.render`, which React 19 removed. `@nightwatch/vue` imports `@vue/test-utils` from the
app's own `node_modules`, so install it there.

## Gherkin (Nightwatch's Cucumber runner)

Nightwatch starts a browser for each scenario in its own `Before`.
`Before(nightwatchEnv)` turns that browser into the world's env:

```ts
import { Before, setWorldConstructor, When } from '@cucumber/cucumber'
import { definePages } from '@harnessed-ts/gherkin'
import { HarnessedWorld, nightwatchEnv } from '@harnessed-ts/gherkin/nightwatch'

const pageMap = { checkout: CheckoutPage }
class AppWorld extends HarnessedWorld<{ checkout: CheckoutPage }, typeof pageMap> {
  override pages = definePages(pageMap)
}
setWorldConstructor(AppWorld)
Before(nightwatchEnv)

When('I open the {page} page', async function (this: AppWorld, name: 'checkout') {
  this.bag.checkout = this.open(name)
  await this.bag.checkout.goto()
})
```
