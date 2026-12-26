import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {MouseEvent} from 'react';
import {MemoryRouter, useLocation} from 'react-router';
import {describe, expect, it} from 'vitest';
import {TransitionLink} from './TransitionLink';

function Path() {
  return <output>{useLocation().pathname}</output>;
}

async function clickLink(onClick?: (e: MouseEvent) => void) {
  render(
    <MemoryRouter>
      <TransitionLink to="/tags/ethics" onClick={onClick}>
        ethics
      </TransitionLink>
      <Path />
    </MemoryRouter>,
  );
  await userEvent.click(screen.getByRole('link'));
  return screen.getByRole('status');
}

describe('TransitionLink', () => {
  it('navigates', async () => {
    expect(await clickLink()).toHaveTextContent('/tags/ethics');
  });

  it('navigates when its click handler only stops propagation', async () => {
    expect(await clickLink(e => e.stopPropagation())).toHaveTextContent(
      '/tags/ethics',
    );
  });

  it('stays when its click handler prevents the default', async () => {
    expect(await clickLink(e => e.preventDefault())).toHaveTextContent(/^\/$/);
  });
});
