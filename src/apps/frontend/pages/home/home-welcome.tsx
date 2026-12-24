import { Block } from "baseui/block";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

interface HomeWelcomeProperties {
  givenName: string;
}

const HomeWelcome: FC<HomeWelcomeProperties> = ({ givenName }) => (
  <Block
    as="section"
    aria-labelledby="home-welcome-heading"
    marginBottom="scale900"
    data-testid="home-welcome"
  >
    <HeadingSmall
      as="h2"
      id="home-welcome-heading"
      marginTop="0"
      marginBottom="scale300"
      data-testid="home-welcome-heading"
    >
      Your account is ready
    </HeadingSmall>
    <ParagraphSmall
      margin="0"
      color="contentSecondary"
      data-testid="home-welcome-text"
    >
      {givenName ? `Welcome, ${givenName}.` : "Welcome."} Your records appear
      here as the clinics and hospitals you visit are connected. Each record
      names its source.
    </ParagraphSmall>
  </Block>
);

export default HomeWelcome;
