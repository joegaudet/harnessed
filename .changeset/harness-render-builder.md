---
'@harnessed-ts/core': minor
'@harnessed-ts/ember': minor
'@harnessed-ts/dom': minor
'@harnessed-ts/vitest-browser': minor
'@harnessed-ts/angular': minor
---

`Harness.render(target, options?)` renders a component and returns a harness bound to it, in one call. It waits until the harness's host is on screen. Under Ember: `await LoginFormHarness.render(<template><LoginForm /></template>)`.

Register the runtime's renderer once, in the test setup. Each helper takes the runtime's own `render`:

- `useEmberRender(render)` from `@harnessed-ts/ember`, with `render` from `@ember/test-helpers`.
- `useTestingLibrary(render)` from `@harnessed-ts/dom`, with the `render` of `@testing-library/react`, `/vue`, `/svelte` or `/solid`. Pass `{ scope: 'container' }` to scope each harness to its own render.
- `useVitestBrowserRender(render)` from `@harnessed-ts/vitest-browser`, with a `vitest-browser-*` `render`.
- `useAngularRender(render)` from `@harnessed-ts/angular`, with `render` from `@testing-library/angular`.

Core has new exports for adapters: `registerRenderer`, `registeredRenderers`, `rendererFor`, `renderHarness`, `resetRenderers`, and the types `Renderer`, `RenderResult`, `RenderOptions` and `RegisterRendererOptions`. `render()` options are `renderer`, `renderOptions`, `waitForHost` and `timeout`. A page-driving runner registers no renderer: there, `render()` fails with an error that points to `goto()`. `new Harness(env)` works as before.
