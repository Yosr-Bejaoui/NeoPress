import React from 'react';

/**
 * Simple, high-contrast serif "N" monogram (no box, no rules, no extra shapes).
 * Used as a quiet colophon mark on photo-less editorial plates.
 */
export const NeoPressMark = ({ className = 'w-6 h-6', title = 'NeoPress' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role={title ? 'img' : undefined}
    aria-label={title || undefined}
    aria-hidden={title ? undefined : true}
  >
    {/* Thin left serif stem + delicate brackets */}
    <path
      d="M5.5 5.5H10.5L23.25 22.8V7.2C23.25 6.35 22.65 6.05 21.6 5.95V5.5H26.5V5.95C25.45 6.05 24.85 6.35 24.85 7.2V26.5H23.15L8.95 7.2V24.8C8.95 25.65 9.55 25.95 10.65 26.05V26.5H5.5V26.05C6.65 25.95 7.25 25.65 7.25 24.8V7.2C7.25 6.35 6.65 6.05 5.5 5.95V5.5Z"
      fill="currentColor"
    />
  </svg>
);

/**
 * Minimal typographic broadsheet wordmark: italic light "Neo" + upright semibold "Press"
 * in Fraunces. Pure ink, zero boxes, zero visual clutter.
 */
export const NeoPressWordmark = ({ size = 'header', className = '' }) => {
  const isFooter = size === 'footer';
  return (
    <span
      className={`inline-flex items-baseline leading-none text-ink dark:text-[#F2EFE9] whitespace-nowrap select-none font-display ${
        isFooter ? 'text-[1.75rem]' : 'text-[1.55rem] sm:text-[1.75rem]'
      } ${className}`}
    >
      <span className="font-normal italic tracking-[-0.02em] pr-[0.04em]">Neo</span>
      <span className="font-semibold tracking-[-0.035em]">Press</span>
    </span>
  );
};

export default NeoPressMark;
