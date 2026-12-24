import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type BaseSyntheticEvent } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import constant from "../../constants";
import { usePasswordResetContext } from "../../contexts";
import type {
  AsynchronousOperationError,
  RequestPasswordResetParameters,
} from "../../types";
import { describeFieldRefusal, describeOtherRefusals } from "../../utilities";

const EMAIL_FIELD = "email";

const forgotPasswordSchema = z.object({
  [EMAIL_FIELD]: z.email({ error: constant.EMAIL_VALIDATION_ERROR }),
}) satisfies z.ZodType<RequestPasswordResetParameters>;

const useForgotPasswordForm = () => {
  const { isResetRequestLoading, requestPasswordReset } =
    usePasswordResetContext();
  const inputReference = useRef<HTMLInputElement>(null);
  const [isRequestAnswered, setIsRequestAnswered] = useState(false);
  const { control, formState, handleSubmit, setError } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { [EMAIL_FIELD]: "" },
  });

  const focusEmail = () => inputReference.current?.focus();

  const showRefusal = (error: AsynchronousOperationError) => {
    const emailRefusal = describeFieldRefusal(error, EMAIL_FIELD);
    if (emailRefusal) {
      setError(EMAIL_FIELD, { message: emailRefusal });
      focusEmail();
    }
    const otherRefusals = describeOtherRefusals(error, [EMAIL_FIELD]);
    if (otherRefusals) {
      setError("root.forgotPassword", { message: otherRefusals });
    }
  };

  const submitResetRequest = (event: BaseSyntheticEvent) =>
    handleSubmit(async (values) => {
      try {
        await requestPasswordReset(values);
        setIsRequestAnswered(true);
      } catch (error) {
        showRefusal(error as AsynchronousOperationError);
      }
    }, focusEmail)(event);

  return {
    askForEmailAgain: () => setIsRequestAnswered(false),
    control,
    forgotPasswordError: formState.errors.root?.forgotPassword?.message,
    inputReference,
    isRequestAnswered,
    isResetRequestLoading,
    submitResetRequest,
  };
};

export type ForgotPasswordFormState = ReturnType<typeof useForgotPasswordForm>;

export default useForgotPasswordForm;
