/*
  Floating text for the home page.

  A statement pins in the middle of the screen with `position: sticky`. Its two lines
  rise at different speeds and meet while it hovers, then the first one leaves faster.
  Every `[data-float]` element rises into place from below. The text follows an eased
  scroll position, so it trails a fast scroll and glides to a stop.

  CSS lays everything out in its final place. Without this script, nothing is hidden.
*/

const EASE = 6; // How fast the text catches up with the scroll, per second.
const HANG = 56; // The farthest a fast scroll can drag the text, in pixels.
const MEET = 0.85; // The share of a scene after which the two lines touch.
const REST = 0.55; // Text settles once it's this far down the screen.
const RISE = 0.16; // How far below its place text enters, as a share of the screen.

/** The farthest floating text gets from its place, in pixels: up, then down. */
export const reach = (): [number, number] => [HANG, HANG + innerHeight * RISE];

const unit = (v: number) => Math.min(1, Math.max(0, v));
const soft = (v: number) => HANG * Math.tanh(v / HANG);

interface Scene {
  root: HTMLElement;
  top: number;
  title: HTMLElement;
  lines: HTMLElement[];
  /** The scroll positions where the statement enters, unpins, and leaves. */
  enter: number;
  release: number;
  leave: number;
  hold: number;
}

interface Floater {
  el: HTMLElement;
  top: number;
  /** Its place in its section, counted from the top and from the bottom. */
  place: [number, number];
  /** Where it settles, in pixels from the top of the screen. */
  rest: number;
  y: number;
}

export function float(page: HTMLElement): void {
  const scenes: Scene[] = [...page.querySelectorAll<HTMLElement>('.scene')].map((root) => ({
    root,
    top: 0,
    title: root.querySelector<HTMLElement>('.statement')!,
    lines: [...root.querySelectorAll<HTMLElement>('.line')],
    enter: 0,
    release: 0,
    leave: 0,
    hold: 0,
  }));

  const groups: Floater[][] = [...page.children].map((section) =>
    [...section.querySelectorAll<HTMLElement>('[data-float]')].map((el, i, { length }) => ({
      el,
      top: 0,
      place: [i, length - 1 - i],
      rest: 0,
      y: 0,
    })),
  );

  let vh = innerHeight;
  let eased = scrollY;

  function move(el: HTMLElement, y: number): void {
    el.style.transform = Math.abs(y) < 0.05 ? '' : `translate3d(0, ${y.toFixed(1)}px, 0)`;
  }

  /** How far below its place an element is while it rises to `rest`. */
  const rise = (top: number, rest: number) => vh * RISE * unit((top - eased - rest) / (vh - rest)) ** 1.5;

  /**
    How far a fast scroll drags an element. The last one in the direction of travel
    trails the most, so neighbors spread apart either way and never overlap.
  */
  function drag([down, up]: [number, number]): number {
    const lag = scrollY - eased;
    return soft(lag * (0.05 + Math.min(lag > 0 ? down : up, 4) * 0.025));
  }

  function draw(): void {
    for (const s of scenes) {
      const t = unit((eased - s.enter) / (s.release - s.enter));
      const apart = (1 - unit(t / MEET)) ** 1.5;
      const gone = unit((eased - s.release) / (s.leave - s.release)) ** 2;
      const up = rise(s.top, vh * REST);
      move(s.lines[0]!, up - vh * 0.22 * gone + drag([0, 1]));
      move(s.lines[1]!, up + s.hold * 0.6 * apart - vh * 0.08 * gone + drag([1, 0]));
      s.title.style.setProperty('--t', t.toFixed(4));
    }

    for (const f of groups.flat()) {
      f.y = rise(f.top, f.rest) + drag(f.place);
      move(f.el, f.y);
    }
  }

  function measure(): void {
    vh = innerHeight;
    const end = document.documentElement.scrollHeight - vh;

    for (const s of scenes) {
      s.top = s.root.getBoundingClientRect().top + scrollY;
      const height = s.title.offsetHeight;
      const pin = parseFloat(getComputedStyle(s.title).top) || 0;
      s.hold = s.root.offsetHeight - height;
      s.enter = s.top - vh;
      s.release = s.top - pin + s.hold;
      s.leave = s.release + pin + height;
    }

    for (const group of groups) {
      for (const f of group) f.top = f.el.getBoundingClientRect().top + scrollY - f.y;
      // Text near the end of the page can't scroll up to REST, so it settles lower down.
      const rest = Math.max(vh * REST, ...group.map((f) => f.top - end));
      for (const f of group) f.rest = Math.min(rest, vh - 1);
    }
    draw();
  }

  let raf = 0;
  let last = 0;
  function frame(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    eased += (scrollY - eased) * (1 - Math.exp(-dt * EASE));
    const done = Math.abs(scrollY - eased) < 0.3;
    if (done) eased = scrollY;
    draw();
    raf = done ? 0 : requestAnimationFrame(frame);
    if (done) last = 0;
  }

  for (const s of scenes) s.title.toggleAttribute('data-live', true);
  new ResizeObserver(measure).observe(page);
  addEventListener('resize', measure);
  addEventListener('scroll', () => (raf ||= requestAnimationFrame(frame)), { passive: true });
  measure();
}
