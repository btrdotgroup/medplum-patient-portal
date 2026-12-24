import type { FC } from "react";

import { AuthenticationPageLayout } from "../../components";
import type { PasswordResetLink } from "../../types";
import PasswordChanged from "./password-changed";
import ResetPasswordForm from "./reset-password-form";
import useResetPasswordForm from "./reset-password-form.hook";
import UnusableLink from "./unusable-link";
import { UNUSABLE_LINK_TEXT } from "./unusable-link-text";

interface ResetPasswordCardProperties {
  passwordResetLink: PasswordResetLink;
}

const ResetPasswordCard: FC<ResetPasswordCardProperties> = ({
  passwordResetLink,
}) => {
  const { isPasswordChanged, linkProblem, ...resetPasswordForm } =
    useResetPasswordForm(passwordResetLink);

  if (isPasswordChanged) {
    return (
      <AuthenticationPageLayout title="Your password is changed">
        <PasswordChanged />
      </AuthenticationPageLayout>
    );
  }
  if (linkProblem) {
    const { description, title } = UNUSABLE_LINK_TEXT[linkProblem];
    return (
      <AuthenticationPageLayout title={title}>
        <UnusableLink description={description} />
      </AuthenticationPageLayout>
    );
  }
  return (
    <AuthenticationPageLayout title="Choose a new password">
      <ResetPasswordForm {...resetPasswordForm} />
    </AuthenticationPageLayout>
  );
};

export default ResetPasswordCard;
