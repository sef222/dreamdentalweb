import { useEffect } from 'react';

export function useKeyboardShortcuts(shortcuts) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore if typing in input, textarea, or contenteditable
      const activeEl = document.activeElement;
      if (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.isContentEditable
      ) {
        return;
      }

      shortcuts.forEach(shortcut => {
        const { key, ctrl, alt, shift, action } = shortcut;
        const matchesKey = e.key.toLowerCase() === key.toLowerCase();
        const matchesCtrl = ctrl ? e.ctrlKey || e.metaKey : true;
        const matchesAlt = alt ? e.altKey : true;
        const matchesShift = shift ? e.shiftKey : true;
        
        // Prevent default only if exactly matching modifiers
        if (
          matchesKey &&
          !!(e.ctrlKey || e.metaKey) === !!ctrl &&
          !!e.altKey === !!alt &&
          !!e.shiftKey === !!shift
        ) {
          e.preventDefault();
          action(e);
        }
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcuts]);
}
