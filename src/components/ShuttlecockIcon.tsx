import React from 'react';

interface Props {
  className?: string;
}

export const ShuttlecockIcon: React.FC<Props> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Feather crown & cone */}
    <path d="M9.2 17.2 L4.4 5.4 Q6 2.8 8.7 4.6 Q12 2 15.3 4.6 Q18 2.8 19.6 5.4 L14.8 17.2 Z" />
    {/* Inner feather ribs */}
    <path d="M10.6 17.2 L8.7 4.6" />
    <path d="M12 17.2 V3.4" />
    <path d="M13.4 17.2 L15.3 4.6" />
    {/* Cross-stitch band */}
    <path d="M7.6 12.8 Q12 13.8 16.4 12.8" />
    {/* Cork base */}
    <path
      d="M9.2 17.2 H14.8 V18.4 A2.8 2.8 0 0 1 9.2 18.4 Z"
      fill="currentColor"
    />
  </svg>
);
