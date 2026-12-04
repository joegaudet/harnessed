# Selectors

`testId('x')`, `role('button', { name: /save/i, level: 2 })`, `label('Email')`,
`text(/expired/)`, `placeholder('you@example.com')`. Each returns a `Selector`, a
plain data description of a query.

`testId('x')` matches `data-testid="x"` by default. With
`configure({ testIdAttribute: 'data-test-*' })`, it matches the
[ember-test-selectors](https://github.com/mainmatter/ember-test-selectors) style instead. It then
matches any element that has the attribute `data-test-x`, whatever its value. So
`<span data-test-productions-count>` is `testId('productions-count')`. Any prefix that ends in `*`
works the same way (`data-qa-*`).

`frame(selector)` marks an `<iframe>`. When you use it as a host, the harness's `self` is the iframe
element. The harness's fields resolve inside the frame's document:

```ts
@Harness({ host: frame(testId('payment-frame')) })
class PaymentFrame extends ComponentHarness {
  @ByRole('button', { name: 'Pay' }) private accessor pay!: Query
}
```

To reuse a harness written for the framed app itself, pass the iframe to `@ChildHarness` instead.
The child harness does not change:

```ts
@ChildHarness(CheckoutPage, { frame: testId('checkout-frame') }) accessor checkout!: CheckoutPage
```

Playwright also enters cross-origin frames. The dom driver can enter only same-origin frames,
because jsdom cannot load another origin's document.
