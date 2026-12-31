import { Block } from "baseui/block";
import { StyledDivider } from "baseui/divider";
import { LabelMedium } from "baseui/typography";
import type { FC, PropsWithChildren, ReactNode } from "react";

import { buildRecordTitleProperties } from "../record-list-tab/record-title";

interface DetailRowProperties extends PropsWithChildren {
  details: ReactNode;
  recordIdentifier?: string;
  title: string;
}

const DetailRow: FC<DetailRowProperties> = ({
  children,
  details,
  recordIdentifier,
  title,
}) => (
  <>
    <Block
      display="flex"
      flexDirection={["column", "column", "row"]}
      alignItems={["flex-start", "flex-start", "center"]}
      justifyContent="space-between"
      gridGap="scale600"
      paddingTop="scale600"
      paddingBottom="scale700"
    >
      <Block display="grid" gridGap="scale100">
        <LabelMedium {...buildRecordTitleProperties(recordIdentifier)}>
          {title}
        </LabelMedium>
        {details}
      </Block>
      <Block display="flex" alignItems="center" gridGap="scale600">
        {children}
      </Block>
    </Block>
    <Block as={StyledDivider} margin="0" />
  </>
);

export default DetailRow;
