import { useMedplumContext } from "@medplum/react-hooks";
import {
  useMemo,
  useSyncExternalStore,
  type FC,
  type PropsWithChildren,
} from "react";

import { HealthRecordAccessContext } from "../contexts";
import { HealthRecordAccessService } from "../services";

export const HealthRecordAccessProvider: FC<PropsWithChildren> = ({
  children,
}) => {
  const { medplum } = useMedplumContext();
  const healthRecordAccessService = useMemo(
    () => new HealthRecordAccessService(medplum),
    [medplum],
  );
  const areDevicesAllowed = useSyncExternalStore(
    healthRecordAccessService.subscribeToHealthRecordAccess,
    healthRecordAccessService.areDevicesAllowed,
  );
  const isFamilyHistoryAllowed = useSyncExternalStore(
    healthRecordAccessService.subscribeToHealthRecordAccess,
    healthRecordAccessService.isFamilyHistoryAllowed,
  );

  const value = useMemo(
    () => ({ areDevicesAllowed, isFamilyHistoryAllowed }),
    [areDevicesAllowed, isFamilyHistoryAllowed],
  );

  return (
    <HealthRecordAccessContext.Provider value={value}>
      {children}
    </HealthRecordAccessContext.Provider>
  );
};
