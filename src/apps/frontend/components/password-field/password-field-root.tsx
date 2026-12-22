import { StyledRoot } from "baseui/input";
import type { ComponentProps, FC } from "react";

const PasswordFieldRoot: FC<ComponentProps<typeof StyledRoot>> = (
  properties,
) => <StyledRoot {...properties} $hasIconTrailing={false} />;

export default PasswordFieldRoot;
