import {Route, Routes} from 'react-router';
import {Layout} from './components/Layout';
import {
  AboutPage,
  HomePage,
  NotFoundPage,
  PostPage,
  SeriesPage,
  SplashPage,
  TagPage,
  TagsPage,
} from './pages';

export function App() {
  return (
    <Routes>
      <Route index element={<SplashPage />} />
      <Route element={<Layout />}>
        <Route path="posts" element={<HomePage />} />
        <Route path="posts/:slug" element={<PostPage />} />
        <Route path="tags" element={<TagsPage />} />
        <Route path="tags/:tag" element={<TagPage />} />
        <Route path="series" element={<SeriesPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

// Route changes must commit synchronously so a view transition snapshots the new page.
export const routerTransitions = false;
