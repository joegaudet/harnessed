# Bun

```bash
bun add -d @harnessed-ts/core @harnessed-ts/dom esbuild \
  @testing-library/dom @testing-library/user-event @happy-dom/global-registrator
```

`bun test` on happy-dom, Bun's documented DOM. Preload the DOM, the decorator
loader and the matchers, in that order:

```toml
# bunfig.toml
[test]
preload = ["./happydom.ts", "@harnessed-ts/core/bun", "@harnessed-ts/dom/matchers/bun", "./cleanup.ts"]
```

```ts
// happydom.ts
import { GlobalRegistrator } from '@happy-dom/global-registrator'
// happy-dom loads no frame documents unless asked, not even about:blank.
GlobalRegistrator.register({
  url: 'http://localhost/',
  settings: { enableIframePageLoading: true },
})

// cleanup.ts — bun:test has no global afterEach for Testing Library to find
import { cleanup } from '@testing-library/react'
import { afterEach } from 'bun:test'
afterEach(cleanup)
```

Tests then read like the Vitest tests, with `expect` from `bun:test`:
`await expect(form.errorBanner).toBeAbsent()`. To give the test files the matchers' types, add
`import '@harnessed-ts/dom/matchers/bun'` to a `.d.ts` file that your tsconfig includes.

Bun compiles standard decorators itself. But it obeys `experimentalDecorators` in the nearest
tsconfig. An Angular or MobX project sets that option for its own code. `@harnessed-ts/core/bun`
first lowers each TypeScript file that uses decorators, with esbuild. So harnesses keep the standard
protocol whatever the tsconfig says.

happy-dom computes no layout, so `isVisible()` and `boundingBox()` behave as under jsdom. Use Bun
1.2 or later.

**Should style:** run `npm i -D @harnessed-ts/should`. Then import `@harnessed-ts/should/register`
from the file that `bunfig.toml` preloads. Every harness and target gets a `.should`. Await each
assertion:

```ts
await form.error.should.be.null() // expect(await form.error()).toBeNull()
await form.error.should.not.be.null()
await page.banner.should.be.absent() // a @ChildHarness, or form.self
```

See [Should assertions](../writing-harnesses/should-assertions.md).
