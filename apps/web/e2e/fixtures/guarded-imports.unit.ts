const browserSuites = import.meta.glob<string>(['../**/*.spec.ts', '../**/*.visual.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

const browserHelpers = import.meta.glob<string>(['./*.ts', '!./*.unit.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

const GUARD_BYPASSES = {
  'an unguarded browser context': /\bnewContext\s*\(|\bbrowser\s*\.\s*newPage\s*\(/,
  'an API request context': /\b(?:page|context)\s*\.\s*request\b|async\s*\(\s*\{[^}]*\brequest\b[^}]*\}/,
  'a passthrough to the real network': /\broute\s*\.\s*(?:continue|fetch)\s*\(/,
}

// Each entry only lets app-origin modules through.
const ALLOWED_BYPASSES: Record<string, string[]> = {
  '../runtime-recovery.spec.ts': ['a passthrough to the real network'],
}

function guardBypasses(source: string): string[] {
  return Object.entries(GUARD_BYPASSES)
    .filter(([, pattern]) => pattern.test(source))
    .map(([bypass]) => bypass)
}

describe('network guard bypasses', () => {
  it.each([
    'await browser.newContext()',
    'await browser.newPage()',
    'await page.request.get(url)',
    "test('x', async ({ page, request }) => {})",
    'return route.continue()',
    'const response = await route.fetch()',
  ])('are recognised in %s', (source) => {
    expect(guardBypasses(source)).toHaveLength(1)
  })

  it.each(Object.entries({ ...browserSuites, ...browserHelpers }))(
    '%s does not go around the network guard',
    (path, source) => {
      const allowed = ALLOWED_BYPASSES[path] ?? []

      expect(guardBypasses(source).filter((bypass) => !allowed.includes(bypass))).toEqual([])
    },
  )
})

describe('Playwright suites', () => {
  it('are discovered', () => {
    expect(Object.keys(browserSuites).length).toBeGreaterThan(0)
  })

  it.each(Object.entries(browserSuites))('%s gets test from the guarded fixture', (_, source) => {
    const valueImportsFromPlaywright = source.match(
      /import\s+(?!type\b)[^;]*?from\s+['"]@playwright\/test['"]/g,
    )

    expect(valueImportsFromPlaywright).toBeNull()
    expect(source).toMatch(/import \{[^}]*\btest\b[^}]*\} from ['"]\.\/fixtures\/test['"]/)
  })
})
