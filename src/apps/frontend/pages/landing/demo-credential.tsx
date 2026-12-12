import { Block } from "baseui/block";
import { Button, KIND, SIZE } from "baseui/button";
import type { FC } from "react";

import useCopyValue from "./copy-value.hook";
import LandingIcon from "./landing-icon";

interface DemoCredentialProperties {
  label: string;
  value: string;
  patientName: string;
  testIdentifier: string;
}

const DemoCredential: FC<DemoCredentialProperties> = ({
  label,
  patientName,
  testIdentifier,
  value,
}) => {
  const { copyStatus, copyValue } = useCopyValue(value);
  const isCopied = copyStatus === "copied";
  return (
    <Block
      display="grid"
      gridTemplateColumns="minmax(0, 1fr) max-content"
      alignItems="center"
      gridColumnGap="landingSpace8"
      backgroundColor="backgroundSecondary"
      paddingTop="landingSpace8"
      paddingBottom="landingSpace8"
      paddingLeft="landingSpace12"
      paddingRight="landingSpace8"
    >
      <Block as="dt" font="landingSmaller" color="contentSecondary">
        {label}
      </Block>
      <Block as="dd" margin="0" gridColumn="1" minWidth="0">
        <Block
          as="code"
          font="landingMonoEmail"
          overflow="hidden"
          data-testid={testIdentifier}
        >
          {value}
        </Block>
      </Block>
      <Block gridColumn="2" gridRow="1 / span 2">
        <Button
          type="button"
          kind={KIND.secondary}
          size={SIZE.mini}
          onClick={() => void copyValue()}
          aria-label={`Copy ${patientName}'s ${label.toLowerCase()}`}
          startEnhancer={
            <LandingIcon name={isCopied ? "check" : "file"} size={15} />
          }
          data-testid={`${testIdentifier}-copy`}
        >
          <span aria-hidden="true">{isCopied ? "Copied" : "Copy"}</span>
        </Button>
      </Block>
      <span className="visually-hidden" role="status">
        {isCopied ? "Copied" : ""}
      </span>
      {copyStatus === "failed" && (
        <Block
          as="span"
          gridColumn="1 / -1"
          font="landingSmaller"
          color="contentNegative"
          role="alert"
          data-testid={`${testIdentifier}-copy-error`}
        >
          Could not copy. Select the text to copy it.
        </Block>
      )}
    </Block>
  );
};

export default DemoCredential;
