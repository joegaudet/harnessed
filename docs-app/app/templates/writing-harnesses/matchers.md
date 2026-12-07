# Matchers

```ts
import '@harnessed-ts/dom/matchers' // or '@harnessed-ts/playwright/matchers'

await expect(card).toBeSelected()
await expect(banner).toBeAbsent()
await expect(price).toReadAs(/^\$/)
```

They take a target or a harness. The matcher is `toReadAs`. The name is not `toHaveText`, because Playwright
already ships a `toHaveText` for Locators.

Two other assertion styles have the same three checks, with the same failure messages. A runner is
likely to use one of them. All of these checks are async, so await them.

```ts
// QUnit (ember-qunit): call install(QUnit) once, from tests/test-helper
import { install } from '@harnessed-ts/qunit'
install(QUnit)

await assert.harness(card).isSelected() // .isNotSelected()
await assert.harness(banner).isAbsent() // .isPresent()
await assert.harness(price).readsAs(/^\$/) // .doesNotReadAs()

// Chai (Mocha, Cypress, WebdriverIO under Mocha)
import { harnessedChai } from '@harnessed-ts/chai'
chai.use(harnessedChai)

await expect(card).to.be.selected
await expect(banner).to.be.absent // .not.to.be.absent
await expect(price).to.readAs(/^\$/)
```

A failure under QUnit or Chai also reports the actual value beside the expected value. So their
reporters show both.

The should style writes the same checks as `await card.should.be.selected()`. It can also assert on
what a harness method returns: `await form.error.should.be.null()`. See
[Should assertions](should-assertions.md).
