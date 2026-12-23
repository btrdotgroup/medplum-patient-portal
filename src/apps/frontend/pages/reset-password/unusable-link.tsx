import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { useAuthenticationContext } from "../../contexts";
import SignedInLinkButtons from "./signed-in-link-buttons";
import SignedOutLinkButtons from "./signed-out-link-buttons";

interface UnusableLinkProperties {
  description: string;
}

const UnusableLink: FC<UnusableLinkProperties> = ({ description }) => {
  const { isUserAuthenticated } = useAuthenticationContext();

  return (
    <>
      <ParagraphSmall marginTop="0" data-testid="unusable-link">
        {description}
      </ParagraphSmall>
      <Block display="flex" flexWrap gridGap="scale300">
        {isUserAuthenticated ? (
          <SignedInLinkButtons />
        ) : (
          <SignedOutLinkButtons />
        )}
      </Block>
    </>
  );
};

export default UnusableLink;
