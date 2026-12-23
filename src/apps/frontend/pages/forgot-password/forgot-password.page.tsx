import type { FC } from "react";

import { AuthenticationPageLayout } from "../../components";
import ForgotPasswordAnswer from "./forgot-password-answer";
import ForgotPasswordForm from "./forgot-password-form";
import useForgotPasswordForm from "./forgot-password-form.hook";

const ForgotPassword: FC = () => {
  const { askForEmailAgain, isRequestAnswered, ...forgotPasswordForm } =
    useForgotPasswordForm();

  return (
    <AuthenticationPageLayout
      title={isRequestAnswered ? "Check your email" : "Reset your password"}
    >
      {isRequestAnswered ? (
        <ForgotPasswordAnswer onAskAgain={askForEmailAgain} />
      ) : (
        <ForgotPasswordForm {...forgotPasswordForm} />
      )}
    </AuthenticationPageLayout>
  );
};

export default ForgotPassword;
