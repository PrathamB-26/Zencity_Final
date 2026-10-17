import React from 'react';

function Bone({ className }) {
  return <div aria-hidden="true" className={`animate-pulse rounded bg-line/80 ${className}`} />;
}

/** Mirrors the CitizenDashboard layout exactly */
export function CitizenDashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading complaints dashboard..." className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-8 w-52" />
          <Bone className="h-4 w-72" />
        </div>
        <Bone className="h-10 w-40 rounded-control" />
      </div>
      <div className="bg-panel border border-line rounded-panel grid grid-cols-2 md:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="px-5 py-4 space-y-2">
            <Bone className="h-3 w-16" />
            <Bone className="h-8 w-10" />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <Bone className="h-7 w-20" />
        <div className="bg-panel border border-line rounded-panel divide-y divide-line-soft">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="p-4 sm:p-5 grid sm:grid-cols-[1fr_14rem] gap-8 items-center">
              <div className="space-y-2">
                <Bone className="h-3 w-48" />
                <Bone className="h-5 w-72" />
              </div>
              <div className="space-y-2">
                <Bone className="h-4 w-20" />
                <Bone className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Mirrors the Admin Dashboard KPI bar + chart grid */
export function AdminDashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading analytics dashboard..." className="space-y-6">
      <div className="flex justify-between items-end gap-4">
        <div className="space-y-2"><Bone className="h-9 w-40" /><Bone className="h-4 w-80" /></div>
        <Bone className="h-9 w-28 rounded-control" />
      </div>
      <Bone className="h-14 w-full rounded-panel" />
      <div className="bg-panel border border-line rounded-panel grid grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="px-5 py-4 space-y-2">
            <Bone className="h-3 w-24" /><Bone className="h-10 w-16" /><Bone className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-panel border border-line rounded-panel p-5 space-y-3">
            <Bone className="h-5 w-44" /><Bone className="h-[260px] w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Table row skeleton for list pages */
export function TableSkeleton({ rows = 8 }) {
  return (
    <div aria-busy="true" aria-label="Loading table records..." className="animate-pulse space-y-2">
      <Bone className="h-10 w-full rounded" />
      {[...Array(rows)].map((_, i) => (
        <Bone key={i} className="h-14 w-full rounded" />
      ))}
    </div>
  );
}

/** Complaint detail page skeleton */
export function ComplaintDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading complaint details..." className="space-y-6">
      <div className="flex items-center gap-3">
        <Bone className="h-8 w-8 rounded-control" />
        <Bone className="h-7 w-48" />
      </div>
      <div className="grid lg:grid-cols-[1fr_22rem] gap-8">
        <div className="space-y-4">
          <Bone className="h-40 w-full rounded-panel" />
          <Bone className="h-24 w-full rounded-panel" />
          <Bone className="h-60 w-full rounded-panel" />
        </div>
        <div className="space-y-4">
          <Bone className="h-48 w-full rounded-panel" />
          <Bone className="h-52 w-full rounded-panel" />
        </div>
      </div>
    </div>
  );
}
