import type { FC } from "react";
import { Outlet } from "react-router";

import useHistoryEntryCleanup from "./history-entry-cleanup.hook";

const RecordChoiceOutlet: FC = () => {
  const { isAddressForAnotherRecord } = useHistoryEntryCleanup();
  return isAddressForAnotherRecord ? null : <Outlet />;
};

export default RecordChoiceOutlet;
