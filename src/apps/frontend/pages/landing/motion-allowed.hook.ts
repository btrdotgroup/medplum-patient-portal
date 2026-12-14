import useMediaQuery from "./media-query.hook";

const useMotionAllowed = () =>
  useMediaQuery("(prefers-reduced-motion: no-preference)");

export default useMotionAllowed;
