import { Block } from "baseui/block";
import type { FC } from "react";

import { BrandMark } from "../../components";

const SignInBrand: FC = () => (
  <Block
    display="flex"
    alignItems="center"
    gridGap="scale300"
    font="LabelMedium"
    color="contentPrimary"
    data-testid="sign-in-brand"
  >
    <BrandMark size="scale700" />
    Patient portal
  </Block>
);

export default SignInBrand;
