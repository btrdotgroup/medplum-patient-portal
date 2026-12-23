import { ParagraphXSmall } from "baseui/typography";
import { useEffect, type FC } from "react";

import { configuration } from "../../configuration";
import { useAuthenticationContext } from "../../contexts";

const Recaptcha: FC = () => {
  const { cancelRecaptchaProof, loadRecaptcha } = useAuthenticationContext();

  useEffect(() => {
    loadRecaptcha();
    return cancelRecaptchaProof;
  }, [cancelRecaptchaProof, loadRecaptcha]);

  return configuration.recaptchaSiteKey ? (
    <ParagraphXSmall
      marginTop="scale600"
      marginBottom="0"
      color="contentSecondary"
      data-testid="recaptcha-notice"
    >
      This site is protected by reCAPTCHA.
    </ParagraphXSmall>
  ) : null;
};

export default Recaptcha;
