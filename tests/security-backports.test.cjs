const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const auth = path.join(root, 'node_modules/@strapi/admin/dist/admin/admin/src/pages/Auth/utils');

for (const format of ['js', 'mjs']) {
  test(`admin ${format}: login redirect rejects browser-normalized external paths`, async () => {
    const { getRedirectTo } = await import(pathToFileURL(`${auth}.${format}`).href);
    for (const target of ['//evil.example', '/\\evil.example', '\\/evil.example', '/\t/evil.example', '/\n/evil.example', '/\r/evil.example', 'https://evil.example', 'javascript:alert(1)', '/\u0000/evil.example']) {
      assert.equal(getRedirectTo('?redirectTo=' + encodeURIComponent(target)), '/', JSON.stringify(target));
    }
    for (const target of ['/content-manager/collection-types/api::menu-item.menu-item?page=2', '/settings/users', '/content-manager?q=a%26b', '/content-manager?q=%2F%2Fevil.example']) {
      assert.equal(getRedirectTo('?redirectTo=' + encodeURIComponent(target)), target);
    }
  });
}

for (const entry of ['router.cjs.js', 'router.js', 'router.umd.js']) {
test(`router ${entry}: long slash paths finish and matching is preserved`, () => {
  const script = `const a=require('node:assert/strict');const r=await import(${JSON.stringify(pathToFileURL(path.join(root, 'node_modules/@remix-run/router/dist', entry)).href)});
    a.equal(r.matchPath('*','/'+'a'.repeat(100)+'/' .repeat(100000)+'x').params['*'].endsWith('x'),true);
    a.equal(r.matchPath('/admin/:id','/admin/42///').params.id,'42');
    a.equal(r.matchPath('/admin/*','/admin/settings/users///').pathnameBase,'/admin');
    a.equal(r.matchPath('/','////').pathnameBase,'/');
    a.equal(r.matchPath('/admin','/other'),null);`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script.replace("const a=require('node:assert/strict');", "import a from 'node:assert/strict';")], { cwd: root, timeout: 2000, encoding: 'utf8' });
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr);
});

}

for (const parent of ['koa-body', 'koa-session']) {
  const req = createRequire(path.join(root, 'node_modules', parent, 'package.json'));
  for (const format of ['cjs', 'esm']) {
    test(`${parent} Zod ${format}: bounded collections reject before visiting elements`, async () => {
      const zod = format === 'cjs' ? req('zod') : await import(pathToFileURL(path.join(path.dirname(req.resolve('zod/package.json')), 'v3/index.js')).href);
      const { z } = zod;
      let visited = 0;
      const element = z.string().superRefine(() => { visited++; });
      for (const schema of [z.array(element).max(2), z.array(element).length(2)]) {
        const result = await schema.safeParseAsync(Array(10000).fill('x'));
        assert.equal(result.success, false);
        assert.equal(result.error.issues.length, 1);
        assert.equal(visited, 0);
        assert.deepEqual(schema.parse(['a','b']), ['a','b']); visited = 0;
      }
      const result = z.set(element).max(1).safeParse(new Set(['a','b','c']));
      assert.equal(result.success, false); assert.equal(visited, 0);
      assert.equal(result.error.issues[0].code, 'too_big');
    });
  }
}

test('AI SDK resolves patched Zod 4 within its supported peer range', () => {
  for (const parent of ['ai','@ai-sdk/provider-utils','@ai-sdk/gateway']) {
    const req = createRequire(require.resolve(`${parent}/package.json`));
    assert.equal(req('zod/package.json').version, '4.6.7');
  }
});
