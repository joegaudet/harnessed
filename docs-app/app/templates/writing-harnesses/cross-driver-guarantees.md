# Cross-driver guarantees

A spec in `packages/conformance` backs each item below. Each spec runs, unchanged, under every
driver. A driver that disagrees with another driver fails the build. This agreement is the reason
that the abstraction exists.

1. **Absence answers immediately.** `count()` and `isAbsent()` on a target that is not on screen
   return at once. They never wait for a timeout, and they never throw.
2. **Single-target operations are strict.** More than one match raises a `StrictModeViolation` at
   once, and the error names the selector. The operation never picks the first match. This also
   applies to questions and waits: on duplicates, `isVisible()`, `waitFor('visible')` and
   `waitFor('hidden')` reject with the same violation. They do not answer `false` or wait for the
   timeout. Under every driver, the error is core's class, with the same wording. This is also true
   for a driver that resolves in a remote page. So `instanceof StrictModeViolation` tells ambiguity
   apart from absence. An `nth()` past the last match is not ambiguous. There, `isVisible()` answers
   `false` and `waitFor('hidden')` resolves, as for an absent target.
3. **`role` selectors honour `level`.** `@ByRole('heading', { level: 1 })` picks the
   `h1` on a screen that also has an `h2`.
4. **`elementBy()` keeps the harness's scope.** A selector computed at call time is still scoped to
   the host. So the query does not find a matching node elsewhere on the page.
5. **`{ global: true }` escapes the scope, and only it does.** A global field can reach a portalled
   dialog. A scoped field cannot see it.
6. **A page composes under its own scope.** A component harness or a page nested in a page with
   `@ChildHarness` inherits the page's scope chain. So it does not find a matching node elsewhere on
   the screen.
7. **Readiness is one check, phrased one way.** `expectReady()` resolves once the page's
   `waitForReady()` resolves. Otherwise, it rejects with an error that names the page. The error is
   `<Page> did not become ready.`, with the original failure as `cause`. If an explicit
   `{ timeout }` elapsed first, the error is `<Page> did not become ready within <n>ms.` instead.
   `isReady()` answers `false` and never throws.
8. **Transitions hand back a ready page.** `transitionTo(NextPage)` constructs the next page in the
   same scope. It awaits the page's readiness, and then returns the page.
9. **A page constructs under every driver.** Only `goto()` and the URL members need a driver that
   can navigate. Under a driver that cannot, they fail at call time with
   `the "<driver>" driver cannot navigate`. `goto()` on a page with no `path` fails with
   `<Page> declares no path`, before it touches the driver. `urlFor()` resolves the URL that
   `goto()` would visit, under any driver, navigating or not.
10. **A frame is a scope boundary, crossed only by `frame()`.** A harness nested through a frame
    reads and drives the frame's document. A scoped query outside the frame never sees into it.
    `{ global: true }` inside the frame stays in the frame's document. A frame marker on anything
    but an `<iframe>` rejects. A page nested in a frame refuses its URL members with
    `<Page> is nested in a frame`. The dom driver enters only same-origin frames, and names the
    frame that it cannot enter.
11. **A `data-test-*` test id matches by presence, under the same rules.** With
    `testIdAttribute: 'data-test-*'`, `testId('x')` finds every element that has `data-test-x`,
    whatever its value. It never finds an element that only has `data-testid="x"`. Scope,
    strictness, `{ global: true }`, frames and immediate absence hold exactly as above. An id can
    contain only letters, digits, `-`, `_`, `.` and `:`. Under every driver, any other id (or a
    `RegExp`) fails with an error. The driver never splices it into a selector.
12. **`boundingBox()` measures against the top-level viewport.** It returns the border box in CSS
    pixels. It offsets the box by every frame that it crosses, inside each iframe's border and
    padding. A node that draws no box reads as all zeros. It is strict. On an absent target, it
    waits for the timeout and then rejects, as `text()` does.
13. **`upload()` sets a file input's files and fires `change`.** It works on the input or its
    `<label>`, and replaces any earlier selection. The page sees each file's name and bytes. It
    refuses at once, with one wording, a target that is not a file input. It also refuses several
    files for an input that is not `multiple`.

Where the drivers cannot match, this page documents the difference and does not hide it:

- **`isVisible()`** is a layout check under every driver except the dom driver. The check needs a
  non-empty box that `visibility` does not hide, inside frames that are also visible. jsdom computes
  no layout, so under the dom driver it is a computed-style check. There, a node with no box reads
  as visible. For the same answer from jsdom and a browser, assert on absence or on state.
  Do not assert on visibility.
- **`boundingBox()`** under the dom driver is jsdom's `getBoundingClientRect()`. jsdom computes no
  layout, so every box is all zeros. Assert sizes under a browser driver. Under ember-qunit, the app
  renders inside `#ember-testing`. ember-qunit draws it at half size inside a transformed container,
  and the boxes there are what is drawn. In a suite that asserts sizes, turn off this transform: set
  `transform: none` on `#ember-testing-container`, and `transform: none; width: 100%; height: 100%`
  on `#ember-testing`.
- **`upload()`** passes each `File` unchanged under the dom driver, Ember, Cypress (real events or
  not), Vitest browser and Playwright. Puppeteer, WebdriverIO and TestCafe take only paths, so the
  driver first writes each file to a temporary directory. The name and bytes of each file arrive.
  But the browser infers `type` from the extension, and `lastModified` is the time of writing. The
  browser must also share the test's file system (a remote WebDriver grid does not). user-event,
  behind the in-page drivers, drops files that an `accept` attribute rules out, but the browser
  drivers set them. Do not rely on `accept` filtering in a test.
- **Frames** are same-origin only under the dom driver, Ember, Cypress, TestCafe and Vitest browser
  mode. These drivers resolve inside the page and cannot read a cross-origin document. Playwright,
  Puppeteer and WebdriverIO enter frames from outside the page, so cross-origin frames work there.
- **`currentUrl`** is synchronous. WebdriverIO and TestCafe read the page asynchronously. So under
  these drivers, the value is the URL as of the driver's last call. After an in-app navigation, run
  `await page.assertPathname(...)` before you read the URL. This call polls.
- **Navigation** needs an address bar. Under the dom driver, Vitest browser mode, Cypress component
  tests and Ember rendering tests, a page constructs and reads. But these drivers refuse `goto()`
  and the URL members.
- **`check()` / `uncheck()`** need a real checkbox or radio under Playwright. For a non-native
  control, read `aria-checked`. Every driver prefers this attribute when it is present.
