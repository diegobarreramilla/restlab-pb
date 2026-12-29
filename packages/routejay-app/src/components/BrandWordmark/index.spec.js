import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

import BrandWordmark from './index';

describe('BrandWordmark', () => {
  it('draws «rest» in the text color and «lab» in the theme brand color', () => {
    const { container } = render(<BrandWordmark height={15} />);

    expect(screen.getByTestId('brand-wordmark')).toHaveAttribute('height', '15');
    const [rest, lab] = container.querySelectorAll('path');
    expect(rest).toHaveAttribute('stroke', 'currentColor');
    expect(lab.getAttribute('style')).toContain('var(--t-brand)');
  });

  it('is decorative and holds no fixed color', () => {
    const { container } = render(<BrandWordmark height={15} />);

    expect(screen.getByTestId('brand-wordmark')).toHaveAttribute('aria-hidden', 'true');
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
