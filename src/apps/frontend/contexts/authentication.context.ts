import type { ProfileResource } from "@medplum/core";
import { createContext, useContext } from "react";

import type { Nullable, SignUpParameters } from "../types";

type AuthenticationContextType = {
  cancelRecaptchaProof: () => void;
  finishSessionEndFocus: () => void;
  hasPatientSignedOut: boolean;
  isRecaptchaInPage: () => boolean;
  isSessionEndFocusDue: boolean;
  isSessionRestoring: boolean;
  isSignInLoading: boolean;
  isSignOutLoading: boolean;
  isSignUpLoading: boolean;
  isUserAuthenticated: boolean;
  lastPatientIdentifier: string | undefined;
  lastRecordIdentifier: string | undefined;
  loadRecaptcha: () => void;
  rememberLastRecordIdentifier: (recordIdentifier: string) => void;
  signIn: (
    email: string,
    password: string,
  ) => Promise<Nullable<ProfileResource>>;
  signOut: () => Promise<Nullable<void>>;
  signOutWithTimeLimit: () => Promise<Nullable<void>>;
  signUp: (parameters: SignUpParameters) => Promise<Nullable<ProfileResource>>;
};

export const AuthenticationContext =
  createContext<Nullable<AuthenticationContextType>>(null);

export const useAuthenticationContext = (): AuthenticationContextType => {
  const authenticationContext = useContext(AuthenticationContext);
  if (!authenticationContext) {
    throw new Error(
      "useAuthenticationContext must be used inside AuthenticationProvider",
    );
  }
  return authenticationContext;
};
