import { useEffect, useState } from "react";

const useFullyInView = () => {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [isFullyInView, setIsFullyInView] = useState(true);

  useEffect(() => {
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setIsFullyInView(entry.intersectionRatio === 1),
      { threshold: 1 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { isFullyInView, observeElement: setElement };
};

export default useFullyInView;
