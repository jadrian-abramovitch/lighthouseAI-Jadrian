import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";

const DRAG_SCROLL_EDGE_PX = 48;
const DRAG_SCROLL_STEP_PX = 10;
const DRAG_START_DISTANCE_PX = 5;
const LEFT_MOUSE_BUTTON = 0;
const KEYBOARD_CLICK_DETAIL = 0;
const VIEWPORT_TOP = 0;
const NO_SCROLL_DELTA = 0;
const NO_HORIZONTAL_SCROLL = 0;

interface DragSession {
  id: number;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
}

export function usePhotoDrag<T extends HTMLElement>(
  disabled: boolean,
  onDrop: (from: number, to: number) => void,
) {
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const drag = useRef<DragSession | null>(null);
  const suppressClick = useRef(false);
  const container = useRef<T>(null);

  function findDropTarget(x: number, y: number): number | null {
    const row = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-photo-id]");
    if (!row || !container.current?.contains(row)) return null;
    return Number(row.dataset.photoId);
  }

  useEffect(() => {
    if (draggedId === null) return;

    let frame: number;
    function scrollWhileDragging() {
      const session = drag.current;
      const bounds = container.current?.getBoundingClientRect();
      if (
        session &&
        bounds &&
        session.x >= bounds.left &&
        session.x <= bounds.right
      ) {
        const edge = DRAG_SCROLL_EDGE_PX;
        const viewportHeight = window.innerHeight;

        const delta =
          session.y < edge && bounds.top < VIEWPORT_TOP
            ? -DRAG_SCROLL_STEP_PX
            : session.y > viewportHeight - edge &&
                bounds.bottom > viewportHeight
              ? DRAG_SCROLL_STEP_PX
              : NO_SCROLL_DELTA;
        if (delta) {
          window.scrollBy(NO_HORIZONTAL_SCROLL, delta);
          setDropTarget(findDropTarget(session.x, session.y));
        }
      }
      frame = requestAnimationFrame(scrollWhileDragging);
    }

    frame = requestAnimationFrame(scrollWhileDragging);
    return () => cancelAnimationFrame(frame);
  }, [draggedId]);

  function startDrag(event: PointerEvent<HTMLElement>, id: number) {
    suppressClick.current = false;
    if (
      disabled ||
      drag.current ||
      event.button !== LEFT_MOUSE_BUTTON ||
      event.pointerType === "touch"
    )
      return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
    };
  }

  function trackDrag(event: PointerEvent<HTMLElement>) {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;

    session.x = event.clientX;
    session.y = event.clientY;
    if (!session.active) {
      if (
        Math.hypot(session.x - session.startX, session.y - session.startY) <
        DRAG_START_DISTANCE_PX
      )
        return;

      session.active = true;
      suppressClick.current = true;
      setDraggedId(session.id);
    }
    setDropTarget(findDropTarget(session.x, session.y));
  }

  function finishDrag(event: PointerEvent<HTMLElement>, commit = false) {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const target =
      commit && session.active && !disabled
        ? findDropTarget(event.clientX, event.clientY)
        : null;

    drag.current = null;
    setDraggedId(null);
    setDropTarget(null);
    if (target !== null && target !== session.id) onDrop(session.id, target);
  }

  function preventDragClick(event: MouseEvent<HTMLElement>) {
    // Pointer capture can dispatch a click on the source after a completed drag.
    if (!suppressClick.current || event.detail === KEYBOARD_CLICK_DETAIL)
      return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    container,
    draggedId,
    dropTarget,
    startDrag,
    pointerHandlers: {
      onPointerMove: trackDrag,
      onPointerUp: (event: PointerEvent<HTMLElement>) =>
        finishDrag(event, true),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => finishDrag(event),
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) =>
        finishDrag(event),
    },
    preventDragClick,
  };
}
