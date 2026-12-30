import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type MutableRefObject,
  type PropsWithChildren,
} from "react";
import { useLocation, useNavigate } from "react-router";

import constant from "../constants";
import routes, {
  HEADING_FOCUS_STATE,
  INACTIVITY_SIGN_OUT_STATE,
} from "../constants/routes";
import { InactivityContext, useAuthenticationContext } from "../contexts";
import { useReturnState } from "../hooks";
import type { Nullable } from "../types";
import { hasRouteState, writeLastActivity } from "../utilities";

const MINUTE_IN_MILLISECONDS = 60 * 1000;
const SIGN_OUT_DELAY_MILLISECONDS =
  constant.INACTIVITY_SIGN_OUT_MINUTES * MINUTE_IN_MILLISECONDS;
const WARNING_DELAY_MILLISECONDS =
  SIGN_OUT_DELAY_MILLISECONDS -
  constant.INACTIVITY_WARNING_MINUTES * MINUTE_IN_MILLISECONDS;
const ACTIVITY_RECORDING_INTERVAL_MILLISECONDS = 5 * 1000;
const ACTIVITY_EVENTS = ["keydown", "pointerdown", "wheel"] as const;
const ACTIVITY_LISTENER_OPTIONS = { capture: true, passive: true };
const ACTIVE_LOGIN_STORAGE_KEY = `${constant.MEDPLUM_STORAGE_PREFIX}${constant.MEDPLUM_ACTIVE_LOGIN_STORAGE_KEY}`;

interface InactivityTimerParameters {
  lastActivityReference: MutableRefObject<number>;
  setIsSignOutWarningOpen: (isOpen: boolean) => void;
  signOutAfterInactivity: () => Promise<void>;
}

const readLastActivity = (): Nullable<number> => {
  const storedActivity = Number(
    localStorage.getItem(constant.LAST_ACTIVITY_STORAGE_KEY),
  );
  return storedActivity > 0 ? storedActivity : null;
};

const updateLastActivity = (
  lastActivityReference: MutableRefObject<number>,
) => {
  const lastActivity = readLastActivity() ?? lastActivityReference.current;
  const isInFuture = lastActivity > Date.now();
  lastActivityReference.current = isInFuture
    ? writeLastActivity()
    : lastActivity;
};

const hasSignOutTimePassed = (lastActivity: number): boolean =>
  Date.now() - lastActivity >= SIGN_OUT_DELAY_MILLISECONDS;

const noteSignOutAfterInactivity = (idleMilliseconds: number) => {
  if (idleMilliseconds >= SIGN_OUT_DELAY_MILLISECONDS) {
    sessionStorage.setItem(constant.INACTIVITY_SIGN_OUT_STORAGE_KEY, "true");
  }
};

const useActivityRecording = (
  isSignOutWarningOpen: boolean,
  recordActivity: () => void,
) => {
  useEffect(() => {
    if (isSignOutWarningOpen) {
      return;
    }
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(
        eventName,
        recordActivity,
        ACTIVITY_LISTENER_OPTIONS,
      );
    }
    return () => {
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(
          eventName,
          recordActivity,
          ACTIVITY_LISTENER_OPTIONS,
        );
      }
    };
  }, [isSignOutWarningOpen, recordActivity]);
};

const takeSignOutNote = (): boolean => {
  const hasSignOutNote =
    sessionStorage.getItem(constant.INACTIVITY_SIGN_OUT_STORAGE_KEY) !== null;
  sessionStorage.removeItem(constant.INACTIVITY_SIGN_OUT_STORAGE_KEY);
  return hasSignOutNote;
};

const useSignOutAfterInactivity = () => {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const returnState = useReturnState();
  const { isUserAuthenticated, signOutWithTimeLimit } =
    useAuthenticationContext();
  const isSigningOutReference = useRef(false);
  const isNoticeDueReference = useRef(false);
  const hasReadSignOutNoteReference = useRef(false);

  useEffect(() => {
    if (!hasReadSignOutNoteReference.current) {
      hasReadSignOutNoteReference.current = true;
      isNoticeDueReference.current = takeSignOutNote() && !isUserAuthenticated;
    }
    if (isUserAuthenticated || !isNoticeDueReference.current) {
      return;
    }
    const isNoticeShown =
      pathname === routes.SIGN_IN &&
      hasRouteState(state, INACTIVITY_SIGN_OUT_STATE);
    if (isNoticeShown || pathname === routes.RESET_PASSWORD) {
      isNoticeDueReference.current = false;
      return;
    }
    void navigate(routes.SIGN_IN, {
      replace: true,
      state: {
        ...returnState,
        ...HEADING_FOCUS_STATE,
        ...INACTIVITY_SIGN_OUT_STATE,
      },
    });
  }, [isUserAuthenticated, navigate, pathname, returnState, state]);

  return useCallback(async () => {
    if (isSigningOutReference.current) {
      return;
    }
    isSigningOutReference.current = true;
    isNoticeDueReference.current = true;
    try {
      await signOutWithTimeLimit();
    } finally {
      isSigningOutReference.current = false;
    }
  }, [signOutWithTimeLimit]);
};

