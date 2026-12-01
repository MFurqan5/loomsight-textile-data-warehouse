import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Mounts its Recharts child ONLY once both:
 * 1) Data has arrived (hasData === true), AND
 * 2) The chart container is actually visible in the viewport (IntersectionObserver).
 * This guarantees every chart visibly plays its bar-grow / line-draw / donut-sweep animation
 * both on page open and when scrolling down to lower charts.
 */
export const AnimatedChartBox: React.FC<{
  hasData: boolean;
  heightClass?: string;
  children: React.ReactNode;
}> = ({ hasData, heightClass = 'h-72', children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ready = hasData && inView;

  return (
    <div ref={ref} className={heightClass}>
      {ready ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="h-full w-full"
        >
          {children}
        </motion.div>
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-slate-50/70 dark:bg-slate-800/30 animate-pulse">
          <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-700" />
        </div>
      )}
    </div>
  );
};
