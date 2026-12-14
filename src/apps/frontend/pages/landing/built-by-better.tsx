import { Block } from "baseui/block";
import { StyledLink } from "baseui/link";
import type { FC } from "react";

import { BETTER_ADDRESS } from "./landing-content";

const BuiltByBetter: FC = () => (
  <Block
    as="p"
    font="landingSmaller"
    color="contentSecondary"
    margin="0"
    data-testid="landing-built-by-better"
  >
    Built by{" "}
    <StyledLink
      href={BETTER_ADDRESS}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="landing-better-link"
    >
      Better
      <span className="visually-hidden">, opens in a new tab</span>
    </StyledLink>
  </Block>
);

export default BuiltByBetter;
