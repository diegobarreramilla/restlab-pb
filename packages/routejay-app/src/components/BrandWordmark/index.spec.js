import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

import BrandWordmark from './index';

describe('BrandWordmark', () => {
  it('draws «route» in the text color and «jay» in the theme brand color', () => {
    const { container } = render(<BrandWordmark height={15} />);

    expect(screen.getByTestId('brand-wordmark')).toHaveAttribute('height', '15');
    const [route, jay] = container.querySelectorAll('path');
    expect(route).toHaveAttribute('stroke', 'currentColor');
    expect(jay.getAttribute('style')).toContain('var(--t-brand)');
  });

  it('is decorative and holds no fixed color', () => {
    const { container } = render(<BrandWordmark height={15} />);

    expect(screen.getByTestId('brand-wordmark')).toHaveAttribute('aria-hidden', 'true');
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
