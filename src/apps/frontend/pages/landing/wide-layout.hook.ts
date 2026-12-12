import { landingTheme } from "./landing-theme";
import useMediaQuery from "./media-query.hook";

type Breakpoint = keyof typeof landingTheme.breakpoints;

const useWideLayout = (breakpoint: Breakpoint) =>
  useMediaQuery(`(min-width: ${landingTheme.breakpoints[breakpoint]}px)`);

export default useWideLayout;
