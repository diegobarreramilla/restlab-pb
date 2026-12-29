import React, { useId } from 'react';

// Routejay's mark (chosen 2026-12-23, hollow inside the app since 2026-12-26): a rounded tile with an Outfit SemiBold
// «R» and its shadow, with only the edges drawn. The tile and the letter follow the text color, the shadow the
// theme's brand color. The About window draws the solid mark from routejay-electron/src/branding.js, and the app icons
// come from assets/brand/.
const R_PATH = 'M28.9 23H50.04Q55.26 23 59.22 25.05Q63.17 27.09 65.37 30.63Q67.57 34.18 67.57 38.75Q67.57 43.49 65.36 47Q63.15 50.52 59.16 52.48Q56.41 53.83 53.03 54.25L71.1 77H58.39L41.15 54.44H39.36V77H28.9V23ZM39.36 31.53V46.31H49.08Q52.92 46.31 55.03 44.34Q57.14 42.38 57.14 38.92Q57.14 35.75 55.06 33.64Q52.98 31.53 49.14 31.53H39.36Z';
const EDGE = 2.6;

const BrandLogo = ({ width }) => {
  const maskId = `brand-logo-letter-${useId().replace(/:/g, '')}`;

  return (
    <svg
      width={width}
      viewBox="0 0 100 100"
      fill="none"
      strokeWidth={EDGE}
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-testid="brand-logo"
    >
      {/* The shadow is behind the letter: it shows only outside it. */}
      <mask id={maskId}>
        <rect width="100" height="100" fill="white" />
        <path transform="translate(-2 -2)" d={R_PATH} fill="black" />
      </mask>
      <rect x={EDGE / 2} y={EDGE / 2} width={100 - EDGE} height={100 - EDGE} rx="27" stroke="currentColor" />
      <g mask={`url(#${maskId})`}>
        <path transform="translate(4 4)" d={R_PATH} style={{ stroke: 'var(--t-brand)' }} />
      </g>
      <path transform="translate(-2 -2)" d={R_PATH} stroke="currentColor" />
    </svg>
  );
};

export default BrandLogo;
