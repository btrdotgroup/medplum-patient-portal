import { useMedplumContext } from "@medplum/react-hooks";
import { useEffect, useMemo, type FC, type PropsWithChildren } from "react";

import { PasswordResetContext } from "../contexts";
import { useAsynchronous } from "../hooks";
import { PasswordResetService } from "../services";

export const PasswordResetProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const passwordResetService = useMemo(
    () => new PasswordResetService(medplum),
    [medplum],
  );
  useEffect(
    () => passwordResetService.cancelRecaptchaProof,
    [passwordResetService],
  );

  const {
    asynchronousCallback: requestPasswordReset,
    isLoading: isResetRequestLoading,
  } = useAsynchronous(passwordResetService.requestPasswordReset);
  const {
    asynchronousCallback: resetPassword,
    isLoading: isPasswordResetLoading,
  } = useAsynchronous(passwordResetService.resetPassword);

  const value = useMemo(
    () => ({
      isPasswordResetLoading,
      isResetRequestLoading,
      requestPasswordReset,
      resetPassword,
    }),
    [
      isPasswordResetLoading,
      isResetRequestLoading,
      requestPasswordReset,
      resetPassword,
    ],
  );

  return (
    <PasswordResetContext.Provider value={value}>
      {children}
    </PasswordResetContext.Provider>
  );
};
