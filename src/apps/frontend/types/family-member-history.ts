import type { WithId } from "@medplum/core";
import type { FamilyMemberHistory } from "@medplum/fhirtypes";

import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export type FamilyMemberHistoryPage = SearchPage<WithId<FamilyMemberHistory>>;

export type FamilyMemberHistorySearch = RecordSearch<
  WithId<FamilyMemberHistory>,
  FamilyMemberHistoryPage
>;

export type ListFamilyMemberHistoriesParameters =
  ListRecordsParameters<FamilyMemberHistoryPage>;
