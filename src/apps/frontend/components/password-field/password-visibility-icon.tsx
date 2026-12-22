import { Block, type BlockProps } from "baseui/block";
import { Hide, Show } from "baseui/icon";
import type { FC } from "react";

const CENTERED_VIEW_BOX = "-2 -2 24 24";

interface PasswordVisibilityIconProperties {
  isPasswordShown: boolean;
  size: string;
  spaceBefore: BlockProps["paddingLeft"];
  title: string;
}

const PasswordVisibilityIcon: FC<PasswordVisibilityIconProperties> = ({
  isPasswordShown,
  size,
  spaceBefore,
  title,
}) => {
  const VisibilityIcon = isPasswordShown ? Hide : Show;

  return (
    <Block as="span" display="flex" paddingLeft={spaceBefore}>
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
