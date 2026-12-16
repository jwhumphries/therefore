import {TransitionLink} from '../components/TransitionLink';

export function NotFoundPage() {
  return (
    <div className="text-center py-12">
      <h1 className="text-2xl font-display font-bold mb-4">Page Not Found</h1>
      <p className="text-default-500 mb-6">There is nothing at this address.</p>
      <TransitionLink to="/posts" className="text-primary hover:underline">
        &larr; Back to Posts
      </TransitionLink>
    </div>
  );
}
