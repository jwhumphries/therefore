import {QueryClientProvider} from '@tanstack/react-query';
import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MotionGlobalConfig} from 'motion/react';
import {MemoryRouter} from 'react-router';
import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from 'vitest';
import {postKeys} from '../api/posts';
import {createQueryClient} from '../api/queryClient';
import type {SeriesResponse} from '../api/types';
import {jsonResponse} from '../test/utils';
import {SeriesPage} from './SeriesPage';

const series: SeriesResponse[] = Array.from({length: 20}, (_, i) => ({
  series: `Series ${i + 1}`,
  count: 1,
  hasRecentPosts: false,
}));

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});
afterAll(() => {
  MotionGlobalConfig.skipAnimations = false;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const currentPage = () =>
  screen
    .getAllByRole('button', {name: /^Page \d+$/})
    .find(b => b.getAttribute('aria-current') === 'page')?.textContent;

describe('SeriesPage', () => {
  it('opens the series from navigation state, then lets the reader page away', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({posts: [], total: 0}))),
    );
    const client = createQueryClient();
    client.setQueryData(postKeys.seriesList, series);
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={[
            {pathname: '/series', state: {openSeries: 'Series 18'}},
          ]}
        >
          <SeriesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(currentPage()).toBe('2');
    });
    expect(screen.getByText('Series 18')).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Page 1'}));
    await waitFor(() => {
      expect(screen.getByText('Series 1')).toBeInTheDocument();
    });
    await new Promise(resolve => setTimeout(resolve, 700));

    expect(currentPage()).toBe('1');
    expect(screen.queryByText('Series 18')).not.toBeInTheDocument();
  });
});
