import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, expect, test, vi} from 'vitest';
import {BrowserRouter, Route, Routes} from 'react-router';
import {routerTransitions} from '../App';
import {useViewTransitionNavigate} from './useViewTransition';

function Go() {
  const navigate = useViewTransitionNavigate();
  return (
    <button type="button" onClick={() => navigate('/posts/next')}>
      go
    </button>
  );
}

afterEach(() => {
  delete (document as Partial<Document>).startViewTransition;
  window.history.replaceState(null, '', '/');
});

test('the new route is in the DOM when the view transition snapshots it', async () => {
  let snapshot: string | null = null;
  Object.assign(document, {
    startViewTransition: vi.fn((update: () => void) => {
      update();
      snapshot = document.body.textContent;
      return {ready: Promise.resolve(), finished: Promise.resolve()};
    }),
  });

  render(
    <BrowserRouter useTransitions={routerTransitions}>
      <Routes>
        <Route path="/" element={<Go />} />
        <Route path="/posts/next" element={<p>next page</p>} />
      </Routes>
    </BrowserRouter>,
  );
  await userEvent.click(screen.getByRole('button', {name: 'go'}));

  expect(document.startViewTransition).toHaveBeenCalledOnce();
  expect(snapshot).toContain('next page');
});
