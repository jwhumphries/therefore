import {useSeriesPosts} from '../api/posts';
import {TransitionLink} from './TransitionLink';
import {motion} from 'motion/react';

interface SeriesTimelineProps {
  series: string;
}

function isNewPost(publishDate: string): boolean {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return new Date(publishDate).getTime() > sevenDaysAgo;
}

export function SeriesTimeline({series}: SeriesTimelineProps) {
  const {data, isLoading} = useSeriesPosts(series);

  if (isLoading) return <div className="p-6 text-muted">Loading...</div>;
  if (!data?.posts.length)
    return <div className="p-6 text-muted">No posts found.</div>;

  // Sort posts by date ascending (oldest first) for sequential reading
  const sortedPosts = [...data.posts].reverse();

  return (
    <div className="relative pl-6 py-6 space-y-4 border-l-2 border-primary/20 ml-6 mb-2">
      {sortedPosts.map((post, index) => (
        <motion.div
          key={post.slug}
          initial={{opacity: 0, x: -20}}
          animate={{opacity: 1, x: 0}}
          transition={{delay: index * 0.1, duration: 0.4}}
          className="relative"
        >
          {/* Timeline dot */}
          <div className="absolute -left-[31px] top-6 w-3 h-3 rounded-full bg-base-100 border-2 border-primary" />

          <TransitionLink to={`/posts/${post.slug}`} className="block group">
            <div className="card bg-base-200 p-4 gap-3 shadow-xs">
              <div className="pb-1 flex items-start justify-between gap-2">
                <h3 className="text-lg font-display font-semibold group-hover:text-primary transition-colors min-w-0">
                  {post.title}
                </h3>
                {isNewPost(post.publishDate) && (
                  <span className="badge badge-neutral badge-sm font-medium text-primary flex-shrink-0">
                    New
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <div className="text-sm text-muted flex items-center gap-2">
                  <time dateTime={post.publishDate}>
                    {new Date(post.publishDate).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </time>
                  <span>&middot;</span>
                  <span>{post.readingTime} min read</span>
                </div>
                {post.summary && (
                  <p className="mt-2 text-base-content/80 leading-relaxed text-sm">
                    {post.summary}
                  </p>
                )}
              </div>
            </div>
          </TransitionLink>
        </motion.div>
      ))}
    </div>
  );
}
