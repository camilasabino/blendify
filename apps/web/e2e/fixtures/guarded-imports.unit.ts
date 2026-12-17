const browserSuites = import.meta.glob<string>(['../**/*.spec.ts', '../**/*.visual.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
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
