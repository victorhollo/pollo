// A small Markdown subset for notes: "## " sections, "- " bullets (indented = nested), **bold**, *italic*.
import { Fragment, type ReactNode } from 'react';

export function inline(t: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    if (m.index > last) out.push(t.slice(last, m.index));
    out.push(m[1] ? <b key={m.index}>{m[1]}</b> : m[2] ? <i key={m.index}>{m[2]}</i> : <code key={m.index}>{m[3]}</code>);
    last = re.lastIndex;
  }
  if (last < t.length) out.push(t.slice(last));
  return out.map((x, i) => <Fragment key={i}>{x}</Fragment>);
}

export interface Section {
  title: string;
  body: string;
}

export function sections(md: string): Section[] {
  const out: Section[] = [];
  for (const line of md.split('\n')) {
    const h = /^#{1,3}\s+(.*)/.exec(line);
    if (h) out.push({ title: h[1].replace(/\*\*/g, '').trim(), body: '' });
    else if (line.trim()) {
      if (!out.length) out.push({ title: '', body: '' });
      out[out.length - 1].body += line + '\n';
    }
  }
  return out;
}

type Item = { text: string; kids: Item[] };

export function Body({ md }: { md: string }) {
  const root: Item[] = [];
  const paras: ReactNode[] = [];
  const stack: { indent: number; list: Item[] }[] = [{ indent: -1, list: root }];
  const flush = () => {
    if (root.length) paras.push(<List key={paras.length} items={root.splice(0)} />);
  };
  for (const line of md.split('\n')) {
    const b = /^(\s*)[-*•]\s+(.*)/.exec(line);
    if (b) {
      const indent = b[1].replace(/\t/g, '  ').length;
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      const item = { text: b[2], kids: [] };
      stack[stack.length - 1].list.push(item);
      stack.push({ indent, list: item.kids });
    } else if (line.trim()) {
      flush();
      stack.length = 1;
      paras.push(<p key={paras.length}>{inline(line.trim())}</p>);
    }
  }
  flush();
  return <>{paras}</>;
}

function List({ items }: { items: Item[] }) {
  return (
    <ul>
      {items.map((it, i) => (
        <li key={i}>
          {inline(it.text)}
          {it.kids.length > 0 && <List items={it.kids} />}
        </li>
      ))}
    </ul>
  );
}
