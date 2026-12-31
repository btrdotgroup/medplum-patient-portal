import { useCallback, useEffect, useRef } from "react";

import type { Nullable } from "../types";

const isInsideFocusedElement = (target: EventTarget | null): boolean =>
  target instanceof Node &&
  document.activeElement !== document.body &&
  Boolean(document.activeElement?.contains(target));

const useFocusRecovery = () => {
  const hasPressedElsewhere = useRef(false);
  const scrollPosition = useRef(0);

  const rememberPlace = useCallback(() => {
    hasPressedElsewhere.current = false;
    scrollPosition.current = window.scrollY;
  }, []);

  useEffect(() => {
    const notePress = ({ target }: PointerEvent) => {
      hasPressedElsewhere.current = !isInsideFocusedElement(target);
    };
    const noteFocus = () => {
      hasPressedElsewhere.current = false;
    };
    rememberPlace();
    document.addEventListener("pointerdown", notePress);
    document.addEventListener("focusin", noteFocus);
    return () => {
      document.removeEventListener("pointerdown", notePress);
      document.removeEventListener("focusin", noteFocus);
    };
  }, [rememberPlace]);

  const recoverFocus = useCallback((focusTarget: Nullable<HTMLElement>) => {
    if (
      document.activeElement === document.body &&
      !hasPressedElsewhere.current
    ) {
      focusTarget?.focus({
        preventScroll: window.scrollY !== scrollPosition.current,
      });
    }
  }, []);

  return { recoverFocus, rememberPlace };
};

export default useFocusRecovery;
