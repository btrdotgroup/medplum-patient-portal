import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { Input } from "baseui/input";
import { ParagraphSmall } from "baseui/typography";
import { useId, type FC } from "react";
import { Controller } from "react-hook-form";

import { Recaptcha, RouterLink } from "../../components";
import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";
import type { ForgotPasswordFormState } from "./forgot-password-form.hook";

type ForgotPasswordFormProperties = Pick<
  ForgotPasswordFormState,
  | "control"
  | "forgotPasswordError"
  | "inputReference"
  | "isResetRequestLoading"
  | "submitResetRequest"
>;

const ForgotPasswordForm: FC<ForgotPasswordFormProperties> = ({
  control,
  forgotPasswordError,
  inputReference,
  isResetRequestLoading,
  submitResetRequest,
}) => {
  const emailIdentifier = useId();

  return (
    <form onSubmit={submitResetRequest} noValidate>
      {forgotPasswordError && (
        <Block role="alert" data-testid="forgot-password-error">
          <Banner
            kind={BANNER_KIND.negative}
            overrides={{
              Root: { props: { "aria-label": "Password reset error" } },
            }}
          >
            {forgotPasswordError}
          </Banner>
        </Block>
      )}
      <ParagraphSmall marginTop="0">
        Enter your email, and we will send you a link to choose a new password.
      </ParagraphSmall>
      <Controller
        name="email"
        control={control}
        render={({ field, fieldState }) => (
          <FormControl
            label="Email"
            htmlFor={emailIdentifier}
            caption={fieldState.error?.message}
            error={Boolean(fieldState.error)}
            overrides={{ Caption: { props: { "data-testid": "email-error" } } }}
          >
            <Input
              id={emailIdentifier}
              name={field.name}
              type="email"
              autoComplete="email"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              inputRef={inputReference}
              required
              readOnly={isResetRequestLoading}
              overrides={{ Input: { props: { "data-testid": "email" } } }}
            />
          </FormControl>
        )}
      />
      <Button
        type="submit"
        kind={BUTTON_KIND.primary}
        size={SIZE.compact}
        isLoading={isResetRequestLoading}
        data-testid="send-link"
      >
        Send link
      </Button>
      <Recaptcha />
      <Block display="flex" flexWrap alignItems="center" marginTop="scale600">
        <ParagraphSmall margin="0">Remember your password?</ParagraphSmall>
        <Button
          href={routes.SIGN_IN}
          kind={BUTTON_KIND.tertiary}
          size={SIZE.compact}
          overrides={{
            BaseButton: {
              props: { $as: RouterLink, state: HEADING_FOCUS_STATE },
            },
          }}
          data-testid="sign-in-link"
        >
          Sign in
        </Button>
      </Block>
    </form>
  );
};

export default ForgotPasswordForm;
