import {usePageMeta} from '../hooks/usePageMeta';

export function AboutPage() {
  usePageMeta({
    title: 'About',
    description: 'About Therefore — a blog exploring philosophy and theology.',
  });
  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-4xl font-display font-bold mb-8">About</h1>
      <div className="prose prose-lg max-w-none">
        <p>
          <strong className="text-primary">Therefore</strong> is a blog
          exploring ideas at the intersection of philosophy and theology. The
          name comes from the logical connective that links premises to
          conclusions&mdash;a reminder that careful reasoning matters.
        </p>
        <p>
          Here you&apos;ll find essays on classical philosophy, theological
          reflection, and the perennial questions that have occupied human minds
          for millennia: What is the good life? What can we know? What ought we
          to do?
        </p>
        <h2>The Author</h2>
        <p>
          These writings emerge from a lifelong fascination with the great
          thinkers&mdash;from Aristotle to Aquinas, from Augustine to Anselm.
          The goal is not merely academic but practical: to think more clearly
          and live more wisely.
        </p>
        <h2>Contact</h2>
        <p>
          Questions, thoughts, or disagreements? Reach out on social media or
          leave a comment on any post. Good conversation is always welcome.
        </p>
      </div>
    </div>
  );
}
