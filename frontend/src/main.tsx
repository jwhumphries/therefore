import {QueryClientProvider} from '@tanstack/react-query';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router';
import {createQueryClient} from './api/queryClient';
import {seedQueryCache, takeSSGData} from './api/ssgData';
import {App, routerTransitions} from './App';
import {ErrorBoundary} from './components/ErrorBoundary';
import './index.css';

const queryClient = createQueryClient();
const ssgData = takeSSGData();
if (ssgData) seedQueryCache(queryClient, ssgData);

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

// SSG markup is for crawlers and first paint, not React's markup: render over
// it rather than hydrate. The seeded cache gives the same content, unfetched.
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter useTransitions={routerTransitions}>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
