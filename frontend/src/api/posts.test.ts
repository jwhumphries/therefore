import {describe, expect, it} from 'vitest';
import {postsPath} from './posts';

describe('postsPath', () => {
  it('has no query string without options', () => {
    expect(postsPath()).toBe('/api/posts');
  });

  it('sets only the options given, leaving a zero offset out', () => {
    expect(
      postsPath({tag: 'ethics', limit: 6, offset: 0, sortBy: 'title'}),
    ).toBe('/api/posts?tag=ethics&limit=6&sortBy=title');
  });
});
