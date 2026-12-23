import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

import BrandLogo from './index';

describe('BrandLogo', () => {
  it('draws at the requested width, with the tile in the text color and the shadow in the brand color', () => {
    const { container } = render(<BrandLogo width={48} />);

    expect(screen.getByTestId('brand-logo')).toHaveAttribute('width', '48');
    expect(container.querySelector('rect[fill="currentColor"]')).not.toBeNull();
    expect(container.innerHTML).toContain('var(--t-brand)');
  });

  it('cuts the letter out with a mask, so the background shows through in any theme', () => {
    const { container } = render(<BrandLogo width={48} />);

    const mask = container.querySelector('mask');
    expect(mask).not.toBeNull();
    expect(container.querySelector('g[mask]').getAttribute('mask')).toBe(`url(#${mask.id})`);
  });

  it('gives each copy its own mask id, so two logos on one page do not share one', () => {
    const { container } = render(<><BrandLogo width={18} /><BrandLogo width={18} /></>);

    const ids = [...container.querySelectorAll('mask')].map((mask) => mask.id);
    expect(new Set(ids).size).toBe(2);
  });

  it('is decorative, because the product name is always written next to it', () => {
    render(<BrandLogo width={18} />);

    expect(screen.getByTestId('brand-logo')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is self-contained: no image file or fixed color to swap out', () => {
    const { container } = render(<BrandLogo width={18} />);

    expect(container.querySelector('image, img')).toBeNull();
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
