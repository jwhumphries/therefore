import {useState, useCallback, useEffect, useRef} from 'react';
import {useLocation} from 'react-router';
import {useSeries} from '../api/posts';
import {Pagination} from '../components/Pagination';
import {SeriesAccordion} from '../components/SeriesAccordion';
import type {NavigationState} from '../hooks/useViewTransition';
import {usePageMeta} from '../hooks/usePageMeta';
import {useTimeouts} from '../hooks/useTimeouts';

const SERIES_PER_PAGE = 15;

// Animation durations in ms
const ANIMATION_TIMING = {
  pageExit: 250,
  pageEnter: 300,
};

type AnimationState = 'idle' | 'exiting' | 'entering';
type AnimationType = 'page-forward' | 'page-backward';

function getAnimationClass(state: AnimationState, type: AnimationType): string {
  if (state === 'exiting') {
    return type === 'page-forward' ? 'posts-exit-left' : 'posts-exit-right';
  }
  if (state === 'entering') {
    return type === 'page-forward' ? 'posts-enter-right' : 'posts-enter-left';
  }
  return '';
}

function SeriesSkeleton() {
  return (
    <div className="border-2 border-base-300 p-6 flex justify-between items-start">
      <div className="flex flex-col gap-2">
        <div className="skeleton h-7 w-48" />
        <div className="flex gap-2">
          <div className="skeleton h-5 w-16" />
          <div className="skeleton h-5 w-20" />
        </div>
      </div>
      <div className="skeleton h-5 w-16" />
    </div>
  );
}

export function SeriesPage() {
  usePageMeta({
    title: 'Series',
    description: 'Browse all series on Therefore.',
  });
  const location = useLocation();
  const navState = location.state as NavigationState | null;
  const {data, isLoading, error} = useSeries();
  const [currentPage, setCurrentPage] = useState(1);
  const [animationState, setAnimationState] = useState<AnimationState>('idle');
  const [animationType, setAnimationType] =
    useState<AnimationType>('page-forward');
  const [openSeries, setOpenSeries] = useState<string | null>(null);
  const later = useTimeouts();

  const totalPages = data ? Math.ceil(data.length / SERIES_PER_PAGE) : 0;

  // Open the series named in navigation state, once per navigation, so
  // paging away from it afterwards sticks.
  const handledNavKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const targetSeries = navState?.openSeries;
    if (!targetSeries || !data) return undefined;
    if (handledNavKeyRef.current === location.key) return undefined;
    const seriesIndex = data.findIndex(s => s.series === targetSeries);
    if (seriesIndex === -1) return undefined;
    const targetPage = Math.floor(seriesIndex / SERIES_PER_PAGE) + 1;
    // Deferred so the effect does not set state synchronously
    const timeout = setTimeout(() => {
      handledNavKeyRef.current = location.key;
      setCurrentPage(targetPage);
      setOpenSeries(targetSeries);
    }, 0);
    return () => clearTimeout(timeout);
  }, [navState?.openSeries, data, location.key]);

  // Get current page of series
  const startIndex = (currentPage - 1) * SERIES_PER_PAGE;
  const endIndex = startIndex + SERIES_PER_PAGE;
  const currentSeries = data?.slice(startIndex, endIndex) ?? [];

  // Generic animation sequence: exit -> state change -> enter -> idle
  const startTransition = useCallback(
    (type: AnimationType, onStateChange: () => void) => {
      setAnimationType(type);
      setAnimationState('exiting');

      // After exit animation, apply state change and start enter
      later(() => {
        onStateChange();
        setAnimationState('entering');

        // After enter animation, return to idle
        later(() => {
          setAnimationState('idle');
        }, ANIMATION_TIMING.pageEnter);
      }, ANIMATION_TIMING.pageExit);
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

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto">
        <h1 className="text-4xl font-display font-bold mb-8">Series</h1>
        <div className="space-y-6">
          <SeriesSkeleton />
          <SeriesSkeleton />
          <SeriesSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto text-center py-12">
        <p className="text-error">Failed to load series. Please try again.</p>
      </div>
    );
  }

  if (!data?.length) {
    return (
      <div className="max-w-3xl mx-auto">
        <h1 className="text-4xl font-display font-bold mb-8">Series</h1>
        <div className="p-12 border-2 border-dashed border-base-300 text-center text-muted">
          No series found yet.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-4xl font-display font-bold mb-2">Series</h1>
      <p className="mb-8">
        {data.length} {data.length === 1 ? 'series' : 'series'}
      </p>

      <div
        className={`series-container space-y-6 ${getAnimationClass(animationState, animationType)}`}
      >
        {currentSeries.map(s => (
          <SeriesAccordion
            key={s.series}
            series={s.series}
            count={s.count}
            topTags={s.topTags}
            hasRecentPosts={s.hasRecentPosts}
            defaultOpen={s.series === openSeries}
            onOpenChange={isOpen => {
              if (!isOpen && s.series === openSeries) {
                setOpenSeries(null);
              }
            }}
          />
        ))}
      </div>

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
