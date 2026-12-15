import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Brand } from "@/lib/template-studio";

/** Draws a design at its full size and shrinks it to fit the space it is given. */
export function ScaledPreview({
  width,
  cropHeight,
  brand,
  className,
  children,
}: {
  width: number;
  /** Show only the top part of the design, in design pixels. Omit to show all of it. */
  cropHeight?: number;
  brand: Brand;
  className?: string;
  children: ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [fullHeight, setFullHeight] = useState(0);

  useLayoutEffect(() => {
    const box = outer.current;
    const design = inner.current;
    if (!box || !design) return;
    const measure = () => {
      setScale(box.clientWidth / width);
      setFullHeight(design.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(design);
    return () => observer.disconnect();
  }, [width]);

  const vars = { "--tpl-accent": brand.color, "--tpl-on-accent": brand.onColor } as CSSProperties;

  return (
    <div ref={outer} dir="ltr" className={cn("relative w-full overflow-hidden", className)} style={{ height: (cropHeight ?? fullHeight) * scale }}>
      <div
        ref={inner}
        inert
        className="tpl absolute left-0 top-0 origin-top-left bg-tpl-paper font-sans text-tpl-ink"
        style={{ ...vars, width, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
