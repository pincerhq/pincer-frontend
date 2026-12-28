import { useCallback, useEffect, useState } from 'react';

/** `lg`: from here on the main menu, a submenu column and the page fit side by side. */
const WIDE_BREAKPOINT = 1024;
const STORAGE_KEY = 'sidebar.collapsed';

const isWide = () => window.innerWidth >= WIDE_BREAKPOINT;

function readOpen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

/**
 * Whether the main menu is expanded. On a wide window that is the user's
 * choice, kept across reloads. Between phone width and `lg` it starts as
 * icons so the page keeps its room, and expanding it there is not remembered.
 * At phone width the menu is a drawer, which has a state of its own.
 */
export function useSidebarOpen(): [boolean, (open: boolean) => void] {
  const [wide, setWide] = useState(isWide);
  const [wideOpen, setWideOpen] = useState(readOpen);
  const [narrowOpen, setNarrowOpen] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(`(min-width: ${WIDE_BREAKPOINT}px)`);
    const onChange = () => {
      setWide(isWide());
      setNarrowOpen(false);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const setOpen = useCallback(
    (open: boolean) => {
      if (!wide) {
        setNarrowOpen(open);
        return;
      }
      setWideOpen(open);
      try {
        localStorage.setItem(STORAGE_KEY, open ? '0' : '1');
      } catch {
        /* private mode: the choice lasts until the reload */
      }
    },
    [wide],
  );

  return [wide ? wideOpen : narrowOpen, setOpen];
}
