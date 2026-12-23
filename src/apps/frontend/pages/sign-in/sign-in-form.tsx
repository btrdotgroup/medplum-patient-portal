import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { Button, KIND as BUTTON_KIND, SIZE, WIDTH_TYPE } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { Input } from "baseui/input";
import { StyledLink } from "baseui/link";
import { ParagraphSmall } from "baseui/typography";
import { useId, type FC } from "react";
import { Controller } from "react-hook-form";

import { createPasswordOverrides, RouterLink } from "../../components";
import { configuration } from "../../configuration";
import routes, { HEADING_FOCUS_STATE } from "../../constants/routes";
import type { SignInFormState } from "./sign-in.hook";

const PASSWORD_OVERRIDES = createPasswordOverrides(SIZE.compact);

interface SignInFormProperties {
  signInForm: SignInFormState;
}

const SignInForm: FC<SignInFormProperties> = ({
  signInForm: { control, isSignInLoading, signInError, submitSignIn },
}) => {
  const emailIdentifier = useId();
  const passwordIdentifier = useId();

  return (
    <form onSubmit={submitSignIn} noValidate>
      {signInError && (
        <Block role="alert" data-testid="sign-in-error">
          <Banner
            kind={BANNER_KIND.negative}
            overrides={{ Root: { props: { "aria-label": "Sign-in error" } } }}
          >
            {signInError}
          </Banner>
        </Block>
      )}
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
              disabled={isSignInLoading}
              size={SIZE.compact}
              overrides={{ Input: { props: { "data-testid": "email" } } }}
            />
          </FormControl>
        )}
      />
      <Controller
        name="password"
        control={control}
        render={({ field, fieldState }) => (
          <FormControl
            label="Password"
            htmlFor={passwordIdentifier}
            caption={fieldState.error?.message}
            error={Boolean(fieldState.error)}
            overrides={{
              Caption: { props: { "data-testid": "password-error" } },
            }}
          >
            <Input
              id={passwordIdentifier}
              name={field.name}
              type="password"
              autoComplete="current-password"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              disabled={isSignInLoading}
              size={SIZE.compact}
              overrides={PASSWORD_OVERRIDES}
            />
          </FormControl>
        )}
      />
      <Button
        type="submit"
        kind={BUTTON_KIND.primary}
        size={SIZE.compact}
        widthType={WIDTH_TYPE.fill}
        isLoading={isSignInLoading}
        data-testid="sign-in"
      >
        Sign in
      </Button>
      {configuration.isPasswordResetEnabled && (
        <ParagraphSmall marginTop="scale600" marginBottom="0">
          <StyledLink
            $as={RouterLink}
            href={routes.FORGOT_PASSWORD}
            state={HEADING_FOCUS_STATE}
            data-testid="forgot-password-link"
          >
            Forgot your password?
          </StyledLink>
        </ParagraphSmall>
      )}
      {configuration.isSignUpEnabled && (
        <Block display="flex" flexWrap alignItems="center" marginTop="scale600">
          <ParagraphSmall margin="0">Don't have an account?</ParagraphSmall>
          <Button
            href={routes.SIGN_UP}
            kind={BUTTON_KIND.tertiary}
            size={SIZE.compact}
            overrides={{ BaseButton: { props: { $as: RouterLink } } }}
            data-testid="create-account-link"
          >
            Create your account
          </Button>
        </Block>
      )}
    </form>
  );
};

export default SignInForm;
