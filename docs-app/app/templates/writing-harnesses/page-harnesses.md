# Page harnesses

A page harness is one test object for each screen. It knows what the screen contains and how to tell
that the screen has arrived. If the screen has a URL, the page also knows how to get there. A page
nests component harnesses and other pages with `@ChildHarness`. Tests enter through the page.

```ts
@Harness({ host: testId('page-checkout') })
class CheckoutPage extends PageHarness<{ token: string }> {
  override get path() {
    return '/checkout?token=$token'
  }

  @ChildHarness(CartHarness) accessor cart!: CartHarness

  protected async waitForReady(): Promise<void> {
    await this.self.waitFor('visible')
  }

  async placeOrder(): Promise<ConfirmationPage> {
    await this.cart.checkout()
    return this.transitionTo(ConfirmationPage)
  }
}

// a real browser
const checkout = new CheckoutPage(pw(page))
await checkout.goto({ token })
const confirmation = await checkout.placeOrder()

// jsdom — the test renders the app, then waits for the page
render(<App />)
const rendered = new CheckoutPage(dom({ user: userEvent.setup() }))
await rendered.expectReady()
```

A page constructs under **every** driver. The page resolves navigation lazily. So only `goto()` and
the URL members need a driver that can drive an address bar. Under a driver that cannot (jsdom has
no URL), they fail at call time with one readable error.

`path` is optional. A page reached by URL overrides `get path()`. The type parameter declares its
params, so `goto()` gets a type check against the path. Substitution is textual, so it works in the
query string and in the path. It replaces **every** occurrence, and it URL-encodes the value.

A page reached by interaction leaves `path` out. On such a page, `goto()` refuses with an error. It
is not a silent no-op.

`waitForReady()` runs behind `goto()` and `expectReady()`. It must never be empty. An empty one
satisfies the abstract member, but it removes the wait with no warning. Then the failure occurs
later in the test, in an unrelated place. The usual body is one line against the page's own host:
`await this.self.waitFor('visible')`.

With no `{ timeout }`, the waits inside `waitForReady()` set the only time limit. An explicit
timeout adds a second clock. `isReady()` is the probe that does not throw. Pass it a short
`{ timeout }`.

An action returns the page that it leads to with `transitionTo(NextPage)`. This method constructs
`NextPage` with the same env and scope, and awaits its readiness. A shared app shell (nav, header,
toasts) is an **abstract** page base that carries those fields
(`abstract class AppPage extends PageHarness`). Each concrete page extends it and supplies its own
host.

A page also has `currentUrl`, `currentPathname`, `currentSearchParams`, and `assertPathname()`. The
last one waits and compares the **pathname**. So it keeps matching when the URL has a query string.
`urlFor(params)` returns the URL that `goto()` would visit, but does not visit it. It is for a
runner that queues its own navigation (Cypress's `cy.visit`).

`RouteHarness` in `@harnessed-ts/route` is the old name for this class. It is a
deprecated re-export for one release.
