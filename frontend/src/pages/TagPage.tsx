import {useState, useCallback} from 'react';
import {useParams} from 'react-router';
import {
  TAG_POSTS_LIMIT,
  tagPostsOptions,
  usePaginatedPosts,
} from '../api/posts';
import {TransitionLink} from '../components/TransitionLink';
import {Pagination} from '../components/Pagination';
import {TagLink} from '../components/TagLink';
import {useViewTransitionNavigate} from '../hooks/useViewTransition';
import {usePageMeta} from '../hooks/usePageMeta';
import {useTimeouts} from '../hooks/useTimeouts';

// Animation durations in ms
const ANIMATION_TIMING = {
  pageExit: 250,
  pageEnter: 300,
  sortExit: 200,
  sortEnter: 250,
};

type SortOption = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc';
type AnimationState = 'idle' | 'exiting' | 'entering';
type AnimationType = 'page-forward' | 'page-backward' | 'sort';

const SORT_OPTIONS: Array<{value: SortOption; label: string}> = [
  {value: 'date-desc', label: 'Newest first'},
  {value: 'date-asc', label: 'Oldest first'},
  {value: 'title-asc', label: 'Title A-Z'},
  {value: 'title-desc', label: 'Title Z-A'},
];

function parseSortOption(option: SortOption): {
  sortBy: 'date' | 'title';
  sortOrder: 'asc' | 'desc';
} {
  const [sortBy, sortOrder] = option.split('-') as [
    'date' | 'title',
    'asc' | 'desc',
  ];
  return {sortBy, sortOrder};
}

function isNewPost(publishDate: string): boolean {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return new Date(publishDate).getTime() > sevenDaysAgo;
}

function getAnimationClass(state: AnimationState, type: AnimationType): string {
  if (state === 'exiting') {
    switch (type) {
      case 'page-forward':
        return 'posts-exit-left';
      case 'page-backward':
        return 'posts-exit-right';
      case 'sort':
        return 'posts-exit-down';
    }
  }
  if (state === 'entering') {
    switch (type) {
      case 'page-forward':
        return 'posts-enter-right';
      case 'page-backward':
        return 'posts-enter-left';
      case 'sort':
        return 'posts-enter-up';
    }
  }
  return '';
}

function getAnimationDurations(type: AnimationType): {
  exit: number;
  enter: number;
} {
  if (type === 'sort') {
    return {exit: ANIMATION_TIMING.sortExit, enter: ANIMATION_TIMING.sortEnter};
  }
  return {exit: ANIMATION_TIMING.pageExit, enter: ANIMATION_TIMING.pageEnter};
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
    </div>
  );
}

export function TagPage() {
  const {tag} = useParams<{tag: string}>();
  usePageMeta(
    tag
      ? {
          title: `Posts tagged "${tag}"`,
          description: `All posts tagged "${tag}" on Therefore.`,
        }
      : {},
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [sortOption, setSortOption] = useState<SortOption>('date-desc');
  const [animationState, setAnimationState] = useState<AnimationState>('idle');
  const [animationType, setAnimationType] =
    useState<AnimationType>('page-forward');

  const {sortBy, sortOrder} = parseSortOption(sortOption);

  const {data, isLoading, error} = usePaginatedPosts(
    tagPostsOptions(tag, currentPage, sortBy, sortOrder),
  );
  const navigate = useViewTransitionNavigate();
  const later = useTimeouts();

  const totalPages = data ? Math.ceil(data.total / TAG_POSTS_LIMIT) : 0;

  // Generic animation sequence: exit -> state change -> enter -> idle
  const startTransition = useCallback(
    (type: AnimationType, onStateChange: () => void) => {
      const {exit, enter} = getAnimationDurations(type);
      setAnimationType(type);
      setAnimationState('exiting');

      // After exit animation, apply state change and start enter
      later(() => {
        onStateChange();
        setAnimationState('entering');

        // After enter animation, return to idle
        later(() => {
          setAnimationState('idle');
        }, enter);
      }, exit);
    },
    [later],
  );

  const handlePageChange = useCallback(
    (page: number, direction: 'next' | 'prev' | 'jump') => {
      if (page === currentPage || animationState !== 'idle') return;

      // Determine animation type based on page navigation
      const goingForward =
        direction === 'next' || (direction === 'jump' && page > currentPage);
      const type: AnimationType = goingForward
        ? 'page-forward'
        : 'page-backward';

      startTransition(type, () => setCurrentPage(page));

      // Scroll to top smoothly
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [currentPage, animationState, startTransition],
  );

  const handleSortChange = useCallback(
    (newSort: SortOption) => {
      if (newSort === sortOption || animationState !== 'idle') return;

      // Animate with sort shuffle effect, optionally reset to page 1
      startTransition('sort', () => {
        setSortOption(newSort);
        if (currentPage !== 1) {
          setCurrentPage(1);
        }
      });
    },
    [sortOption, currentPage, animationState, startTransition],
  );

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto">
        <nav className="mb-8">
          <TransitionLink
            to="/tags"
            className="hover:text-primary transition-colors"
          >
            &larr; All Tags
          </TransitionLink>
        </nav>
        <div className="skeleton h-10 w-64 mb-2" />
        <div className="skeleton h-6 w-24 mb-8" />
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

  return (
    <div className="max-w-3xl mx-auto">
      <nav className="mb-8">
        <TransitionLink
          to="/tags"
          className="hover:text-primary transition-colors"
        >
          &larr; All Tags
        </TransitionLink>
      </nav>
      <h1 className="text-4xl font-display font-bold mb-2">
        Posts tagged &ldquo;{tag}&rdquo;
      </h1>
      <div className="flex items-center justify-between mb-8">
        <p>
          {data?.total ?? 0} {data?.total === 1 ? 'post' : 'posts'}
        </p>

        <select
          className="select w-44"
          value={sortOption}
          onChange={e => handleSortChange(e.target.value as SortOption)}
          aria-label="Sort posts"
        >
          {SORT_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {!data?.posts.length ? (
        <p>No posts found with this tag.</p>
      ) : (
        <>
          {/* Posts container with page transition animations */}
          <div
            className={`posts-container space-y-6 ${getAnimationClass(animationState, animationType)}`}
          >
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
                      {post.tags.map(t => (
                        <TagLink
                          key={t}
                          tag={t}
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

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  );
}
