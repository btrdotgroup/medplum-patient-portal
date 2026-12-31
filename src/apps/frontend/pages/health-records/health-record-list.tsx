import { Block } from "baseui/block";
import {
  Button,
  KIND as BUTTON_KIND,
  SIZE as BUTTON_SIZE,
} from "baseui/button";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordListTabContent, RecordRow } from "../../components";
import type { RecordListTab } from "../../types";
import { joinDetails } from "../../utilities";
import type { HealthRecordSummary } from "./health-record-summary";
import RelativeConditionLines from "./relative-condition-lines";

interface HealthRecordListProperties {
  onViewRecord: (record: HealthRecordSummary) => void;
  tab: RecordListTab<HealthRecordSummary>;
}

interface HealthRecordRowDetailsProperties {
  record: HealthRecordSummary;
  testIdentifier: string;
}

interface HealthRecordRowProperties extends HealthRecordRowDetailsProperties {
  onViewRecord: (record: HealthRecordSummary) => void;
}

const HealthRecordRowDetails: FC<HealthRecordRowDetailsProperties> = ({
  record: { device, relative },
  testIdentifier,
}) => (
  <>
    {relative ? (
      <RelativeConditionLines
        relative={relative}
        testIdentifier={testIdentifier}
      />
    ) : null}
    {device?.rowDetails.map(({ label, value }) => (
      <ParagraphSmall
        key={label}
        margin="0"
        data-testid={`${testIdentifier}-device-detail`}
      >
        {`${label}: ${value}`}
      </ParagraphSmall>
    ))}
  </>
);

const HealthRecordRow: FC<HealthRecordRowProperties> = ({
  onViewRecord,
  record,
  testIdentifier,
}) => (
  <RecordRow
    author={record.author}
    date={record.date}
    details={
      <HealthRecordRowDetails record={record} testIdentifier={testIdentifier} />
    }
    recordIdentifier={record.identifier}
    source={record.source}
    status={record.status}
    testIdentifier={testIdentifier}
    title={record.title}
  >
    <Button
      kind={BUTTON_KIND.tertiary}
      size={BUTTON_SIZE.compact}
      aria-label={`View record: ${joinDetails(record.title, record.device?.distinction ?? "")}`}
      onClick={() => onViewRecord(record)}
      data-testid={`${testIdentifier}-view`}
    >
      View record
    </Button>
  </RecordRow>
);

const HealthRecordList: FC<HealthRecordListProperties> = ({
  onViewRecord,
  tab,
}) => (
  <RecordListTabContent tab={tab}>
    {(records) => (
      <Block as="ul" margin="0" padding="0" data-testid={`${tab.key}-list`}>
        {records.map((record) => (
          <HealthRecordRow
            key={record.identifier}
            record={record}
            testIdentifier={`${tab.key}-record`}
            onViewRecord={onViewRecord}
          />
        ))}
      </Block>
    )}
  </RecordListTabContent>
);

export default HealthRecordList;
