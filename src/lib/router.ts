import { useSyncExternalStore } from 'react';

const read = () => location.hash.replace(/^#\/?/, '');
export function useRoute() {
  const h = useSyncExternalStore(
    (f) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f)),
    read,
  );
  const [path, qs = ''] = h.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs) };
}
export const go = (to: string) => {
  location.hash = '/' + to.replace(/^\//, '');
  scrollTo(0, 0);
};
export const href = (to: string) => '#/' + to.replace(/^\//, '');
