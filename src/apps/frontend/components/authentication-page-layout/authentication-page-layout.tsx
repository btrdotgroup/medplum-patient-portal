import { Block } from "baseui/block";
import { Card } from "baseui/card";
import { StyledLink } from "baseui/link";
import { HeadingMedium, LabelLarge } from "baseui/typography";
import { useEffect, useRef, type FC, type PropsWithChildren } from "react";

import constant from "../../constants";
import routes from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { useHeadingFocus, usePageTitle } from "../../hooks";
import RouterLink from "../router-link/router-link";

interface AuthenticationPageLayoutProperties {
  title: string;
}

const AuthenticationPageTitle: FC<AuthenticationPageLayoutProperties> = ({
  title,
}) => {
  const { finishSessionEndFocus, isSessionEndFocusDue } =
    useAuthenticationContext();
  const headingReference = useHeadingFocus();
  const shownTitleReference = useRef(title);
  usePageTitle(title);

  useEffect(() => {
    if (shownTitleReference.current !== title) {
      shownTitleReference.current = title;
      headingReference.current?.focus();
    }
  }, [headingReference, title]);

  useEffect(() => {
    if (isSessionEndFocusDue) {
      finishSessionEndFocus();
    }
  }, [finishSessionEndFocus, isSessionEndFocusDue]);

  return (
    <HeadingMedium
      ref={headingReference}
      tabIndex={-1}
      as="h1"
      marginTop="0"
      marginBottom="scale800"
      data-testid="authentication-heading"
    >
      {title}
    </HeadingMedium>
  );
};

const AuthenticationPageLayout: FC<
  PropsWithChildren<AuthenticationPageLayoutProperties>
> = ({ children, title }) => (
  <Block
    as="main"
    display="flex"
    justifyContent="center"
    alignItems="center"
    minHeight="100vh"
    backgroundColor="backgroundSecondary"
    paddingLeft="scale600"
    paddingRight="scale600"
  >
    <Block
      width="100%"
      maxWidth="28rem"
      paddingTop="scale1000"
      paddingBottom="scale1000"
    >
      <Block marginBottom="scale600">
        <StyledLink
          $as={RouterLink}
          href={routes.HOME}
          data-testid="authentication-brand"
        >
          <LabelLarge as="span">{constant.PORTAL_NAME}</LabelLarge>
          <span className="visually-hidden">, first page</span>
        </StyledLink>
      </Block>
      <Card>
        <AuthenticationPageTitle title={title} />
        {children}
      </Card>
    </Block>
  </Block>
);

export default AuthenticationPageLayout;
