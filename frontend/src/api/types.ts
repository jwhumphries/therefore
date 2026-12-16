// Mirrors the JSON of the Go API in internal/handlers.

export interface Author {
  name: string;
  avatar?: string;
  bio?: string;
}

export interface PostListItem {
  slug: string;
  title: string;
  summary?: string;
  publishDate: string;
  tags?: string[];
  series?: string;
  readingTime: number;
  searchContent?: string;
}

export interface PostDetail extends PostListItem {
  htmlContent: string;
  author?: Author;
}

export interface PostsResponse {
  posts: PostListItem[];
  total: number;
}

export interface TagResponse {
  tag: string;
  count: number;
}

export interface SeriesResponse {
  series: string;
  count: number;
  topTags?: string[];
  hasRecentPosts: boolean;
}

export interface PostsQueryOptions {
  tag?: string;
  limit?: number;
  offset?: number;
  sortBy?: 'date' | 'title' | 'readingTime';
  sortOrder?: 'asc' | 'desc';
}
