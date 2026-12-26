import {useParams} from 'react-router';
import {useEffect, useRef} from 'react';
import {usePost} from '../api/posts';
import {hydrateComponents, cleanupComponents} from '../components/hydration';
import {initTagLinks} from '../components/hydration/taglink';
import {TransitionLink} from '../components/TransitionLink';
import {useViewTransitionNavigate} from '../hooks/useViewTransition';
import {TableOfContents} from '../components/TableOfContents';
import {usePageMeta} from '../hooks/usePageMeta';
import {useJsonLd} from '../hooks/useJsonLd';
// import { ScrollProgressBars } from "../components/ScrollProgressBars";

export function PostPage() {
  const {slug} = useParams<{slug: string}>();
  const {data: post, isLoading, error} = usePost(slug ?? '');
  usePageMeta(
    post
      ? {
          title: post.title,
          description: post.summary,
          type: 'article',
          publishedTime: post.publishDate,
          author: post.author?.name,
          url: `${window.location.origin}/posts/${post.slug}`,
        }
      : {},
  );
  useJsonLd(
    post
      ? {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.summary,
          datePublished: post.publishDate,
          ...(post.author?.name && {
            author: {'@type': 'Person', name: post.author.name},
          }),
          ...(post.tags?.length && {
            keywords: post.tags.join(', '),
          }),
        }
      : null,
  );
  const navigate = useViewTransitionNavigate();
  const contentRef = useRef<HTMLDivElement>(null);

  // Listen for custom navigate events from hydrated components
  useEffect(() => {
    const handleNavigate = (
      e: CustomEvent<{to: string; transition: string}>,
    ) => {
      navigate(e.detail.to);
    };

    window.addEventListener('navigate', handleNavigate as EventListener);
    return () =>
      window.removeEventListener('navigate', handleNavigate as EventListener);
  }, [navigate]);

  // Hydrate shortcode components and tag links after render
  useEffect(() => {
    let tagLinkCleanup: (() => void) | null = null;

    if (post) {
      const container = document.querySelector('.post-content');
      if (container) {
        // Clean up previous hydration before re-hydrating
        cleanupComponents();
        hydrateComponents(container as HTMLElement);
        tagLinkCleanup = initTagLinks(container as HTMLElement);
      }
    }
    // Cleanup on unmount
    return () => {
      cleanupComponents();
      if (tagLinkCleanup) {
        tagLinkCleanup();
      }
    };
  }, [post]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <span
          role="status"
          aria-label="Loading"
          className="loading loading-spinner loading-lg text-primary"
        />
      </div>
    );
  }

  if (error) {
    const isNotFound = error.status === 404;
    return (
      <div className="text-center py-12">
        <h1 className="text-2xl font-display font-bold mb-4">
          {isNotFound ? 'Post Not Found' : 'Error'}
        </h1>
        <p className="mb-6">
          {isNotFound
            ? "The post you're looking for doesn't exist."
            : 'Failed to load the post. Please try again.'}
        </p>
        <TransitionLink to="/posts" className="text-primary hover:underline">
          &larr; Back to Home
        </TransitionLink>
      </div>
    );
  }

  if (!post) {
    return null;
  }

  return (
    <div className="max-w-[90rem] mx-auto xl:grid xl:grid-cols-[1fr_minmax(0,48rem)_1fr] xl:gap-8">
      {/* Left spacer - empty on desktop, collapses on mobile */}
      <div className="hidden xl:block" />

      {/* Main content - centered column */}
      <div className="max-w-3xl mx-auto xl:mx-0">
        <nav className="mb-8">
          <TransitionLink
            to="/posts"
            className="hover:text-primary transition-colors"
          >
            &larr; Back to Posts
          </TransitionLink>
        </nav>

        <div
          ref={contentRef}
          className="post-content"
          // htmlContent is rendered by the Go markdown renderer from embedded posts.
          // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
          dangerouslySetInnerHTML={{__html: post.htmlContent}}
        />
      </div>

      {/* Table of contents - sticky in right column */}
      <aside className="hidden xl:block">
        <div className="sticky top-[calc(var(--header-height,4rem)+1rem)] max-h-[calc(100vh-var(--header-height,4rem)-2rem)] overflow-y-auto">
          <TableOfContents containerRef={contentRef} />
        </div>
      </aside>
    </div>
  );
}
