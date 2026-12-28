import { useMedplumContext } from "@medplum/react-hooks";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FC,
  type PropsWithChildren,
} from "react";

import constant from "../constants";
import { RESOURCE_TYPE } from "../constants/fhir";
import { AuthenticationContext } from "../contexts";
import { useAsynchronous } from "../hooks";
import { AuthenticationService } from "../services";
import { AsynchronousOperationError, type Nullable } from "../types";
import { replaceStorageItem } from "../utilities";

const PAGE_OPENED_AFRESH: NavigationTimingType = "navigate";

const isPageOpenedAfresh = (): boolean => {
  const [navigation] = performance.getEntriesByType("navigation") as (
    PerformanceNavigationTiming | undefined
  )[];
  return navigation?.type === PAGE_OPENED_AFRESH;
};

const useSessionRestore = (
  authenticationService: AuthenticationService,
  isSessionLoading: boolean,
) => {
  const [isSessionRestoring, setIsSessionRestoring] =
    useState(isSessionLoading);
  const [sessionRestoreError, setSessionRestoreError] =
    useState<Nullable<AsynchronousOperationError>>(null);

  useEffect(() => {
    const finishSessionRestore = async () => {
      try {
        await authenticationService.restoreSession();
        setIsSessionRestoring(false);
      } catch (error) {
        setSessionRestoreError(
          AsynchronousOperationError.fromUnknown(
            error,
            constant.DEFAULT_ERROR_MESSAGE,
          ),
        );
      }
    };
    void finishSessionRestore();
  }, [authenticationService]);

  if (sessionRestoreError) {
    throw sessionRestoreError;
  }
  return isSessionRestoring;
};

const useLastPatientIdentifier = (patientIdentifier: string | undefined) => {
  const [lastPatientIdentifier, setLastPatientIdentifier] = useState(() =>
    isPageOpenedAfresh()
      ? patientIdentifier
      : (patientIdentifier ??
        sessionStorage.getItem(constant.LAST_PATIENT_STORAGE_KEY) ??
        undefined),
  );
  if (patientIdentifier && patientIdentifier !== lastPatientIdentifier) {
    setLastPatientIdentifier(patientIdentifier);
  }

  useEffect(() => {
    if (lastPatientIdentifier) {
      replaceStorageItem(
        sessionStorage,
        constant.LAST_PATIENT_STORAGE_KEY,
        lastPatientIdentifier,
      );
    } else {
      sessionStorage.removeItem(constant.LAST_PATIENT_STORAGE_KEY);
    }
  }, [lastPatientIdentifier]);

  return lastPatientIdentifier;
};

const useLastRecordIdentifier = () => {
  const [lastRecordIdentifier, setLastRecordIdentifier] = useState(
    () => sessionStorage.getItem(constant.LAST_RECORD_STORAGE_KEY) ?? undefined,
  );
  const rememberLastRecordIdentifier = useCallback(
    (recordIdentifier: string) => {
      replaceStorageItem(
        sessionStorage,
        constant.LAST_RECORD_STORAGE_KEY,
        recordIdentifier,
      );
      setLastRecordIdentifier(recordIdentifier);
    },
    [],
  );
  return { lastRecordIdentifier, rememberLastRecordIdentifier };
};

const usePatientSignOut = (
  authenticationService: AuthenticationService,
  lastPatientIdentifier: string | undefined,
) => {
  const isPatientSignOutRecorded = useSyncExternalStore(
    authenticationService.watchPatientSignOut,
    authenticationService.isPatientSignOutRecorded,
  );
  const { asynchronousCallback: signOut, isLoading: isSignOutLoading } =
    useAsynchronous(authenticationService.signOut);

  return {
    hasPatientSignedOut:
      isPatientSignOutRecorded && lastPatientIdentifier !== undefined,
    isSignOutLoading,
    signOut,
  };
};

const useSessionEnd = (
  authenticationService: AuthenticationService,
  isUserAuthenticated: boolean,
) => {
  const [wasUserAuthenticated, setWasUserAuthenticated] =
    useState(isUserAuthenticated);
  const [isFocusLeftToCaller, setIsFocusLeftToCaller] = useState(false);
  const [isSessionEndFocusDue, setIsSessionEndFocusDue] = useState(false);
  if (wasUserAuthenticated !== isUserAuthenticated) {
    setWasUserAuthenticated(isUserAuthenticated);
    setIsSessionEndFocusDue(wasUserAuthenticated && !isFocusLeftToCaller);
    setIsFocusLeftToCaller(false);
  }

  const finishSessionEndFocus = useCallback(
    () => setIsSessionEndFocusDue(false),
    [],
  );
  const { asynchronousCallback: endSession } = useAsynchronous(
    authenticationService.signOutWithTimeLimit,
  );
  const signOutWithTimeLimit = useCallback(() => {
    setIsFocusLeftToCaller(true);
    return endSession();
  }, [endSession]);

  return useMemo(
    () => ({
      finishSessionEndFocus,
      isSessionEndFocusDue,
      signOutWithTimeLimit,
    }),
    [finishSessionEndFocus, isSessionEndFocusDue, signOutWithTimeLimit],
  );
};

const useSignUp = (authenticationService: AuthenticationService) => {
  const { cancelRecaptchaProof, isRecaptchaInPage, loadRecaptcha } =
    authenticationService;
  const { asynchronousCallback: signUp, isLoading: isSignUpLoading } =
    useAsynchronous(authenticationService.signUp);

  return useMemo(
    () => ({
      cancelRecaptchaProof,
      isRecaptchaInPage,
      isSignUpLoading,
      loadRecaptcha,
      signUp,
    }),
    [
      cancelRecaptchaProof,
      isRecaptchaInPage,
      isSignUpLoading,
      loadRecaptcha,
      signUp,
    ],
  );
};

export const AuthenticationProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum, profile, loading } = useMedplumContext();
  const authenticationService = useMemo(
    () => new AuthenticationService(medplum),
    [medplum],
  );
  const isSessionRestoring = useSessionRestore(authenticationService, loading);

  const { asynchronousCallback: signIn, isLoading: isSignInLoading } =
    useAsynchronous(authenticationService.signIn);

  const isUserAuthenticated = profile?.resourceType === RESOURCE_TYPE.PATIENT;
  const lastPatientIdentifier = useLastPatientIdentifier(
    isUserAuthenticated ? profile.id : undefined,
  );
  const { lastRecordIdentifier, rememberLastRecordIdentifier } =
    useLastRecordIdentifier();
  const { hasPatientSignedOut, isSignOutLoading, signOut } = usePatientSignOut(
    authenticationService,
    lastPatientIdentifier,
  );

  const signUpAccess = useSignUp(authenticationService);
  const sessionEnd = useSessionEnd(authenticationService, isUserAuthenticated);

  const value = useMemo(
    () => ({
      ...sessionEnd,
      ...signUpAccess,
      hasPatientSignedOut,
      isSessionRestoring,
      isSignInLoading,
      isSignOutLoading,
      isUserAuthenticated,
      lastPatientIdentifier,
      lastRecordIdentifier,
      rememberLastRecordIdentifier,
      signIn,
      signOut,
    }),
    [
      hasPatientSignedOut,
      isSessionRestoring,
      isSignInLoading,
      isSignOutLoading,
      isUserAuthenticated,
      lastPatientIdentifier,
      lastRecordIdentifier,
      rememberLastRecordIdentifier,
      sessionEnd,
      signIn,
      signOut,
      signUpAccess,
    ],
  );

  return (
    <AuthenticationContext.Provider value={value}>
      {children}
    </AuthenticationContext.Provider>
  );
};
