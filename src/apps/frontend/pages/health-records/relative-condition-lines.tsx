import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { joinDetails } from "../../utilities";
import { NO_CONDITIONS_TEXT } from "./family-history-summary";
import type { HealthRecordRelative } from "./health-record-summary";

interface RelativeConditionLinesProperties {
  relative: HealthRecordRelative;
  testIdentifier: string;
}

const RelativeConditionLines: FC<RelativeConditionLinesProperties> = ({
  relative: { conditions },
  testIdentifier,
}) =>
  conditions.length > 0 ? (
    <Block
      as="ul"
      margin="0"
      padding="0"
      data-testid={`${testIdentifier}-conditions`}
    >
      {conditions.map(({ name, onset }, index) => (
        <ParagraphSmall
          key={index}
          as="li"
          display="block"
          margin="0"
          data-testid={`${testIdentifier}-condition`}
        >
          {joinDetails(name, onset)}
        </ParagraphSmall>
      ))}
    </Block>
  ) : (
    <ParagraphSmall margin="0" data-testid={`${testIdentifier}-no-conditions`}>
      {NO_CONDITIONS_TEXT}
    </ParagraphSmall>
  );

export default RelativeConditionLines;