const startInactivityCheck = ({
  lastActivityReference,
  setIsSignOutWarningOpen,
  signOutAfterInactivity,
}: InactivityTimerParameters) => {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const readIdleMilliseconds = () => Date.now() - lastActivityReference.current;

  const checkInactivity = () => {
    clearTimeout(timeout);
    updateLastActivity(lastActivityReference);
    const idleMilliseconds = readIdleMilliseconds();
    if (idleMilliseconds >= SIGN_OUT_DELAY_MILLISECONDS) {
      setIsSignOutWarningOpen(false);
      void signOutAfterInactivity();
      return;
    }
    const isWarningDue = idleMilliseconds >= WARNING_DELAY_MILLISECONDS;
    setIsSignOutWarningOpen(isWarningDue);
    const nextCheckDelay = isWarningDue
      ? SIGN_OUT_DELAY_MILLISECONDS
      : WARNING_DELAY_MILLISECONDS;
    timeout = setTimeout(checkInactivity, nextCheckDelay - idleMilliseconds);
  };

  lastActivityReference.current = readLastActivity() ?? writeLastActivity();
  checkInactivity();
  return {
    checkInactivity,
    readIdleMilliseconds,
    stopInactivityCheck: () => clearTimeout(timeout),
  };
};

const useInactivityTimer = ({
  lastActivityReference,
  setIsSignOutWarningOpen,
  signOutAfterInactivity,
}: InactivityTimerParameters) => {
  const { isUserAuthenticated } = useAuthenticationContext();

  useEffect(() => {
    if (!isUserAuthenticated) {
      return;
    }
    const { checkInactivity, readIdleMilliseconds, stopInactivityCheck } =
      startInactivityCheck({
        lastActivityReference,
        setIsSignOutWarningOpen,
        signOutAfterInactivity,
      });
    const checkWhenShown = () => {
      if (document.visibilityState === "visible") {
        checkInactivity();
      }
    };
    const followOtherTabs = ({ key, newValue }: StorageEvent) => {
      if (key === constant.LAST_ACTIVITY_STORAGE_KEY) {
        checkInactivity();
      } else if (key === ACTIVE_LOGIN_STORAGE_KEY && newValue === null) {
        noteSignOutAfterInactivity(readIdleMilliseconds());
      }
    };

    window.addEventListener("storage", followOtherTabs);
    document.addEventListener("visibilitychange", checkWhenShown);
    return () => {
      stopInactivityCheck();
      window.removeEventListener("storage", followOtherTabs);
      document.removeEventListener("visibilitychange", checkWhenShown);
      setIsSignOutWarningOpen(false);
    };
  }, [
    isUserAuthenticated,
    lastActivityReference,
    setIsSignOutWarningOpen,
    signOutAfterInactivity,
  ]);
};

const useSignOutIfTimeRanOut = ({
  lastActivityReference,
  setIsSignOutWarningOpen,
  signOutAfterInactivity,
}: InactivityTimerParameters) => {
  const { isUserAuthenticated } = useAuthenticationContext();

  return useCallback((): boolean => {
    updateLastActivity(lastActivityReference);
    if (
      !isUserAuthenticated ||
      !hasSignOutTimePassed(lastActivityReference.current)
    ) {
      return false;
    }
    setIsSignOutWarningOpen(false);
    void signOutAfterInactivity();
    return true;
  }, [
    isUserAuthenticated,
    lastActivityReference,
    setIsSignOutWarningOpen,
    signOutAfterInactivity,
  ]);
};

export const InactivityProvider: FC<PropsWithChildren> = ({ children }) => {
  const [isSignOutWarningOpen, setIsSignOutWarningOpen] = useState(false);
  const lastActivityReference = useRef(0);
  const signOutAfterInactivity = useSignOutAfterInactivity();
  const signOutIfTimeRanOut = useSignOutIfTimeRanOut({
    lastActivityReference,
    setIsSignOutWarningOpen,
    signOutAfterInactivity,
  });
  const recordActivity = useCallback(() => {
    if (signOutIfTimeRanOut()) {
      return;
    }
    const millisecondsSinceRecorded =
      Date.now() - lastActivityReference.current;
    if (millisecondsSinceRecorded >= ACTIVITY_RECORDING_INTERVAL_MILLISECONDS) {
      lastActivityReference.current = writeLastActivity();
    }
  }, [signOutIfTimeRanOut]);

  useActivityRecording(isSignOutWarningOpen, recordActivity);
  useInactivityTimer({
    lastActivityReference,
    setIsSignOutWarningOpen,
    signOutAfterInactivity,
  });

  const staySignedIn = useCallback(() => {
    if (signOutIfTimeRanOut()) {
      return;
    }
    lastActivityReference.current = writeLastActivity();
    setIsSignOutWarningOpen(false);
  }, [signOutIfTimeRanOut]);

  const value = useMemo(
    () => ({ isSignOutWarningOpen, staySignedIn }),
    [isSignOutWarningOpen, staySignedIn],
  );

  return (
    <InactivityContext.Provider value={value}>
      {children}
    </InactivityContext.Provider>
  );
};
