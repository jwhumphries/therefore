import {useState, useMemo, useCallback, useEffect, useId, useRef} from 'react';
import Fuse, {type IFuseOptions, type FuseResult} from 'fuse.js';
import {usePosts} from '../api/posts';
import type {PostListItem} from '../api/types';
import {useViewTransitionNavigate} from '../hooks/useViewTransition';

const FUSE_OPTIONS: IFuseOptions<PostListItem> = {
  keys: [
    {name: 'title', weight: 0.35},
    {name: 'summary', weight: 0.25},
    {name: 'searchContent', weight: 0.2},
    {name: 'tags', weight: 0.15},
    {name: 'series', weight: 0.05},
  ],
  threshold: 0.35,
  distance: 100,
  ignoreLocation: false,
  includeMatches: true,
  includeScore: true,
  minMatchCharLength: 2,
  shouldSort: true,
  findAllMatches: false,
};

interface SearchModalProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

interface SeriesGroup {
  series: string;
  count: number;
  posts: Array<FuseResult<PostListItem>>;
}

function SearchResultSkeleton() {
  return (
    <div className="p-3">
      <div className="skeleton h-5 w-3/4 mb-2" />
      <div className="skeleton h-4 w-1/2" />
    </div>
  );
}

function HighlightedText({
  text,
  indices,
}: {
  text: string;
  indices?: ReadonlyArray<[number, number]>;
}) {
  if (!indices || indices.length === 0) {
    return <>{text}</>;
  }

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  indices.forEach(([start, end]) => {
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    parts.push(
      <mark
        key={start}
        className="bg-primary/30 text-base-content rounded px-0.5"
      >
        {text.slice(start, end + 1)}
      </mark>,
    );
    lastIndex = end + 1;
  });

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return <>{parts}</>;
}

interface OptionProps {
  id: string;
  isActive: boolean;
  onActivate: () => void;
  onSelect: () => void;
}

// Focus stays in the input, which points at the active option by id
function Option({
  id,
  isActive,
  onActivate,
  onSelect,
  className = '',
  children,
}: OptionProps & {className?: string; children: React.ReactNode}) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (isActive) ref.current?.scrollIntoView({block: 'nearest'});
  }, [isActive]);

  return (
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events -- the input handles the keys
    <li
      ref={ref}
      id={id}
      role="option"
      aria-selected={isActive}
      onClick={onSelect}
      onMouseMove={onActivate}
      className={`p-3 cursor-pointer transition-colors ${className} ${isActive ? 'bg-base-hover' : ''}`}
    >
      {children}
    </li>
  );
}

function SeriesCard({
  series,
  count,
  ...option
}: OptionProps & {series: string; count: number}) {
  return (
    <Option {...option} className="border border-base-300">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
        <h3 className="font-display font-semibold text-base-content">
          Series: {series}
        </h3>
      </div>
      <p className="text-sm text-muted mt-1 ml-4">
        {count} matching {count === 1 ? 'post' : 'posts'} in this series
      </p>
    </Option>
  );
}

// How long DaisyUI's closing animation keeps the dialog visible
const CLOSE_DURATION_MS = 300;

export function SearchModal({isOpen, onOpenChange}: SearchModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The panel outlives isOpen by the closing animation. Unmounting it clears the query.
  const [mounted, setMounted] = useState(isOpen);
  if (isOpen && !mounted) setMounted(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      return undefined;
    }
    if (dialog.open) dialog.close();
    const timeout = setTimeout(() => setMounted(false), CLOSE_DURATION_MS);
    return () => clearTimeout(timeout);
  }, [isOpen]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  return (
    <dialog
      ref={dialogRef}
      className="modal items-start open:backdrop-blur-md"
      aria-label="Search"
      onClose={close}
    >
      {mounted && <SearchPanel onClose={close} />}
      <form method="dialog" className="modal-backdrop">
        <button type="submit" tabIndex={-1} aria-label="Close search" />
      </form>
    </dialog>
  );
}

