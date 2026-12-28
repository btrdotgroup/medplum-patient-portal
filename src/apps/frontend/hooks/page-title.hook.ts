import { useLayoutEffect } from "react";

import constant from "../constants";

const usePageTitle = (pageName?: string) => {
  useLayoutEffect(() => {
    document.title = pageName
      ? `${pageName} - ${constant.PORTAL_NAME}`
      : constant.PORTAL_NAME;
  }, [pageName]);
};

export default usePageTitle;
