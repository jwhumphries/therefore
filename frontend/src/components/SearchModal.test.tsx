import {QueryClientProvider} from '@tanstack/react-query';
import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {postKeys} from '../api/posts';
import {createQueryClient} from '../api/queryClient';
import {SearchModal} from './SearchModal';

function Harness() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        reopen
      </button>
      <SearchModal isOpen={open} onOpenChange={setOpen} />
    </>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SearchModal', () => {
  it('clears the query after a result is selected', async () => {
    vi.stubGlobal('fetch', vi.fn());
    const client = createQueryClient();
    client.setQueryData(postKeys.all(), {
      posts: [
        {
          slug: 'faith-and-reason',
          title: 'Faith and Reason',
          publishDate: '2024-01-02',
          readingTime: 3,
        },
      ],
      total: 1,
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Harness />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.type(screen.getByLabelText('Search posts'), 'faith');
    await user.click(await screen.findByRole('option'));
    await waitFor(() => {
      expect(screen.queryByLabelText('Search posts')).not.toBeInTheDocument();
    });

    await new Promise(resolve => setTimeout(resolve, 250));
    await user.click(screen.getByRole('button', {name: 'reopen'}));

    expect(await screen.findByLabelText('Search posts')).toHaveValue('');
  });
});
