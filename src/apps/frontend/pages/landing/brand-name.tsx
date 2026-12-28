import { Block } from "baseui/block";
import type { FC } from "react";

import { BrandMark } from "../../components";
import constant from "../../constants";

export const BrandName: FC<{ isSmall?: boolean }> = ({ isSmall = false }) => (
  <Block
    as="span"
    display="grid"
    gridAutoFlow="column"
    alignItems="center"
    gridColumnGap="landingSpace10"
    font={isSmall ? "landingBrandSmall" : "landingBrand"}
    color="contentPrimary"
    whiteSpace="nowrap"
  >
    <BrandMark size="scale850" />
    <span>{constant.PORTAL_NAME}</span>
  </Block>
);
