import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { subscribeApiLoading } from '../lib/api';

interface PageLoaderProps {
  label?: string;
  fullScreen?: boolean;
  className?: string;
}

/**
 * Centered animated spinner for page-level and modal loading states.
 */
export function PageLoader({ label = 'Loading data...', fullScreen = false, className = '' }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-2.5 text-slate-500 ${
        fullScreen ? 'min-h-screen bg-slate-100' : 'py-12'
      } ${className}`}
    >
      <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shadow-xs">
        <Loader2 className="w-5 h-5 text-indigo-600 animate-spin" />
      </div>
      <span className="text-xs font-medium text-slate-600">{label}</span>
    </div>
  );
}

interface InlineLoaderProps {
  label?: string;
  className?: string;
}

/**
 * Compact horizontal spinner for table states, search dropdowns, and inline refreshes.
 */
export function InlineLoader({ label = 'Loading...', className = '' }: InlineLoaderProps) {
  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-2 text-xs text-slate-500 ${className}`}>
      <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
      <span>{label}</span>
    </span>
  );
}

/**
 * Fixed top progress bar shown whenever any admin API request is in flight.
 */
export function TopProgressBar() {
  const [activeCount, setActiveCount] = useState(0);

  useEffect(() => subscribeApiLoading(setActiveCount), []);

  if (activeCount === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-1 z-50 overflow-hidden bg-indigo-100/80 pointer-events-none"
    >
      <div className="h-full w-1/3 brand-grad animate-progress-indeterminate rounded-full" />
    </div>
  );
}
