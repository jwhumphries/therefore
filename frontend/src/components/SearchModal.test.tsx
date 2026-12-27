import {QueryClientProvider} from '@tanstack/react-query';
import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {MemoryRouter, useLocation} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {postKeys} from '../api/posts';
import {createQueryClient} from '../api/queryClient';
import {SearchModal} from './SearchModal';

function Harness() {
  const [open, setOpen] = useState(true);
  const {pathname} = useLocation();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        reopen
      </button>
      <output data-testid="path">{pathname}</output>
      <SearchModal isOpen={open} onOpenChange={setOpen} />
    </>
  );
}

const POSTS = [
  {slug: 'virtue-one', title: 'Virtue One', series: 'Ethics'},
  {slug: 'virtue-two', title: 'Virtue Two', series: 'Ethics'},
  {slug: 'virtue-three', title: 'Virtue Three'},
].map(post => ({...post, publishDate: '2024-01-02', readingTime: 3}));

function renderSearch(posts: Array<(typeof POSTS)[number]>) {
  vi.stubGlobal('fetch', vi.fn());
  const client = createQueryClient();
  client.setQueryData(postKeys.all(), {posts, total: posts.length});
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Harness />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

function selected() {
  return screen.getAllByRole('option', {selected: true});
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SearchModal', () => {
  it('clears the query after a result is selected', async () => {
    const user = renderSearch(POSTS.slice(2));

    await user.type(screen.getByLabelText('Search posts'), 'virtue');
    await user.click(await screen.findByRole('option'));
    await waitFor(() => {
      expect(screen.queryByLabelText('Search posts')).not.toBeInTheDocument();
    });

    await new Promise(resolve => setTimeout(resolve, 250));
    await user.click(screen.getByRole('button', {name: 'reopen'}));

    expect(await screen.findByLabelText('Search posts')).toHaveValue('');
  });

  it('opens the first result on Enter', async () => {
    const user = renderSearch(POSTS.slice(2));

    await user.type(screen.getByLabelText('Search posts'), 'virtue{Enter}');

    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        '/posts/virtue-three',
      );
    });
  });

  it('moves the selection with the arrow keys, wrapping at both ends', async () => {
    const user = renderSearch(POSTS);
    const input = screen.getByLabelText('Search posts');
    await user.type(input, 'virtue');

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(4);
    expect(options[0]).toHaveTextContent('Series: Ethics');
    for (const [key, index] of [
      ['', 0],
      ['{ArrowDown}', 1],
      ['{ArrowUp}', 0],
      ['{ArrowUp}', 3],
      ['{ArrowDown}', 0],
    ] as const) {
      if (key) await user.keyboard(key);
      expect(selected()).toEqual([options[index]]);
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        options[index]?.id,
      );
    }
    expect(input).toHaveFocus();
  });

  it('opens a selected series, and starts over when the query changes', async () => {
    const user = renderSearch(POSTS);
    await user.type(
      screen.getByLabelText('Search posts'),
      'virtu{ArrowDown}{ArrowDown}e',
    );
    expect(selected()).toEqual([screen.getAllByRole('option')[0]]);

    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent('/series');
    });
  });

  it('ignores Enter when there is nothing to open', async () => {
    const user = renderSearch(POSTS);
    await user.type(screen.getByLabelText('Search posts'), 'zzzz{Enter}');

    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/);
    expect(screen.getByLabelText('Search posts')).toBeInTheDocument();
  });
});
