import type { WithId } from "@medplum/core";
import type { Device } from "@medplum/fhirtypes";

import type { ListRecordsParameters } from "./record-filter";
import type { RecordSearch } from "./record-list-tab";
import type { SearchPage } from "./search-page";

export type DevicePage = SearchPage<WithId<Device>>;

export type DeviceSearch = RecordSearch<WithId<Device>, DevicePage>;

export type ListDevicesParameters = Omit<
  ListRecordsParameters<DevicePage>,
  "previousPage"
>;
