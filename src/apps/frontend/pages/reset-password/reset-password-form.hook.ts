import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type BaseSyntheticEvent } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import constant from "../../constants";
import type { PasswordResetLinkProblem } from "../../constants/password-reset";
import { usePasswordResetContext } from "../../contexts";
import {
  UnusableResetLinkError,
  type AsynchronousOperationError,
  type PasswordResetLink,
} from "../../types";
import { describeFieldRefusal, describeOtherRefusals } from "../../utilities";

const PASSWORD_FIELD = "password";

const resetPasswordSchema = z.object({
  [PASSWORD_FIELD]: z
    .string()
    .min(1, { error: constant.NEW_PASSWORD_VALIDATION_ERROR }),
});

const useResetPasswordForm = (passwordResetLink: PasswordResetLink) => {
  const { isPasswordResetLoading, resetPassword } = usePasswordResetContext();
  const inputReference = useRef<HTMLInputElement>(null);
  const [isPasswordChanged, setIsPasswordChanged] = useState(false);
  const [linkProblem, setLinkProblem] = useState<PasswordResetLinkProblem>();
  const { control, formState, handleSubmit, setError } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { [PASSWORD_FIELD]: "" },
  });

  const focusPassword = () => inputReference.current?.focus();

  const showRefusal = (error: AsynchronousOperationError) => {
    if (error instanceof UnusableResetLinkError) {
      setLinkProblem(error.problem);
      return;
    }
    const passwordRefusal = describeFieldRefusal(error, PASSWORD_FIELD);
    if (passwordRefusal) {
      setError(PASSWORD_FIELD, { message: passwordRefusal });
      focusPassword();
    }
    const otherRefusals = describeOtherRefusals(error, [PASSWORD_FIELD]);
    if (otherRefusals) {
      setError("root.resetPassword", { message: otherRefusals });
    }
  };

  const submitNewPassword = (event: BaseSyntheticEvent) =>
    handleSubmit(async ({ password }) => {
      try {
        await resetPassword({ password, passwordResetLink });
        setIsPasswordChanged(true);
      } catch (error) {
        showRefusal(error as AsynchronousOperationError);
      }
    }, focusPassword)(event);

  return {
    control,
    inputReference,
    isPasswordChanged,
    isPasswordResetLoading,
    linkProblem,
    resetPasswordError: formState.errors.root?.resetPassword?.message,
    submitNewPassword,
  };
};

export type ResetPasswordFormState = ReturnType<typeof useResetPasswordForm>;

export default useResetPasswordForm;
