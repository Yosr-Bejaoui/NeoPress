import React from 'react';

export const ArticleCardSkeleton = ({ featured = false, compact = false }) => {
  if (compact) {
    return (
      <div className="py-4 border-b border-paper-line dark:border-ink-rule flex gap-4">
        <div className="flex-1 space-y-2">
          <div className="h-3 w-24 rounded-sm shimmer-paper" />
          <div className="h-4 w-full rounded-sm shimmer-paper" />
          <div className="h-4 w-3/4 rounded-sm shimmer-paper" />
        </div>
        <div className="w-24 h-20 rounded-sm shimmer-paper flex-shrink-0" />
      </div>
    );
  }

  if (featured) {
    return (
      <div className="space-y-4">
        <div className="w-full aspect-[16/10] rounded-sm shimmer-paper" />
        <div className="h-3 w-40 rounded-sm shimmer-paper" />
        <div className="h-10 w-11/12 rounded-sm shimmer-paper" />
        <div className="h-10 w-2/3 rounded-sm shimmer-paper" />
        <div className="h-4 w-full rounded-sm shimmer-paper" />
        <div className="h-4 w-4/5 rounded-sm shimmer-paper" />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="w-full aspect-[16/10] rounded-sm shimmer-paper" />
      <div className="h-3 w-32 rounded-sm shimmer-paper" />
      <div className="h-5 w-full rounded-sm shimmer-paper" />
      <div className="h-5 w-4/5 rounded-sm shimmer-paper" />
      <div className="h-3.5 w-full rounded-sm shimmer-paper" />
      <div className="h-3.5 w-2/3 rounded-sm shimmer-paper" />
    </div>
  );
};

export const DailyBriefSkeleton = () => (
  <div className="divide-y divide-paper-line dark:divide-ink-rule">
    {Array.from({ length: 5 }, (_, i) => (
      <div key={i} className="py-4 flex items-start gap-4">
        <div className="h-6 w-7 rounded-sm shimmer-paper flex-shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-full rounded-sm shimmer-paper" />
          <div className="h-4 w-2/3 rounded-sm shimmer-paper" />
          <div className="h-3 w-28 rounded-sm shimmer-paper" />
        </div>
      </div>
    ))}
  </div>
);

export const FrontPageSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pb-10 border-b border-paper-line dark:border-ink-rule">
    <div className="lg:col-span-8">
      <ArticleCardSkeleton featured />
    </div>
    <div className="lg:col-span-4 lg:border-l lg:border-paper-line dark:lg:border-ink-rule lg:pl-8">
      <div className="h-5 w-36 rounded-sm shimmer-paper mb-4" />
      <DailyBriefSkeleton />
    </div>
  </div>
);

export const ArticleGridSkeleton = ({ count = 6 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
    {Array.from({ length: count }).map((_, index) => (
      <ArticleCardSkeleton key={index} />
    ))}
  </div>
);

export default {
  ArticleCardSkeleton,
  DailyBriefSkeleton,
  FrontPageSkeleton,
  ArticleGridSkeleton,
};