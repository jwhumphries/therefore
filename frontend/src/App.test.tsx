import {screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {App} from './App';
import {jsonResponse, renderWithProviders} from './test/utils';

describe('App routes', () => {
  it('renders the not-found page inside the layout for an unknown path', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({posts: [], total: 0}))),
    );
    renderWithProviders(<App />, {route: '/no/such/page'});

    expect(
      screen.getByRole('heading', {name: 'Page Not Found'}),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Therefore'})).toBeInTheDocument();
  });

  it('shows the post not-found message when the API answers 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(jsonResponse({message: 'post not found'}, 404)),
      ),
    );
    renderWithProviders(<App />, {route: '/posts/missing'});

    expect(
      await screen.findByRole('heading', {name: 'Post Not Found'}),
    ).toBeInTheDocument();
  });
});
