import React, { useId } from 'react';

// RestLab's mark (chosen 2026-12-23): a rounded tile with an Outfit SemiBold «R» cut out of it and a
// solid shadow in the brand color. The tile follows the text color, the shadow the theme's brand
// color, and the cut-out letter lets the background show through, so light and dark themes both
// work. The About window draws the same mark from bruno-electron/src/branding.js, and the app
// icons come from assets/brand/ (see docs/branding.md).
const R_PATH = 'M36.56 54.44V46.31H49.08Q52.92 46.31 55.03 44.34Q57.14 42.38 57.14 38.92Q57.14 35.75 55.06 33.64Q52.98 31.53 49.14 31.53H36.56V23H50.04Q55.26 23 59.22 25.05Q63.17 27.09 65.37 30.63Q67.57 34.18 67.57 38.75Q67.57 43.49 65.36 47Q63.15 50.52 59.16 52.48Q55.17 54.44 49.85 54.44ZM28.9 77V23H39.36V77ZM58.39 77 40.55 53.65 50.17 50.65 71.1 77Z';

const BrandLogo = ({ width }) => {
  const maskId = `brand-logo-cut-${useId().replace(/:/g, '')}`;

  return (
    <svg
      width={width}
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-testid="brand-logo"
    >
      <mask id={maskId}>
        <rect width="100" height="100" fill="white" />
        <path transform="translate(-2 -2)" d={R_PATH} fill="black" />
      </mask>
      <g mask={`url(#${maskId})`}>
        <rect width="100" height="100" rx="28" fill="currentColor" />
        <path transform="translate(2.5 2.5)" d={R_PATH} style={{ fill: 'var(--t-brand)' }} />
      </g>
    </svg>
  );
};

export default BrandLogo;
