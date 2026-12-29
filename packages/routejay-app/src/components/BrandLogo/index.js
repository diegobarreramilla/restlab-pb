import React, { useId } from 'react';

// Routejay's mark: the head of a jay with a double crest, cut into facets, on a dark tile. It has its own colors in
// every theme, like an app icon. The About window (routejay-electron/src/branding.js), the run report
// (routejay-common) and the app icons (assets/brand/) carry the same drawing.
const FACETS = [
  ['#DB7C18', 'M8.5 10.5 52 20.5 69 38.5 93 51 73 62.5 62 80 67.5 101H17L30.5 76 36.5 46Z'],
  ['#FFC46B', 'M8 10 52 20 45 32Z'],
  ['#E58A22', 'M8 10 45 32 36 46Z'],
  ['#F59A2E', 'M52 20 69 38 36 46Z'],
  ['#FFB14A', 'M69 38 94 51 58 56Z'],
  ['#DB7C18', 'M36 46 69 38 58 56 30 76Z'],
  ['#B9640F', 'M94 51 73 63 58 56Z'],
  ['#B9640F', 'M58 56 73 63 62 80 68 102 44 102Z'],
  ['#8A4508', 'M58 56 30 76 16 102 44 102Z']
];

const BrandLogo = ({ width }) => {
  const clipId = `brand-logo-tile-${useId().replace(/:/g, '')}`;

  return (
    <svg
      width={width}
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-testid="brand-logo"
    >
      <clipPath id={clipId}>
        <rect width="100" height="100" rx="23" />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <rect width="100" height="100" fill="#0C0D10" />
        {FACETS.map(([color, d]) => <path key={d} fill={color} d={d} />)}
      </g>
    </svg>
  );
};

export default BrandLogo;
