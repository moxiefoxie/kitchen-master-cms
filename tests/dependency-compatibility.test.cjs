const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

test('React Query broadcasts cache updates and removals with the upgraded channel', () => {
  // The experimental adapter does not expose close(), so isolate its channels.
  const result = spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const { enforceOptions } = require('broadcast-channel');
    const { QueryClient } = require('react-query');
    const { broadcastQueryClient } = require('react-query/broadcastQueryClient-experimental');
    enforceOptions({ type: 'simulate' });
    const first = new QueryClient();
    const second = new QueryClient();
    broadcastQueryClient({ queryClient: first, broadcastChannel: 'release-compatibility' });
    broadcastQueryClient({ queryClient: second, broadcastChannel: 'release-compatibility' });
    async function until(check) {
      for (let n = 0; n < 100; n++) {
        if (check()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.fail('cache change was not broadcast');
    }
    (async () => {
      first.setQueryData(['location'], 'Midtown');
      await until(() => second.getQueryData(['location']) === 'Midtown');
      second.setQueryData(['location'], 'Suwanee');
      await until(() => first.getQueryData(['location']) === 'Suwanee');
      first.removeQueries(['location']);
      await until(() => second.getQueryData(['location']) === undefined);
      process.exit(0);
    })().catch(error => { console.error(error); process.exit(1); });
  `], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr);
});

test('minimatch cache cannot inherit case sensitivity from a proto option', () => {
  const { minimatch } = require('minimatch');
  const pattern = 'release-cache-test.txt';
  assert.equal(minimatch('RELEASE-CACHE-TEST.TXT', pattern), false);
  minimatch('RELEASE-CACHE-TEST.TXT', pattern, JSON.parse('{"__proto__":{"nocase":true}}'));
  assert.equal(minimatch('RELEASE-CACHE-TEST.TXT', pattern), false);
  assert.equal(minimatch('RELEASE-CACHE-TEST.TXT', pattern, { nocase: true }), true);
});
