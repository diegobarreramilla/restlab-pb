import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

import BrandLogo from './index';

describe('BrandLogo', () => {
  it('draws the bird at the requested width, cut to the rounded tile', () => {
    const { container } = render(<BrandLogo width={48} />);

    expect(screen.getByTestId('brand-logo')).toHaveAttribute('width', '48');
    const clip = container.querySelector('clipPath');
    expect(container.querySelector('g').getAttribute('clip-path')).toBe(`url(#${clip.id})`);
    expect(container.querySelectorAll('path')).toHaveLength(9);
  });

  it('gives each copy its own clip id, so two logos on one page do not share one', () => {
    const { container } = render(<><BrandLogo width={18} /><BrandLogo width={18} /></>);

    const ids = [...container.querySelectorAll('clipPath')].map((clip) => clip.id);
    expect(new Set(ids).size).toBe(2);
  });

  it('is decorative, because the product name is always written next to it', () => {
    render(<BrandLogo width={18} />);

    expect(screen.getByTestId('brand-logo')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is self-contained: no image file', () => {
    const { container } = render(<BrandLogo width={18} />);

    expect(container.querySelector('image, img')).toBeNull();
  });
});
