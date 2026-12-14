import { Block } from "baseui/block";
import { ParagraphXSmall } from "baseui/typography";
import type { FC } from "react";

const SyntheticDataNotice: FC = () => (
  <Block
    display="flex"
    justifyContent="center"
    backgroundColor="backgroundInversePrimary"
    paddingTop="scale200"
    paddingBottom="scale200"
    paddingLeft="scale600"
    paddingRight="scale600"
  >
    <ParagraphXSmall
      margin="0"
      color="contentInversePrimary"
      data-testid="synthetic-data-notice"
    >
      <strong>Prototype</strong> · Synthetic data
    </ParagraphXSmall>
  </Block>
);

export default SyntheticDataNotice;
