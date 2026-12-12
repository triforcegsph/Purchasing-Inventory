import { useEffect, useRef } from 'react';


/** Drag handle placed inside a `relative` <th>. Double-click is reserved for future auto-fit. */
export function ColumnResizer({ onMouseDown }: { onMouseDown: (e: React.MouseEvent) => void }) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      title="Drag to resize column"
      onMouseDown={onMouseDown}
      onClick={(e) => e.stopPropagation()}
      className="col-resizer absolute top-0 right-0 h-full w-1.5 -mr-[3px] z-10 cursor-col-resize hover:bg-[#0072ed]/50 active:bg-[#0072ed]"
    />
  );
}

/** Textarea that grows with its content — used for long item descriptions. */
export function AutoGrowTextarea({
  value,
  onChange,
  readOnly,
  className = '',
  placeholder,
  minRows = 2,
}: {
  value: string;
  onChange?: (v: string) => void;
  readOnly?: boolean;
  className?: string;
  placeholder?: string;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    // Re-fit when the column is resized (text re-wraps without the value changing).
    let lastWidth = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      readOnly={readOnly}
      placeholder={placeholder}
      onChange={(e) => onChange?.(e.target.value)}
      className={`block w-full resize-y overflow-hidden leading-snug ${className}`}
    />
  );
}
