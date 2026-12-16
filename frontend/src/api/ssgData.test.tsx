import {QueryClientProvider} from '@tanstack/react-query';
import {render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {App} from '../App';
import {jsonResponse} from '../test/utils';
import {createQueryClient} from './queryClient';
import {SSG_DATA_ID, seedQueryCache, takeSSGData} from './ssgData';
import type {SSGData} from './ssgData';
import type {PostDetail, PostListItem} from './types';

const item: PostListItem = {
  slug: 'faith-and-reason',
  title: 'Faith and Reason',
  summary: 'Must we choose?',
  publishDate: '2024-01-02',
  tags: ['ethics'],
  series: 'Basics',
  readingTime: 4,
};

const detail: PostDetail = {
  ...item,
  htmlContent: '<article><h1>Faith and Reason</h1><p>Body text</p></article>',
};

function renderSeeded(route: string, data: SSGData | null) {
  const client = createQueryClient();
  if (data) seedQueryCache(client, data);
  const fetch = vi.fn(() =>
    Promise.resolve(jsonResponse({posts: [], total: 0})),
  );
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('seedQueryCache', () => {
  it.each<[string, SSGData, string]>([
    [
      '/posts',
      {
        posts: {posts: [item], total: 1},
        series: [{series: 'Basics', count: 1, hasRecentPosts: false}],
      },
      'Faith and Reason',
    ],
    [
      '/tags/ethics',
      {posts: {posts: [item], total: 1}, tag: 'ethics'},
      'Faith and Reason',
    ],
    ['/posts/faith-and-reason', {post: detail}, 'Body text'],
    ['/tags', {tags: [{tag: 'ethics', count: 1}]}, 'ethics'],
    [
      '/series',
      {series: [{series: 'Basics', count: 1, hasRecentPosts: false}]},
      'Basics',
    ],
  ])('renders %s from the seed without fetching', (route, data, text) => {
    const fetch = renderSeeded(route, data);

    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fetches a tag page with the sort the page queries when not seeded', () => {
    const fetch = renderSeeded('/tags/ethics', null);

    expect(fetch).toHaveBeenCalledWith(
      '/api/posts?tag=ethics&limit=6&sortBy=date&sortOrder=desc',
      expect.anything(),
    );
  });
});

describe('takeSSGData', () => {
  it('parses the data script and removes it', () => {
    document.body.innerHTML = `<script id="${SSG_DATA_ID}" type="application/json">{"tag":"a\\u003c/script\\u003e"}</script>`;

    expect(takeSSGData()).toEqual({tag: 'a</script>'});
    expect(document.getElementById(SSG_DATA_ID)).toBeNull();
  });

  it('returns null when there is no data or it is not JSON', () => {
    document.body.innerHTML = '';
    expect(takeSSGData()).toBeNull();

    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    document.body.innerHTML = `<script id="${SSG_DATA_ID}" type="application/json">@templ.Raw(x)</script>`;
    expect(takeSSGData()).toBeNull();
  });
});
