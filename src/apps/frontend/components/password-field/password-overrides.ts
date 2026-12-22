import { Block } from "baseui/block";
import { SIZE, type InputOverrides } from "baseui/input";

import PasswordFieldRoot from "./password-field-root";
import PasswordVisibilityIcon from "./password-visibility-icon";

const EYE_BUTTON_BY_FIELD_SIZE = {
  compact: {
    buttonSize: SIZE.large,
    spaceBeforeIcon: "scale300",
    spaceAfterButton: "scale0",
  },
  default: {
    buttonSize: SIZE.default,
    spaceBeforeIcon: "0",
    spaceAfterButton: "scale100",
  },
} as const;

const createPasswordOverrides = (
  fieldSize: keyof typeof EYE_BUTTON_BY_FIELD_SIZE,
): InputOverrides => {
  const { buttonSize, spaceBeforeIcon, spaceAfterButton } =
    EYE_BUTTON_BY_FIELD_SIZE[fieldSize];

  return {
    Root: {
      component: PasswordFieldRoot,
      props: { "data-testid": "password-field" },
    },
    Input: { props: { "data-testid": "password" } },
    MaskToggleButton: {
      props: { $size: buttonSize, "data-testid": "password-visibility" },
    },
    MaskToggleShowIcon: {
      component: PasswordVisibilityIcon,
      props: { isPasswordShown: false, spaceBefore: spaceBeforeIcon },
    },
    MaskToggleHideIcon: {
      component: PasswordVisibilityIcon,
      props: { isPasswordShown: true, spaceBefore: spaceBeforeIcon },
    },
    After: {
      component: Block,
      props: {
        paddingRight: spaceAfterButton,
        "data-testid": "space-after-password-visibility",
      },
    },
  };
};

export default createPasswordOverrides;
