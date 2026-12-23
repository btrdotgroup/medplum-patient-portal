import { createContext, useContext } from "react";

import type {
  Nullable,
  RequestPasswordResetParameters,
  ResetPasswordParameters,
} from "../types";

type PasswordResetContextType = {
  isPasswordResetLoading: boolean;
  isResetRequestLoading: boolean;
  requestPasswordReset: (
    parameters: RequestPasswordResetParameters,
  ) => Promise<Nullable<void>>;
  resetPassword: (
    parameters: ResetPasswordParameters,
  ) => Promise<Nullable<void>>;
};

export const PasswordResetContext =
  createContext<Nullable<PasswordResetContextType>>(null);

export const usePasswordResetContext = (): PasswordResetContextType => {
  const passwordResetContext = useContext(PasswordResetContext);
  if (!passwordResetContext) {
    throw new Error(
      "usePasswordResetContext must be used inside PasswordResetProvider",
    );
  }
  return passwordResetContext;
};
