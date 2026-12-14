import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { ElRef } from "./types";

// ─── BARRA DE SCROLL HORIZONTAL SIEMPRE VISIBLE ─────────────────────────────
// La hoja se desplaza dentro de su contenedor, así que la barra nativa quedaría
// al fondo del cuerpo. Esta es una barra propia, pegada debajo de la hoja, que
// se sincroniza con el scroll del contenedor (y se puede arrastrar o pulsar).
// `layoutKey` son los valores que cambian el ancho/alto del contenido (filas,
// columnas…) para recalcular el tamaño de la barra.
export function useHorizontalScrollbar(
  containerRef: ElRef<HTMLDivElement>,
  layoutKey: readonly unknown[],
) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 100, show: false });

  const syncBar = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const show = scrollWidth > clientWidth + 1;
    const width = show ? Math.max(8, (clientWidth / scrollWidth) * 100) : 100;
    const left = show
      ? (scrollLeft / (scrollWidth - clientWidth)) * (100 - width)
      : 0;
    setBar((b) =>
      b.show === show &&
      Math.abs(b.left - left) < 0.05 &&
      Math.abs(b.width - width) < 0.05
        ? b
        : { left, width, show },
    );
  }, [containerRef]);

  function onThumbDown(e: ReactPointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;
    const startX = e.clientX;
    const startLeft = el.scrollLeft;
    const travel = track.clientWidth * (1 - bar.width / 100);
    const ratio = travel > 0 ? (el.scrollWidth - el.clientWidth) / travel : 0;
    const move = (ev: PointerEvent) => {
      el.scrollLeft = startLeft + (ev.clientX - startX) * ratio;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function onTrackDown(e: ReactPointerEvent) {
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;
    const rect = track.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    el.scrollTo({
      left: frac * el.scrollWidth - el.clientWidth / 2,
      behavior: "smooth",
    });
  }

  useEffect(() => {
    syncBar();
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(syncBar);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncBar, containerRef, ...layoutKey]);

  return { trackRef, bar, syncBar, onThumbDown, onTrackDown };
}
