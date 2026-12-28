import { Block } from "baseui/block";
import { HeadingMedium, ParagraphSmall } from "baseui/typography";

import { useHeadingFocus, usePageTitle } from "../../hooks";

const TITLE = "Page not found";

export default function NotFound() {
  const headingReference = useHeadingFocus();
  usePageTitle(TITLE);

  return (
    <Block display="grid" gridGap="scale300" data-testid="not-found">
      <HeadingMedium
        ref={headingReference}
        tabIndex={-1}
        as="h1"
        margin="0"
        data-testid="not-found-title"
      >
        {TITLE}
      </HeadingMedium>
      <ParagraphSmall margin="0" color="contentSecondary">
        The page you are looking for does not exist.
      </ParagraphSmall>
    </Block>
  );
}
