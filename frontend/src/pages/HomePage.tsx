import {useRef, useEffect, useState} from 'react';
import {homePostsOptions, usePaginatedPosts} from '../api/posts';
import {TagLink} from '../components/TagLink';
import {useViewTransitionNavigate} from '../hooks/useViewTransition';
import {ReadingRail, ReadingRailMobile} from '../components/ReadingRail';
import {usePageMeta} from '../hooks/usePageMeta';

function isNewPost(publishDate: string): boolean {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return new Date(publishDate).getTime() > sevenDaysAgo;
}

function PostCardSkeleton() {
  return (
    <div className="card bg-base-200 p-6">
      <div className="skeleton h-7 w-3/4 mb-3" />
      <div className="flex items-center gap-3 mb-3">
        <div className="skeleton h-4 w-28" />
        <div className="skeleton h-4 w-20" />
      </div>
      <div className="skeleton h-4 w-full mb-2" />
      <div className="skeleton h-4 w-5/6 mb-4" />
      <div className="flex gap-2">
        <div className="skeleton h-6 w-16 rounded-full" />
        <div className="skeleton h-6 w-20 rounded-full" />
      </div>
    </div>
  );
}

export function HomePage() {
  usePageMeta({
    title: 'Latest Posts',
    description: 'Browse the latest posts on Therefore.',
  });
  const {data, isLoading, error} = usePaginatedPosts(homePostsOptions());
  const navigate = useViewTransitionNavigate();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [railMaxHeight, setRailMaxHeight] = useState<string | undefined>();

  // Measure the scroll container height to limit the rail
  useEffect(() => {
    const updateRailHeight = () => {
      if (scrollContainerRef.current) {
        const height = scrollContainerRef.current.offsetHeight;
        setRailMaxHeight(`${height}px`);
      }
    };

    updateRailHeight();
    window.addEventListener('resize', updateRailHeight);
    return () => window.removeEventListener('resize', updateRailHeight);
  }, [data]);

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto">
        <h1 className="text-4xl font-display font-bold mb-8">Latest Posts</h1>
        <div className="space-y-6">
          <PostCardSkeleton />
          <PostCardSkeleton />
          <PostCardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-error">Failed to load posts. Please try again.</p>
      </div>
    );
  }

  if (!data?.posts.length) {
    return (
      <div className="text-center py-12">
        <p className="text-muted">No posts yet. Check back soon!</p>
      </div>
    );
  }

  return (
    <div className="max-w-[90rem] mx-auto xl:grid xl:grid-cols-[1fr_minmax(0,48rem)_1fr] xl:gap-8">
      {/* Left spacer - empty on desktop, collapses on mobile */}
      <div className="hidden xl:block" />

      {/* Main content - centered column */}
      <div className="max-w-3xl mx-auto xl:mx-0">
        <h1 className="text-4xl font-display font-bold mb-8">Latest Posts</h1>
        <div
          ref={scrollContainerRef}
          className="scroll-fade max-h-[calc(100vh-16rem)]"
        >
          <div className="space-y-6 pr-2">
            {data.posts.map(post => (
              <div
                key={post.slug}
                onClick={() => navigate(`/posts/${post.slug}`)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/posts/${post.slug}`);
                  }
                }}
                tabIndex={0}
                role="link"
                className="cursor-pointer"
              >
                <div className="card bg-base-200 p-6 gap-3 shadow-xs hover:bg-base-hover transition-colors">
                  <div className="pb-2 flex items-start justify-between gap-3">
                    <h3 className="text-2xl font-display font-semibold min-w-0">
                      {post.title}
                    </h3>
                    {isNewPost(post.publishDate) && (
                      <span className="badge badge-neutral badge-sm font-medium text-primary flex-shrink-0">
                        New
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-3 text-sm text-muted mb-3">
                      <time dateTime={post.publishDate}>
                        {new Date(post.publishDate).toLocaleDateString(
                          'en-US',
                          {
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          },
                        )}
                      </time>
                      <span>&middot;</span>
                      <span>{post.readingTime} min read</span>
                    </div>
                    {post.summary && (
                      <p className="text-base-content/80 leading-relaxed">
                        {post.summary}
                      </p>
                    )}
                  </div>
                  {post.tags && post.tags.length > 0 && (
                    <div className="pt-3 flex items-center flex-wrap gap-3">
                      {post.tags.map(tag => (
                        <TagLink
                          key={tag}
                          tag={tag}
                          className="text-sm"
                          onClick={e => e.stopPropagation()}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Mobile: Show active series at bottom */}
        <ReadingRailMobile className="mt-10 xl:hidden" />
      </div>

      {/* Desktop: Reading Rail in right margin */}
      <aside className="hidden xl:block">
        <div
          className="sticky top-[calc(var(--header-height,4rem)+1rem)] overflow-y-auto"
          style={railMaxHeight ? {maxHeight: railMaxHeight} : undefined}
        >
          <ReadingRail />
        </div>
      </aside>
    </div>
  );
}
