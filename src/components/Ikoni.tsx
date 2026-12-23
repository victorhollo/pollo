// Yksi ikonisarja koko sovellukseen (design/style.md). Koristeellinen: nimi annetaan aina napille tai linkille.
import { IKONIT, viiva, type Ikoninimi } from '../lib/ikonit';

export function Ikoni({ n, s = 18, className, title }: { n: Ikoninimi; s?: number; className?: string; title?: string }) {
  return (
    <svg
      className={className ? 'ik ' + className : 'ik'}
      width={s}
      height={s}
      viewBox="0 0 24 24"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
      stroke="currentColor"
      strokeWidth={viiva(s)}
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : '') + IKONIT[n] }}
    />
  );
}
