import {useState} from 'react';
import {useLocation, Outlet} from 'react-router';
import type {ReactNode} from 'react';
import {ThemeSwitcher} from './ThemeSwitcher';
import {TransitionLink} from './TransitionLink';
import {useViewTransitionNavigate} from '../hooks/useViewTransition';
import {SearchModal} from './SearchModal';

function SearchIcon({className}: {className?: string}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
    >
      <path
        fillRule="evenodd"
        d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function NavLink({to, children}: {to: string; children: ReactNode}) {
  const location = useLocation();
  const navigate = useViewTransitionNavigate();
  const isActive =
    to === '/posts'
      ? location.pathname === '/posts' ||
        location.pathname.startsWith('/posts/')
      : location.pathname.startsWith(to);

  const handleClick = () => {
    if (location.pathname === to) {
      window.scrollTo({top: 0, behavior: 'smooth'});
    } else {
      navigate(to);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`btn btn-ghost btn-sm text-sm font-medium ${isActive ? 'text-primary' : ''}`}
    >
      {children}
    </button>
  );
}

export function Layout() {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <div className="min-h-screen bg-base-100 text-base-content flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-content focus:rounded"
      >
        Skip to main content
      </a>
      <header
        className="border-b border-base-300 sticky top-0 bg-base-100/80 backdrop-blur-md z-50"
        style={{viewTransitionName: 'header'}}
      >
        <nav className="container mx-auto px-4 py-2 sm:py-4 flex flex-wrap items-center gap-y-1 sm:gap-x-6">
          <TransitionLink
            to="/posts"
            className="mr-auto text-2xl font-semibold hover:text-primary transition-colors"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Therefore
          </TransitionLink>
          <div className="order-last -mx-3 flex flex-1 basis-full items-center justify-between sm:order-none sm:mx-0 sm:flex-none sm:basis-auto sm:gap-6">
            <NavLink to="/posts">Posts</NavLink>
            <NavLink to="/series">Series</NavLink>
            <NavLink to="/tags">Tags</NavLink>
            <NavLink to="/about">About</NavLink>
          </div>
          <div className="flex items-center gap-2 sm:gap-6">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="btn btn-ghost btn-sm"
              aria-label="Search posts"
            >
              <SearchIcon className="size-5" />
            </button>
            <ThemeSwitcher />
          </div>
        </nav>
      </header>

      <SearchModal isOpen={searchOpen} onOpenChange={setSearchOpen} />

      <main id="main-content" className="container mx-auto px-4 py-8 flex-grow">
        <Outlet />
      </main>

      <footer className="border-t border-base-300 mt-auto">
        <div className="container mx-auto px-4 py-6 text-center text-sm text-muted">
          &copy; {new Date().getFullYear()} Therefore. Philosophy &amp;
          Theology.
        </div>
      </footer>
    </div>
  );
}
