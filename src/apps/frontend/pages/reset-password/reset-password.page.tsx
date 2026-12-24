import type { FC } from "react";

import { AuthenticationPageLayout } from "../../components";
import { PASSWORD_RESET_LINK_PROBLEM } from "../../constants/password-reset";
import usePasswordResetLink from "./password-reset-link.hook";
import ResetPasswordCard from "./reset-password-card";
import UnusableLink from "./unusable-link";
import { UNUSABLE_LINK_TEXT } from "./unusable-link-text";

const { description, title } =
  UNUSABLE_LINK_TEXT[PASSWORD_RESET_LINK_PROBLEM.MISSING];

const ResetPassword: FC = () => {
  const passwordResetLink = usePasswordResetLink();

  return passwordResetLink ? (
    <ResetPasswordCard
      key={passwordResetLink.secret}
      passwordResetLink={passwordResetLink}
    />
  ) : (
    <AuthenticationPageLayout title={title}>
      <UnusableLink description={description} />
    </AuthenticationPageLayout>
  );
};

export default ResetPassword;
