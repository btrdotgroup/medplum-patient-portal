import { SIZE, type InputOverrides } from "baseui/input";
import type { ComponentProps } from "react";

import PasswordFieldRoot from "./password-field-root";
import PasswordVisibilityIcon from "./password-visibility-icon";

const createPasswordOverrides = (
  fieldSize: ComponentProps<typeof PasswordVisibilityIcon>["fieldSize"],
): InputOverrides => ({
  Root: {
    component: PasswordFieldRoot,
    props: { "data-testid": "password-field" },
  },
  Input: { props: { "data-testid": "password" } },
  MaskToggleButton: {
    props: { $size: SIZE.default, "data-testid": "password-visibility" },
  },
  MaskToggleShowIcon: {
    component: PasswordVisibilityIcon,
    props: { fieldSize, isPasswordShown: false },
  },
  MaskToggleHideIcon: {
    component: PasswordVisibilityIcon,
    props: { fieldSize, isPasswordShown: true },
  },
});

export default createPasswordOverrides;
