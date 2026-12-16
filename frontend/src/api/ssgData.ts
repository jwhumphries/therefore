import type {QueryClient} from '@tanstack/react-query';
import {
  homePostsOptions,
  paginatedPostsKey,
  postKeys,
  tagPostsOptions,
} from './posts';
import type {
  PostDetail,
  PostsResponse,
  SeriesResponse,
  TagResponse,
} from './types';

/** API responses the Go SSG generator writes into each page (internal/ssg). */
export interface SSGData {
  posts?: PostsResponse;
  tag?: string;
  post?: PostDetail;
  tags?: TagResponse[];
  series?: SeriesResponse[];
}

export const SSG_DATA_ID = '__SSG_DATA__';

/** Reads and removes the page's SSG data script, if it has one. */
export function takeSSGData(doc: Document = document): SSGData | null {
  const el = doc.getElementById(SSG_DATA_ID);
  if (!el) return null;
  el.remove();
  try {
    return JSON.parse(el.textContent) as SSGData;
  } catch (e) {
    console.warn('Failed to parse SSG data:', e);
    return null;
  }
}

/** Seeds the query cache under the keys the pages query on first render. */
export function seedQueryCache(client: QueryClient, data: SSGData) {
  if (data.post) {
    client.setQueryData(postKeys.detail(data.post.slug), data.post);
  }
  if (data.posts) {
    const options = data.tag ? tagPostsOptions(data.tag) : homePostsOptions();
    client.setQueryData(paginatedPostsKey(options), data.posts);
  }
  if (data.tags) {
    client.setQueryData(postKeys.tags, data.tags);
  }
  if (data.series) {
    client.setQueryData(postKeys.seriesList, data.series);
  }
}
