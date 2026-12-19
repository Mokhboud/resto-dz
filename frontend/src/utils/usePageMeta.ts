import { useEffect } from 'react';
import { SITE_URL } from './seo';

const setTag = (selector: string, create: () => HTMLElement, attribute: string, value: string) => {
  let tag = document.head.querySelector<HTMLElement>(selector);
  if (!tag) {
    tag = create();
    document.head.appendChild(tag);
  }
  tag.setAttribute(attribute, value);
};
const setMeta = (kind: 'name' | 'property', key: string, value: string) =>
  setTag(
    `meta[${kind}="${key}"]`,
    () => {
      const tag = document.createElement('meta');
      tag.setAttribute(kind, key);
      return tag;
    },
    'content',
    value
  );

/** Tab title, description and address of the page for search engines. Waits while the title is empty. */
export function usePageMeta(title: string, description: string, path: string, hidden = false) {
  useEffect(() => {
    if (!title) return;
    document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', SITE_URL + path);
    setMeta('name', 'robots', hidden ? 'noindex' : 'index, follow');
    setTag(
      'link[rel="canonical"]',
      () => {
        const tag = document.createElement('link');
        tag.setAttribute('rel', 'canonical');
        return tag;
      },
      'href',
      SITE_URL + path
    );
  }, [title, description, path, hidden]);
}
