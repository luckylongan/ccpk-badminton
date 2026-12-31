import React from 'react';

interface Props {
  className?: string;
}

export const ShuttlecockIcon: React.FC<Props> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <g transform="translate(1.1 1.1) rotate(-45 12 12)">
      {/* Feather skirt silhouette with 3 crisp rounded tips */}
      <path d="M9.3 15.6 L5.7 5.2 Q7.4 3.2 9.4 4.8 Q12 2.4 14.6 4.8 Q16.6 3.2 18.3 5.2 L14.7 15.6 Z" />
      {/* Inner feather shafts */}
      <path d="M10.7 15.6 L9.4 4.8" />
      <path d="M12 15.6 V3.6" />
      <path d="M13.3 15.6 L14.6 4.8" />
      {/* Cross-stitch string band */}
      <path d="M7.8 11.4 Q12 12.4 16.2 11.4" />
      {/* Cork dome head (pointing 45° to the right) */}
      <path
        d="M9.3 16.8 H14.7 V17.9 A2.7 2.7 0 0 1 9.3 17.9 Z"
        fill="currentColor"
      />
    </g>
  </svg>
);
