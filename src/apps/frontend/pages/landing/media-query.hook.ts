import { useEffect, useState } from "react";

const useMediaQuery = (query: string) => {
  const [isMatching, setIsMatching] = useState(
    () => window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mediaQueryList = window.matchMedia(query);
    const updateMatching = () => setIsMatching(mediaQueryList.matches);
    updateMatching();
    mediaQueryList.addEventListener("change", updateMatching);
    return () => mediaQueryList.removeEventListener("change", updateMatching);
  }, [query]);

  return isMatching;
};

export default useMediaQuery;
