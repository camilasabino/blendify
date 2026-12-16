import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

// Web and API deploy and roll back independently, so the post-login path must
// resolve on the web from before the /app -> /create migration and on the current one.
const PATH_SERVED_BY_BOTH_WEB_VERSIONS = '/app'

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

test('the API sends a completed login to a path the previous web serves', () => {
  assert.equal(postLoginPath, PATH_SERVED_BY_BOTH_WEB_VERSIONS)
})

test('the current web takes that path to the app home in one temporary redirect', () => {
  assert.ok(appHomePath)
  assert.deepEqual(
    redirects.filter(([from]) => from === postLoginPath),
    [[postLoginPath, appHomePath, '302']],
  )
  assert.ok(!redirects.some(([from]) => from === appHomePath))
})
