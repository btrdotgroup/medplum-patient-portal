import { Block } from "baseui/block";
import type { FC } from "react";

import { BrandMark } from "../../components";
import constant from "../../constants";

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
    {constant.PORTAL_NAME}
  </Block>
);

export default SignInBrand;
