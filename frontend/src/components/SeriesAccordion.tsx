import {useState, useEffect, useRef} from 'react';
import {motion, AnimatePresence} from 'motion/react';
import {SeriesTimeline} from './SeriesTimeline';
import {TagLink} from './TagLink';

interface SeriesAccordionProps {
  series: string;
  count: number;
  topTags?: string[];
  hasRecentPosts?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
}

export function SeriesAccordion({
  series,
  count,
  topTags,
  hasRecentPosts,
  defaultOpen = false,
  onOpenChange,
}: SeriesAccordionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const accordionRef = useRef<HTMLDivElement>(null);
  const hasScrolledRef = useRef(false);

  // Sync isOpen when defaultOpen changes (e.g., from navigation state)
  useEffect(() => {
    if (defaultOpen && !isOpen) {
      // Delay opening to let the page transition settle
      const timeout = setTimeout(() => setIsOpen(true), 400);
      return () => clearTimeout(timeout);
    }
    return undefined;
  }, [defaultOpen, isOpen]);

  // Scroll into view when opened via defaultOpen (from navigation)
  useEffect(() => {
    if (defaultOpen && !hasScrolledRef.current && accordionRef.current) {
      // Delay scroll to sync with accordion opening, then animate smoothly
      const timeout = setTimeout(() => {
        hasScrolledRef.current = true;
        if (accordionRef.current) {
          // Calculate target position with offset for header
          const headerOffset = 80;
          const elementPosition =
            accordionRef.current.getBoundingClientRect().top;
          const offsetPosition =
            elementPosition + window.scrollY - headerOffset;

          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth',
          });
        }
      }, 350);
      return () => clearTimeout(timeout);
    }
    return undefined;
  }, [defaultOpen]);

  const handleToggle = () => {
    const newState = !isOpen;
    setIsOpen(newState);
    onOpenChange?.(newState);
  };

  return (
    <div ref={accordionRef} className="border-2 border-base-300">
      <div
        role="button"
        tabIndex={0}
        onClick={handleToggle}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggle();
          }
        }}
        className={`w-full text-left p-6 flex items-start justify-between gap-4 transition-colors cursor-pointer ${
          isOpen ? 'bg-base-200' : 'bg-base-100 hover:bg-base-200/50'
        }`}
        aria-expanded={isOpen}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3">
            <span className="text-2xl font-display font-semibold">
              {series}
            </span>
            {hasRecentPosts && (
              <span className="badge badge-neutral badge-sm font-medium text-primary">
                Recently Updated
              </span>
            )}
          </div>
          {topTags && topTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-1">
              {topTags.map(tag => (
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
        <span className="shrink-0 text-sm text-muted">
          {count} part{count !== 1 ? 's' : ''}
        </span>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{height: 0, opacity: 0}}
            animate={{height: 'auto', opacity: 1}}
            exit={{height: 0, opacity: 0}}
            transition={{duration: 0.4, ease: [0.4, 0, 0.2, 1]}}
            className="overflow-hidden bg-base-200/30"
          >
            <SeriesTimeline series={series} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
