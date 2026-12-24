import { Banner, KIND as BANNER_KIND } from "baseui/banner";
import { Block } from "baseui/block";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import { FormControl } from "baseui/form-control";
import { Input } from "baseui/input";
import { useId, type FC } from "react";
import { Controller } from "react-hook-form";

import { createPasswordOverrides } from "../../components";
import type { ResetPasswordFormState } from "./reset-password-form.hook";

const PASSWORD_OVERRIDES = createPasswordOverrides(SIZE.default);

type ResetPasswordFormProperties = Pick<
  ResetPasswordFormState,
  | "control"
  | "inputReference"
  | "isPasswordResetLoading"
  | "resetPasswordError"
  | "submitNewPassword"
>;

const ResetPasswordForm: FC<ResetPasswordFormProperties> = ({
  control,
  inputReference,
  isPasswordResetLoading,
  resetPasswordError,
  submitNewPassword,
}) => {
  const passwordIdentifier = useId();

  return (
    <form onSubmit={submitNewPassword} noValidate>
      {resetPasswordError && (
        <Block role="alert" data-testid="reset-password-error">
          <Banner
            kind={BANNER_KIND.negative}
            overrides={{
              Root: { props: { "aria-label": "New password error" } },
            }}
          >
            {resetPasswordError}
          </Banner>
        </Block>
      )}
      <Controller
        name="password"
        control={control}
        render={({ field, fieldState }) => (
          <FormControl
            label="New password"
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
              autoComplete="new-password"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              inputRef={inputReference}
              required
              readOnly={isPasswordResetLoading}
              overrides={PASSWORD_OVERRIDES}
            />
          </FormControl>
        )}
      />
      <Button
        type="submit"
        kind={BUTTON_KIND.primary}
        size={SIZE.compact}
        isLoading={isPasswordResetLoading}
        data-testid="save-password"
      >
        Save password
      </Button>
    </form>
  );
};

export default ResetPasswordForm;