function SearchPanel({onClose}: {onClose: () => void}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const {data, isLoading} = usePosts();
  const navigate = useViewTransitionNavigate();

  const posts = data?.posts;
  const fuse = useMemo(() => {
    if (!posts) return null;
    return new Fuse(posts, FUSE_OPTIONS);
  }, [posts]);

  const results = useMemo(() => {
    if (!fuse || query.length < 2) return [];
    return fuse.search(query, {limit: 12});
  }, [fuse, query]);

  // Group results by series and find the top series
  const {topSeries, showSeriesCard} = useMemo(() => {
    if (results.length <= 1) {
      return {topSeries: null, showSeriesCard: false};
    }

    // Group by series
    const seriesGroups = new Map<string, SeriesGroup>();
    for (const result of results) {
      const series = result.item.series;
      if (series) {
        const existing = seriesGroups.get(series);
        if (existing) {
          existing.count++;
          existing.posts.push(result);
        } else {
          seriesGroups.set(series, {series, count: 1, posts: [result]});
        }
      }
    }

    // Find series with most matches
    let top: SeriesGroup | null = null;
    for (const group of seriesGroups.values()) {
      if (!top || group.count > top.count) {
        top = group;
      }
    }

    // Only show series card if:
    // - There's a series with 2+ matches
    // - There's more than one unique series (or some posts without series)
    const uniqueSeriesCount = seriesGroups.size;
    const postsWithoutSeries = results.filter(r => !r.item.series).length;
    const hasVariety = uniqueSeriesCount > 1 || postsWithoutSeries > 0;

    const shouldShow = top !== null && top.count >= 2 && hasVariety;

    return {topSeries: top, showSeriesCard: shouldShow};
  }, [results]);

  const handleSelect = useCallback(
    (slug: string) => {
      onClose();
      navigate(`/posts/${slug}`);
    },
    [onClose, navigate],
  );

  const handleSeriesSelect = useCallback(
    (series: string) => {
      onClose();
      navigate('/series', {openSeries: series});
    },
    [onClose, navigate],
  );

  const seriesOption = showSeriesCard && topSeries ? topSeries.series : null;
  const firstPost = seriesOption ? 1 : 0;
  const optionCount = firstPost + results.length;
  const optionId = (index: number) => `${listId}-${index}`;
  const optionProps = (index: number) => ({
    id: optionId(index),
    isActive: index === activeIndex,
    onActivate: () => setActiveIndex(index),
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (optionCount === 0 || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((activeIndex + 1) % optionCount);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((activeIndex - 1 + optionCount) % optionCount);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const post = results[activeIndex - firstPost];
      if (post) handleSelect(post.item.slug);
      else if (seriesOption) handleSeriesSelect(seriesOption);
    }
  };

  return (
    <div className="modal-box bg-overlay mt-[10vh] sm:mt-[15vh] sm:max-w-2xl p-6 flex flex-col overflow-hidden">
      <input
        type="text"
        placeholder="Search posts..."
        value={query}
        onChange={e => {
          setQuery(e.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={optionCount > 0}
        aria-controls={optionCount > 0 ? listId : undefined}
        aria-activedescendant={
          optionCount > 0 ? optionId(activeIndex) : undefined
        }
        className="input w-full text-base focus:outline-none focus:border-base-content/40"
        aria-label="Search posts"
      />
      <div className="px-2 py-3 min-h-[200px] max-h-[60vh] overflow-y-auto">
        {isLoading ? (
          <div className="space-y-2">
            <SearchResultSkeleton />
            <SearchResultSkeleton />
            <SearchResultSkeleton />
          </div>
        ) : query.length < 2 ? (
          <p className="text-center text-muted py-8">
            Type at least 2 characters to search
          </p>
        ) : results.length === 0 ? (
          <p className="text-center text-muted py-8">
            No posts found for "{query}"
          </p>
        ) : (
          <ul
            id={listId}
            className="space-y-1"
            role="listbox"
            aria-label="Search results"
          >
            {/* Series card - shown at top if applicable */}
            {showSeriesCard && topSeries && (
              <SeriesCard
                {...optionProps(0)}
                series={topSeries.series}
                count={topSeries.count}
                onSelect={() => handleSeriesSelect(topSeries.series)}
              />
            )}

            {/* Individual post results */}
            {results.map(({item, matches}, i) => {
              const titleMatch = matches?.find(m => m.key === 'title');
              const summaryMatch = matches?.find(m => m.key === 'summary');
              const contentMatch = matches?.find(
                m => m.key === 'searchContent',
              );

              return (
                <Option
                  key={item.slug}
                  {...optionProps(firstPost + i)}
                  onSelect={() => handleSelect(item.slug)}
                >
                  <h3 className="font-display font-semibold text-base-content">
                    <HighlightedText
                      text={item.title}
                      indices={titleMatch?.indices}
                    />
                  </h3>
                  {item.summary && (
                    <p className="text-sm text-muted line-clamp-2 mt-1">
                      <HighlightedText
                        text={item.summary}
                        indices={summaryMatch?.indices}
                      />
                    </p>
                  )}
                  {/* Show content match snippet if no summary match */}
                  {!summaryMatch && contentMatch && item.searchContent && (
                    <p className="text-sm text-muted line-clamp-2 mt-1 italic">
                      ...
                      {getMatchSnippet(
                        item.searchContent,
                        contentMatch.indices,
                      )}
                      ...
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-2 text-xs text-muted">
                    <time dateTime={item.publishDate}>
                      {new Date(item.publishDate).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </time>
                    {item.series && (
                      <>
                        <span>&middot;</span>
                        <span className="text-primary">{item.series}</span>
                      </>
                    )}
                    {item.tags && item.tags.length > 0 && (
                      <>
                        <span>&middot;</span>
                        <span>{item.tags.slice(0, 2).join(', ')}</span>
                      </>
                    )}
                  </div>
                </Option>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex items-center gap-3 px-3 pt-4 text-xs text-muted">
        <span>
          <kbd className="kbd kbd-sm">↑↓</kbd> navigate
        </span>
        <span>
          <kbd className="kbd kbd-sm">↵</kbd> select
        </span>
        <span>
          <kbd className="kbd kbd-sm">esc</kbd> close
        </span>
      </div>
    </div>
  );
}

/**
 * Extract a snippet around the first match in the content
 */
function getMatchSnippet(
  text: string,
  indices: ReadonlyArray<[number, number]> | undefined,
  contextChars = 60,
): string {
  const first = indices?.[0];
  if (!first) {
    return text.slice(0, contextChars * 2);
  }

  const [start, end] = first;
  const snippetStart = Math.max(0, start - contextChars);
  const snippetEnd = Math.min(text.length, end + contextChars);

  return text.slice(snippetStart, snippetEnd);
}
