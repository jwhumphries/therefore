import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {api} from './client';
import type {ApiError} from './client';
import type {
  PostDetail,
  PostsQueryOptions,
  PostsResponse,
  SeriesResponse,
  TagResponse,
} from './types';

export const postKeys = {
  all: (tag?: string) => ['posts', tag ?? 'all'] as const,
  paginated: ({tag, limit, offset, sortBy, sortOrder}: PostsQueryOptions) =>
    [
      'posts',
      'paginated',
      tag ?? 'all',
      limit,
      offset,
      sortBy,
      sortOrder,
    ] as const,
  series: (series: string) => ['posts', 'series', series] as const,
  detail: (slug: string) => ['post', slug] as const,
  tags: ['tags'] as const,
  seriesList: ['series'] as const,
};

export const HOME_POSTS_LIMIT = 10;
export const TAG_POSTS_LIMIT = 6;

/** The first page of the posts list, as HomePage queries it. */
export function homePostsOptions(): PostsQueryOptions {
  return {limit: HOME_POSTS_LIMIT, offset: 0};
}

/** A page of a tag's posts, as TagPage queries it; defaults to newest first. */
export function tagPostsOptions(
  tag: string | undefined,
  page = 1,
  sortBy: PostsQueryOptions['sortBy'] = 'date',
  sortOrder: PostsQueryOptions['sortOrder'] = 'desc',
): PostsQueryOptions {
  return {
    tag,
    limit: TAG_POSTS_LIMIT,
    offset: (page - 1) * TAG_POSTS_LIMIT,
    sortBy,
    sortOrder,
  };
}

function withPageDefaults(options: PostsQueryOptions): PostsQueryOptions {
  const {tag, limit = 10, offset = 0, sortBy, sortOrder} = options;
  return {tag, limit, offset, sortBy, sortOrder};
}

/** Query key usePaginatedPosts uses for the given options. */
export function paginatedPostsKey(options: PostsQueryOptions = {}) {
  return postKeys.paginated(withPageDefaults(options));
}

export function postsPath(options: PostsQueryOptions = {}): string {
  const params = new URLSearchParams();
  if (options.tag) params.set('tag', options.tag);
  if (options.limit) params.set('limit', options.limit.toString());
  if (options.offset) params.set('offset', options.offset.toString());
  if (options.sortBy) params.set('sortBy', options.sortBy);
  if (options.sortOrder) params.set('sortOrder', options.sortOrder);
  const query = params.toString();
  return query ? `/api/posts?${query}` : '/api/posts';
}

export function usePosts(tag?: string, {enabled = true} = {}) {
  return useQuery<PostsResponse, ApiError>({
    queryKey: postKeys.all(tag),
    queryFn: () => api.get<PostsResponse>(postsPath({tag})),
    enabled,
  });
}

export function usePaginatedPosts(options: PostsQueryOptions = {}) {
  const resolved = withPageDefaults(options);
  return useQuery<PostsResponse, ApiError>({
    queryKey: postKeys.paginated(resolved),
    queryFn: () => api.get<PostsResponse>(postsPath(resolved)),
    placeholderData: keepPreviousData,
  });
}

export function usePost(slug: string) {
  return useQuery<PostDetail, ApiError>({
    queryKey: postKeys.detail(slug),
    queryFn: () =>
      api.get<PostDetail>(`/api/posts/${encodeURIComponent(slug)}`),
    enabled: slug !== '',
  });
}

export function useTags() {
  return useQuery<TagResponse[], ApiError>({
    queryKey: postKeys.tags,
    queryFn: () => api.get<TagResponse[]>('/api/tags'),
  });
}

export function useSeries() {
  return useQuery<SeriesResponse[], ApiError>({
    queryKey: postKeys.seriesList,
    queryFn: () => api.get<SeriesResponse[]>('/api/series'),
  });
}

export function useSeriesPosts(series: string) {
  return useQuery<PostsResponse, ApiError>({
    queryKey: postKeys.series(series),
    queryFn: () =>
      api.get<PostsResponse>(`/api/posts?series=${encodeURIComponent(series)}`),
    enabled: series !== '',
  });
}
