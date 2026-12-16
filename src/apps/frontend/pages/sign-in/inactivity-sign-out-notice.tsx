import { Banner, KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { useEffect, useState, type FC } from "react";
import { useLocation } from "react-router";

import constant from "../../constants";
import { INACTIVITY_SIGN_OUT_STATE } from "../../constants/routes";
import { describeMinutes, hasRouteState } from "../../utilities";

const InactivitySignOutNotice: FC = () => {
  const { state } = useLocation();
  const isSignedOutAfterInactivity = hasRouteState(
    state,
    INACTIVITY_SIGN_OUT_STATE,
  );
  const [isNoticeDue, setIsNoticeDue] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(
      () => setIsNoticeDue(isSignedOutAfterInactivity),
      constant.INACTIVITY_NOTICE_DELAY_MILLISECONDS,
    );
    return () => clearTimeout(timeout);
  }, [isSignedOutAfterInactivity]);

  return (
    <Block role="status" data-testid="inactivity-sign-out-status">
      {isSignedOutAfterInactivity && isNoticeDue && (
        <Banner
          kind={KIND.info}
          overrides={{
            Root: { props: { "data-testid": "inactivity-sign-out-notice" } },
          }}
        >
          You were signed out after{" "}
          {describeMinutes(constant.INACTIVITY_SIGN_OUT_MINUTES)} without
          activity.
        </Banner>
      )}
    </Block>
  );
};

export default InactivitySignOutNotice;
