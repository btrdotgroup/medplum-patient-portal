import { Button, KIND, SIZE } from "baseui/button";
import { ArrowLeft } from "baseui/icon";
import type { FC } from "react";

import { RouterLink } from "../../components";
import routes from "../../constants/routes";

const BackToFirstPage: FC = () => (
  <Button
    href={routes.HOME}
    kind={KIND.tertiary}
    size={SIZE.mini}
    aria-label="Back to the first page"
    startEnhancer={<ArrowLeft size="scale600" title="" aria-hidden="true" />}
    overrides={{
      BaseButton: {
        props: { $as: RouterLink, "data-testid": "sign-in-back" },
      },
    }}
  >
    Back
  </Button>
);

export default BackToFirstPage;
