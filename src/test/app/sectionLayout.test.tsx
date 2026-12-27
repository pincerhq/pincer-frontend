/** The submenu column of the three-column pages: one look, and no way to collapse it. */
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppFrame } from '@/components/layout/AppShell';
import { SectionLayout } from '@/components/layout/SectionLayout';
import type { SectionKey } from '@/components/layout/navModel';
import { useSession } from '@/stores/session';
import { testIdentity } from '@/test/identity';

beforeEach(() => useSession.setState({ locale: 'en', identity: testIdentity() }));

function renderSection(section: SectionKey, path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppFrame>
        <SectionLayout section={section}>
          <p>page</p>
        </SectionLayout>
      </AppFrame>
    </MemoryRouter>,
  );
}

describe('submenu column', () => {
  it.each([
    ['telephony', '/telephony/planned', 'Telephony', 'Planned', 9],
    ['company', '/company-brain', 'Company', 'Search', 4],
  ] as const)('%s lists its entries as links, marks the open one, and has no buttons', (section, path, name, current, count) => {
    renderSection(section, path);
    const column = screen.getByRole('complementary', { name });
    const links = within(column).getAllByRole('link');
    expect(links).toHaveLength(count);
    expect(links.filter((l) => l.getAttribute('aria-current') === 'page').map((l) => l.textContent)).toEqual([current]);
    expect(within(column).queryAllByRole('button')).toEqual([]);
  });
});
