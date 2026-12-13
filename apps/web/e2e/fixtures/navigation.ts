import type { Page } from '@playwright/test'

export type Destination =
  | 'Create'
  | 'Library'
  | 'Mix'
  | 'Discover'
  | 'Create with AI'
  | 'Stats'

const SECTION_OF: Record<Destination, 'Create' | 'Library'> = {
  Create: 'Create',
  Library: 'Library',
  Mix: 'Create',
  Discover: 'Create',
  'Create with AI': 'Create',
  Stats: 'Library',
}

function primaryLink(page: Page, name: 'Create' | 'Library') {
  return page
    .getByRole('navigation', { name: 'Main menu' })
    .first()
    .getByRole('link', { name, exact: true })
}

export async function goTo(page: Page, destination: Destination): Promise<void> {
  if (destination === 'Create' || destination === 'Library') {
    await primaryLink(page, destination).click()
    return
  }

  const section = SECTION_OF[destination]
  const sectionNav = page.getByRole('navigation', { name: `${section} sections` })
  if (await sectionNav.isVisible()) {
    await sectionNav.getByRole('link', { name: destination, exact: true }).click()
    return
  }

  await primaryLink(page, section).click()
  if (section === 'Library') {
    await sectionNav.getByRole('link', { name: destination, exact: true }).click()
    return
  }

  await page
    .getByRole('list', { name: 'Ways to create' })
    .getByRole('link', { name: new RegExp(`^${destination}`) })
    .click()
}
