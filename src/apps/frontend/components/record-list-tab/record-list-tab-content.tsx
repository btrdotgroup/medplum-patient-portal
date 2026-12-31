import { Block } from "baseui/block";
import {
  Button,
  KIND as BUTTON_KIND,
  SIZE as BUTTON_SIZE,
} from "baseui/button";
import { HeadingSmall, ParagraphSmall } from "baseui/typography";
import type { ReactNode } from "react";

import type { RecordListTab, RecordSummary } from "../../types";
import { describeCount } from "../../utilities";
import useAddedRecordFocus from "./added-record-focus.hook";

interface RecordListTabProperties<Summary extends RecordSummary> {
  tab: RecordListTab<Summary>;
}

interface RecordListTabContentProperties<
  Summary extends RecordSummary,
> extends RecordListTabProperties<Summary> {
  children: (records: Summary[]) => ReactNode;
}

interface RecordListTabMessageProperties {
  description: string;
  testIdentifier: string;
  title: string;
}

const RECORD_COUNT_WORDS = {
  none: "No records shown",
  plural: "records shown",
  singular: "record shown",
};

const RecordListTabMessage = ({
  description,
  testIdentifier,
  title,
}: RecordListTabMessageProperties) => (
  <Block display="grid" gridGap="scale100" data-testid={testIdentifier}>
    <HeadingSmall as="h2" margin="0" data-testid={`${testIdentifier}-title`}>
      {title}
    </HeadingSmall>
    <ParagraphSmall margin="0" color="contentSecondary">
      {description}
    </ParagraphSmall>
  </Block>
);

const RecordListTabNotice = <Summary extends RecordSummary>({
  tab,
}: RecordListTabProperties<Summary>) => {
  if (tab.isLoading) {
    return (
      <ParagraphSmall
        margin="0"
        color="contentSecondary"
        data-testid={`${tab.key}-loading`}
      >
        Loading…
      </ParagraphSmall>
    );
  }
  if (tab.hasFailed) {
    return (
      <ParagraphSmall
        margin="0"
        color="contentSecondary"
        data-testid={`${tab.key}-unavailable`}
      >
        Could not load
      </ParagraphSmall>
    );
  }
  if (tab.isFiltered) {
    return (
      <RecordListTabMessage
        description={`No matching records are available. This does not establish that ${tab.recordOwnerSubjectPronoun} have no relevant history.`}
        testIdentifier={`${tab.key}-no-match`}
        title="No records available"
      />
    );
  }
  return (
    <RecordListTabMessage
      description={tab.emptyDescription}
      testIdentifier={`${tab.key}-empty`}
      title={tab.emptyTitle}
    />
  );
};

const RecordListTabRecords = <Summary extends RecordSummary>({
  children,
  tab,
}: RecordListTabContentProperties<Summary>) => {
  const { recordListReference, showMoreRecords } = useAddedRecordFocus(tab);

  return (
    <>
      <Block ref={recordListReference}>{children(tab.records)}</Block>
      {tab.hasMoreRecords ? (
        <Block paddingTop="scale600">
          <Button
            kind={BUTTON_KIND.secondary}
            size={BUTTON_SIZE.compact}
            isLoading={tab.isRequesting}
            onClick={showMoreRecords}
            data-testid={`${tab.key}-more`}
          >
            Show more
          </Button>
        </Block>
      ) : null}
    </>
  );
};

const RecordListTabContent = <Summary extends RecordSummary>({
  children,
  tab,
}: RecordListTabContentProperties<Summary>) => {
  const hasRecords = tab.records.length > 0;
  const canClearRecordFilter = !hasRecords && !tab.isLoading && tab.isFiltered;

  return (
    <Block data-testid={`${tab.key}-content`}>
      <Block role="status" data-testid={`${tab.key}-status`}>
        <Block className="visually-hidden" data-testid={`${tab.key}-count`}>
          {hasRecords
            ? describeCount(tab.records.length, RECORD_COUNT_WORDS)
            : ""}
        </Block>
        {hasRecords ? null : <RecordListTabNotice tab={tab} />}
      </Block>
      {hasRecords ? (
        <RecordListTabRecords tab={tab}>{children}</RecordListTabRecords>
      ) : null}
      {canClearRecordFilter ? (
        <Block paddingTop="scale300">
          <Button
            kind={BUTTON_KIND.tertiary}
            size={BUTTON_SIZE.compact}
            onClick={tab.clearRecordFilter}
            data-testid={`${tab.key}-clear-filters`}
          >
            Clear filters
          </Button>
        </Block>
      ) : null}
    </Block>
  );
};

export default RecordListTabContent;
