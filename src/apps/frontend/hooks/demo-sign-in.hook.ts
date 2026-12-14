import { useState } from "react";

import { useAuthenticationContext } from "../contexts";
import type {
  AsynchronousOperationError,
  DemoPatient,
  Nullable,
} from "../types";

const useDemoSignIn = () => {
  const { isSignInLoading, signIn } = useAuthenticationContext();
  const [chosenPatient, setChosenPatient] =
    useState<Nullable<DemoPatient>>(null);
  const [signingInPatient, setSigningInPatient] =
    useState<Nullable<DemoPatient>>(null);
  const [signInError, setSignInError] = useState<Nullable<string>>(null);

  const signInAsDemoPatient = async (patient: DemoPatient) => {
    if (isSignInLoading) {
      return;
    }
    setChosenPatient(patient);
    setSigningInPatient(patient);
    setSignInError(null);
    try {
      await signIn(patient.email, patient.password);
    } catch (error) {
      setSignInError((error as AsynchronousOperationError).message);
    } finally {
      setSigningInPatient(null);
    }
  };

  const clearSignInError = () => setSignInError(null);

  return {
    chosenPatient,
    clearSignInError,
    isSignInLoading,
    signInAsDemoPatient,
    signInError,
    signingInPatient,
  };
};

export default useDemoSignIn;
