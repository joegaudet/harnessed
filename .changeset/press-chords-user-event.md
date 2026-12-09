---
'@harnessed-ts/resolve': patch
'@harnessed-ts/dom': patch
'@harnessed-ts/cypress': patch
'@harnessed-ts/angular': patch
'@harnessed-ts/vitest-browser': patch
---

`press()` takes a Playwright chord such as `Control+k` or `Shift+ArrowRight` in the dom, Cypress, Angular and Vitest browser drivers. Before, these drivers sent the chord to user-event as one key, and user-event threw a syntax error. Now the modifiers are held down around the last key, as in the Playwright and Ember drivers.
