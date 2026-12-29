/// <reference lib="dom" />
import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';

const markdown = new MarkdownIt({ html: true, linkify: true });

/** The author's documentation. It may bring HTML, which goes through DOMPurify before it touches the page. */
export const markdownView = (text: string): HTMLElement => {
  const view = document.createElement('div');
  view.className = 'prose';
  view.appendChild(DOMPurify.sanitize(markdown.render(text), {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'iframe'],
    FORBID_ATTR: ['style', 'id', 'name']
  }));
  view.querySelectorAll('a[href]').forEach((link) => {
    if (link.getAttribute('href')?.startsWith('#')) return;
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
  });
  // An image kept next to the collection does not travel with the page: its text stands in for it
  view.querySelectorAll('img').forEach((image) => {
    if (!/^(https?:|data:)/i.test(image.getAttribute('src') ?? '')) image.replaceWith(image.alt ? `[${image.alt}]` : '');
  });
  view.querySelectorAll('table').forEach((table) => {
    const scroller = document.createElement('div');
    scroller.className = 'scroll-x';
    table.replaceWith(scroller);
    scroller.appendChild(table);
  });
  return view;
};
