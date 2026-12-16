import { useCallback, useEffect, useRef, useState } from 'react';
import { createElement } from 'react';
import { widthOverrides } from './columnWidthStore';

/**
 * Adjustable (drag-to-resize) table columns.
 *
 * Usage:
 *   const cols = useColumnWidths('boq-grid', { code: 130, desc: 380 });
 *   <table style={{ tableLayout: 'fixed', width: cols.totalWidth }}>
 *     <colgroup>{cols.colEls(['code', 'desc'])}</colgroup>
 *     <th className="relative">Item Code <ColumnResizer onMouseDown={cols.startResize('code')} /></th>
 *
 * Widths are saved per table in localStorage so each user keeps their layout.
 */
// v3: only user-resized columns are saved, so changed defaults reach every browser.
// (v1/v2 stored full snapshots sized for the old 11px text.)
const STORAGE_PREFIX = 'erp_colwidths_v3_';
const MIN_WIDTH = 40;

export function useColumnWidths(tableKey: string, defaults: Record<string, number>) {
  const storageKey = `${STORAGE_PREFIX}${tableKey}`;
  const [widths, setWidths] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...defaults, ...(JSON.parse(saved) as Record<string, number>) } : { ...defaults };
    } catch {
      return { ...defaults };
    }
  });
  const dragRef = useRef<{ key: string; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    try {
      const overrides = widthOverrides(widths, defaults);
      if (Object.keys(overrides).length > 0) localStorage.setItem(storageKey, JSON.stringify(overrides));
      else localStorage.removeItem(storageKey);
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, widths]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const next = Math.max(MIN_WIDTH, drag.startWidth + (e.clientX - drag.startX));
      setWidths((prev) => (prev[drag.key] === next ? prev : { ...prev, [drag.key]: next }));
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const startResize = useCallback(
    (key: string) => (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current = { key, startX: e.clientX, startWidth: widths[key] ?? defaults[key] ?? 120 };
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    },
    [widths, defaults]
  );

  const resetWidths = useCallback(() => setWidths({ ...defaults }), [defaults]);

  const widthOf = (key: string) => widths[key] ?? defaults[key] ?? 120;

  const totalWidth = (keys: string[]) => keys.reduce((sum, k) => sum + widthOf(k), 0);

  const colEls = (keys: string[]) => keys.map((k) => createElement('col', { key: k, style: { width: widthOf(k) } }));

  return { widths, widthOf, startResize, resetWidths, totalWidth, colEls };
}

