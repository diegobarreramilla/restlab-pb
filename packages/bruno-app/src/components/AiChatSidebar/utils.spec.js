import { renderMarkdown } from './utils';

describe('renderMarkdown', () => {
  it('never renders an image, so an answer cannot load a URL by itself', () => {
    const html = renderMarkdown('see ![chart](https://example.test/x.png?k=secret)');
    expect(html).not.toContain('<img');
  });

  it('still renders links, which only open on a click', () => {
    expect(renderMarkdown('[docs](https://example.test)')).toContain('href="https://example.test"');
  });
});
