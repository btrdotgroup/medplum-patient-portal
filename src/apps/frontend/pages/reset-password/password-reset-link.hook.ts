import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { HEADING_FOCUS_STATE } from "../../constants/routes";
import { readPasswordResetLink } from "../../utilities";

const usePasswordResetLink = () => {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [firstHash] = useState(hash);
  const [lastHash, setLastHash] = useState(hash);
  if (hash && hash !== lastHash) {
    setLastHash(hash);
  }

  useEffect(() => {
    if (hash) {
      void navigate(pathname, {
        replace: true,
        state: hash === firstHash ? null : HEADING_FOCUS_STATE,
      });
    }
  }, [firstHash, hash, navigate, pathname]);

  return useMemo(() => readPasswordResetLink(lastHash), [lastHash]);
};

export default usePasswordResetLink;
