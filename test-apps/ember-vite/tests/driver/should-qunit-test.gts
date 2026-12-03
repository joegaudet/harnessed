import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import { createQuery, testId } from '@harnessed-ts/core';
import { ember } from '@harnessed-ts/ember';

/**
 * QUnit fails a test that makes no assertion. This test makes only `.should`
 * checks: `install(QUnit)` in test-helper counts each one that passes.
 */
module('driver: should checks under QUnit', function (hooks) {
  setupRenderingTest(hooks);

  test('a test with only should checks passes', async function () {
    await render(<template><p data-testid="greeting">Hello</p></template>);
    const greeting = createQuery(ember(), [], testId('greeting'));
    await greeting.should.readAs('Hello');
    await greeting.should.not.be.absent();
  });
});
