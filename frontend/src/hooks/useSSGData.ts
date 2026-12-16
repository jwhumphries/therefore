import {useQueryClient} from '@tanstack/react-query';
import {useEffect, useRef} from 'react';
import {postKeys} from '../api/posts';
import type {PostDetail, PostListItem} from '../api/types';

// Written into the page by the Go SSG generator.
interface SSGData {
  posts?: PostListItem[];
  total?: number;
  tag?: string;
  post?: PostDetail;
}

const SSG_DATA_ID = '__SSG_DATA__';

// Home lists 10 posts per page, tag pages 6; SSG renders the first page.
const homePageSize = 10;
const tagPageSize = 6;

/** Seeds the query cache from the SSG data script so hydration does not refetch. */
export function useSSGData() {
  const queryClient = useQueryClient();
  const hasProcessedRef = useRef(false);

  useEffect(() => {
    if (hasProcessedRef.current) return;
    hasProcessedRef.current = true;

    const dataEl = document.getElementById(SSG_DATA_ID);
    if (!dataEl) return;

    try {
      const text = dataEl.textContent;
      const data = JSON.parse(text === '' ? '{}' : text) as SSGData;

      if (data.post) {
        queryClient.setQueryData(postKeys.detail(data.post.slug), data.post);
      }

      if (data.posts && data.total !== undefined) {
        const limit = data.tag ? tagPageSize : homePageSize;
        queryClient.setQueryData(
          postKeys.paginated({tag: data.tag, limit, offset: 0}),
          {posts: data.posts, total: data.total},
        );
      }

      dataEl.remove();
    } catch (e) {
      console.warn('Failed to parse SSG data:', e);
    }
  }, [queryClient]);
}
