import type { BaseSyntheticEvent } from "react";

import { useDemoSignIn } from "../../hooks";
import type { DemoPatient } from "../../types";
import useSignInForm from "./sign-in-form.hook";

const useSignIn = () => {
  const signInForm = useSignInForm();
  const demoSignIn = useDemoSignIn();

  const submitSignIn = (event?: BaseSyntheticEvent) => {
    demoSignIn.clearSignInError();
    return signInForm.submitSignIn(event);
  };

  const signInAsDemoPatient = (patient: DemoPatient) => {
    signInForm.clearErrors();
    return demoSignIn.signInAsDemoPatient(patient);
  };

  return {
    signInForm: { ...signInForm, submitSignIn },
    demoSignIn: { ...demoSignIn, signInAsDemoPatient },
  };
};

export type SignInFormState = ReturnType<typeof useSignIn>["signInForm"];
export type DemoSignInState = ReturnType<typeof useSignIn>["demoSignIn"];

export default useSignIn;
