import React from 'react';

/** Grey placeholder cards shown while a portal loads its first data, so the screen never looks empty or broken. */
export const PortalSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-label="Loading">
    <div className="skeleton h-32 rounded-2xl" />
    <div className="grid grid-cols-3 gap-3">
      <div className="skeleton h-20 rounded-2xl" />
      <div className="skeleton h-20 rounded-2xl" />
      <div className="skeleton h-20 rounded-2xl" />
    </div>
    <div className="skeleton h-24 rounded-2xl" />
    <div className="skeleton h-24 rounded-2xl" />
    <span className="sr-only">Loading…</span>
  </div>
);
