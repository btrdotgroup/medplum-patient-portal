import { Block } from "baseui/block";
import { Hide, Show } from "baseui/icon";
import type { FC } from "react";

const CENTERED_VIEW_BOX = "-2 -2 24 24";

const SPACE_BY_FIELD_SIZE = {
  compact: { left: "scale100", right: "0" },
  default: { left: "scale100", right: "scale100" },
} as const;

interface PasswordVisibilityIconProperties {
  fieldSize: keyof typeof SPACE_BY_FIELD_SIZE;
  isPasswordShown: boolean;
  size: string;
  title: string;
}

const PasswordVisibilityIcon: FC<PasswordVisibilityIconProperties> = ({
  fieldSize,
  isPasswordShown,
  size,
  title,
}) => {
  const { left, right } = SPACE_BY_FIELD_SIZE[fieldSize];
  const VisibilityIcon = isPasswordShown ? Hide : Show;

  return (
    <Block
      as="span"
      display="flex"
      paddingLeft={left}
      paddingRight={right}
      data-testid="password-visibility-space"
    >
      <VisibilityIcon
        size={size}
        title={title}
        viewBox={CENTERED_VIEW_BOX}
        data-testid="password-visibility-icon"
      />
    </Block>
  );
};

export default PasswordVisibilityIcon;
