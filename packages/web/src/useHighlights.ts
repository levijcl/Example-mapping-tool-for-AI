import { useCallback, useState, type KeyboardEvent } from 'react';

/** Tracks card IDs changed by the AI; each one stays highlighted until the user interacts with it. */
export function useHighlights() {
  const [highlighted, setHighlighted] = useState<ReadonlySet<string>>(new Set());

  const highlight = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setHighlighted((current) => new Set([...current, ...ids]));
  }, []);

  const clearHighlight = useCallback((id: string) => {
    setHighlighted((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }, []);

  return { highlighted, highlight, clearHighlight };
}

/**
 * Props that report an interaction with a card. They use the capture phase because card buttons and
 * editors stop `pointerdown` from bubbling.
 */
export function seenHandlers(onSeen: (() => void) | undefined) {
  return {
    onPointerDownCapture: () => onSeen?.(),
    onKeyDownCapture: (e: KeyboardEvent) => {
      // Keys typed into an editor are not an interaction with the card itself.
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLTextAreaElement)) {
        onSeen?.();
      }
    },
  };
}
