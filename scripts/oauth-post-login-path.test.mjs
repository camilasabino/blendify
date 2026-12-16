import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
}

const postLoginPath = read(
  'apps/api/src/presentation/http/auth-callback-outcome.ts',
).match(/POST_LOGIN_PATH = '([^']+)'/)?.[1]

const appHomePath = read('apps/web/src/lib/app-routes.ts').match(
  /APP_HOME_PATH = '([^']+)'/,
)?.[1]

const redirects = read('apps/web/public/_redirects')
  .trim()
  .split('\n')
  .map((line) => line.split(/\s+/))

test('the API sends a completed login to the app home', () => {
  assert.equal(postLoginPath, '/create')
  assert.equal(postLoginPath, appHomePath)
})

test('the web serves that path without a redirect', () => {
  assert.ok(!redirects.some(([from]) => from === postLoginPath))
})

test('an API rolled back to the former path still reaches the app home', () => {
  assert.deepEqual(
    redirects.filter(([from]) => from === '/app'),
    [['/app', appHomePath, '302']],
  )
})
