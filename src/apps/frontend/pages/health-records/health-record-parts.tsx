import { Block } from "baseui/block";
import { LabelLarge, ParagraphMedium, ParagraphSmall } from "baseui/typography";
import { useId, type FC } from "react";

import { HealthRecordNoteParagraph } from "../../components";
import type { HealthRecordPart } from "./health-record-summary";

interface HealthRecordPartsProperties {
  heading: string;
  parts: HealthRecordPart[];
  testIdentifier: string;
}

interface HealthRecordPartItemProperties {
  part: HealthRecordPart;
  testIdentifier: string;
}

const HealthRecordPartItem: FC<HealthRecordPartItemProperties> = ({
  part: { description, details, name, notes },
  testIdentifier,
}) => (
  <Block as="li" marginTop="scale300" data-testid={testIdentifier}>
    <ParagraphMedium margin="0" data-testid={`${testIdentifier}-name`}>
      {name}
    </ParagraphMedium>
    {details ? (
      <ParagraphSmall
        margin="0"
        color="contentSecondary"
        data-testid={`${testIdentifier}-details`}
      >
        {details}
      </ParagraphSmall>
    ) : null}
    {description ? (
      <ParagraphMedium
        marginTop="scale100"
        marginBottom="0"
        whiteSpace="pre-line"
        data-testid={`${testIdentifier}-description`}
      >
        {description}
      </ParagraphMedium>
    ) : null}
    {notes.map((note, index) => (
      <HealthRecordNoteParagraph key={index} note={note} />
    ))}
  </Block>
);

const HealthRecordParts: FC<HealthRecordPartsProperties> = ({
  heading,
  parts,
  testIdentifier,
}) => {
  const headingIdentifier = useId();

  return parts.length > 0 ? (
    <Block
      as="section"
      marginTop="scale600"
      aria-labelledby={headingIdentifier}
      data-testid={`${testIdentifier}s`}
    >
      <LabelLarge as="h2" margin="0" id={headingIdentifier}>
        {heading}
      </LabelLarge>
      <Block as="ul" marginTop="0" marginBottom="0">
        {parts.map((part, index) => (
          <HealthRecordPartItem
            key={index}
            part={part}
            testIdentifier={testIdentifier}
          />
        ))}
      </Block>
    </Block>
  ) : null;
};

export default HealthRecordParts;
