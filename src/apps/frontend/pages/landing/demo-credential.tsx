import { styled } from "baseui";
import { Button } from "baseui/button";
import type { FC } from "react";

import useCopyValue from "./copy-value.hook";
import LandingIcon from "./landing-icon";
import { buttonStates, corners, padding } from "./landing-styles";
import { color, size, text } from "./landing-theme";

interface DemoCredentialProperties {
  label: string;
  value: string;
  patientName: string;
  testIdentifier: string;
}

const Credential = styled("div", {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  gridTemplateAreas: '"label button" "value button"',
  gap: "0 8px",
  backgroundColor: color.gray50,
  ...corners(size.radius),
  paddingTop: "8px",
  paddingRight: size.credentialEnd,
  paddingBottom: "8px",
  paddingLeft: "12px",
  alignItems: "center",
});

const CredentialName = styled("dt", {
  gridArea: "label",
  ...text.smallest,
  fontWeight: 500,
  color: color.secondary,
});

const CredentialValue = styled("dd", { display: "contents" });

const Value = styled("code", {
  gridArea: "value",
  minWidth: 0,
  ...text.mono,
  overflowWrap: "anywhere",
  userSelect: "all",
});

const CopyError = styled("span", {
  gridColumn: "1 / -1",
  ...text.copyError,
  color: color.negative,
});

const COPY_BUTTON_OVERRIDES = {
  BaseButton: {
    style: {
      gridArea: "button",
      gap: "4px",
      minHeight: size.copyHeight,
      ...padding("0", "10px"),
      ...corners(size.tabIconRadius),
      color: color.ink,
      ...text.copy,
      ...buttonStates({
        fill: color.white,
        hover: color.gray100,
        shadow: `inset 0 0 0 ${size.hairline} ${color.gray200}`,
      }),
    },
  },
};

const DemoCredential: FC<DemoCredentialProperties> = ({
  label,
  patientName,
  testIdentifier,
  value,
}) => {
  const { copyStatus, copyValue } = useCopyValue(value);
  const isCopied = copyStatus === "copied";
  return (
    <Credential>
      <CredentialName>{label}</CredentialName>
      <CredentialValue>
        <Value data-testid={testIdentifier}>{value}</Value>
        <Button
          type="button"
          onClick={() => void copyValue()}
          aria-label={`Copy ${patientName}'s ${label.toLowerCase()}`}
          overrides={COPY_BUTTON_OVERRIDES}
          data-testid={`${testIdentifier}-copy`}
        >
          <LandingIcon name={isCopied ? "check" : "file"} size={15} />
          <span aria-hidden="true">{isCopied ? "Copied" : "Copy"}</span>
        </Button>
        <span className="visually-hidden" role="status">
          {isCopied ? "Copied" : ""}
        </span>
        {copyStatus === "failed" && (
          <CopyError role="alert" data-testid={`${testIdentifier}-copy-error`}>
            Could not copy. Select the text to copy it.
          </CopyError>
        )}
      </CredentialValue>
    </Credential>
  );
};

export default DemoCredential;
