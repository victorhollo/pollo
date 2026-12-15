// Työkalurivin pudotusvalikko. Valikko piirretään sivun päälle, jottei rivin vieritys tai sumennus leikkaa sitä.
// Napin painallus ei vie kohdistusta tekstistä, joten maalaus säilyy.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export function Drop({
  label,
  title,
  ariaLabel,
  className = "",
  btnClass = "tb dd",
  caret = true,
  menuClass = "",
  children,
}: {
  label: ReactNode;
  title: string;
  ariaLabel?: string;
  className?: string;
  btnClass?: string;
  caret?: boolean;
  menuClass?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  const at = useRef(0);
  const close = (back = false) => {
    setOpen(false);
    setPos(null);
    if (back) btn.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !btn.current || !menu.current) return;
    const b = btn.current.getBoundingClientRect();
    const m = menu.current.getBoundingClientRect();
    at.current = b.top;
    // vasen reuna napin kohdalle; oikeassa laidassa oikea reuna. Alle, jos mahtuu tai tilaa on siellä enemmän; muuten ylös. Liian pitkä valikko vierii.
    const roomB = innerHeight - 8 - (b.bottom + 6);
    const roomA = b.top - 6 - 8;
    const below = m.height <= roomB || roomB >= roomA;
    const h = Math.min(m.height, below ? roomB : roomA);
    setPos({
      left: Math.max(8, b.left + m.width > innerWidth - 8 ? Math.min(b.right, innerWidth - 8) - m.width : b.left),
      top: below ? b.bottom + 6 : b.top - 6 - h,
      maxHeight: Math.max(below ? roomB : roomA, 120),
    });
    if (byKey.current)
      menu.current.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const out = (e: Event) =>
      !btn.current?.contains(e.target as Node) &&
      !menu.current?.contains(e.target as Node) &&
      close();
    // suljetaan vain, jos nappi oikeasti liikkui (vieritystapahtuma voi tulla myöhässä avaamisen jälkeen)
    const scroll = (e: Event) =>
      !menu.current?.contains(e.target as Node) &&
      Math.abs((btn.current?.getBoundingClientRect().top ?? 0) - at.current) > 2 &&
      close();
    addEventListener("pointerdown", out, true);
    addEventListener("scroll", scroll, true);
    const resize = () => close();
    addEventListener("resize", resize);
    // Esc sulkee myös, kun kohdistus on jäänyt tekstiin (valikko avattu hiirellä)
    const esc = (e: KeyboardEvent) =>
      e.key === "Escape" &&
      !menu.current?.contains(e.target as Node) &&
      (e.preventDefault(), e.stopPropagation(), close());
    addEventListener("keydown", esc, true);
    return () => (
      removeEventListener("pointerdown", out, true),
      removeEventListener("scroll", scroll, true),
      removeEventListener("resize", resize),
      removeEventListener("keydown", esc, true)
    );
  }, [open]);

  const keys = (e: React.KeyboardEvent) => {
    const items = [
      ...(menu.current?.querySelectorAll<HTMLElement>(
        "[role^=menuitem]:not(:disabled)",
      ) ?? []),
    ];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape")
      (e.preventDefault(), e.stopPropagation(), close(true));
    else if (e.key === "Tab") close();
    else if (["ArrowDown", "ArrowRight"].includes(e.key))
      (e.preventDefault(), items[(i + 1) % items.length]?.focus());
    else if (["ArrowUp", "ArrowLeft"].includes(e.key))
      (e.preventDefault(),
        items[(i - 1 + items.length) % items.length]?.focus());
    else if (e.key === "Home") (e.preventDefault(), items[0]?.focus());
    else if (e.key === "End")
      (e.preventDefault(), items[items.length - 1]?.focus());
  };

  return (
    <>
      <button
        ref={btn}
        className={
          btnClass + (open ? " open" : "") + (className ? " " + className : "")
        }
        title={title}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => (
          (byKey.current = e.detail === 0),
          open ? close() : setOpen(true)
        )}
        onKeyDown={(e) =>
          e.key === "ArrowDown" &&
          (e.preventDefault(), (byKey.current = true), setOpen(true))
        }
      >
        {label}
        {caret && (
          <svg
            className="caret"
            width="10"
            height="10"
            viewBox="0 0 10 10"
            aria-hidden="true"
          >
            <path
              d="M2 3.5 5 6.5 8 3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            className={"ed-drop" + (menuClass ? " " + menuClass : "")}
            role="menu"
            aria-label={title}
            style={pos ?? { left: -9999, top: 0 }}
            onMouseDown={(e) =>
              !(e.target instanceof HTMLInputElement) && e.preventDefault()
            }
            onKeyDown={keys}
          >
            {children(() => close(byKey.current))}
          </div>,
          // sivun sisältöalueeseen, jotta ruudunlukija löytää valikon sivun osana
          document.querySelector("main") ?? document.body,
        )}
    </>
  );
}
