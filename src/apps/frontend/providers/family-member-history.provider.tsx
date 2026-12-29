import { useMedplumContext } from "@medplum/react-hooks";
import {
  useMemo,
  useSyncExternalStore,
  type FC,
  type PropsWithChildren,
} from "react";

import {
  FamilyMemberHistoryAccessContext,
  FamilyMemberHistoryContext,
} from "../contexts";
import { useRecordSearch } from "../hooks";
import { FamilyMemberHistoryService } from "../services";
import type { FamilyMemberHistorySearch } from "../types";

export const FamilyMemberHistoryAccessProvider: FC<PropsWithChildren> = ({
  children,
}) => {
  const { medplum } = useMedplumContext();
  const familyMemberHistoryService = useMemo(
    () => new FamilyMemberHistoryService(medplum),
    [medplum],
  );
  const isFamilyHistoryAllowed = useSyncExternalStore(
    familyMemberHistoryService.subscribeToFamilyHistoryAccess,
    familyMemberHistoryService.isFamilyHistoryAllowed,
  );

  const value = useMemo(
    () => ({ isFamilyHistoryAllowed }),
    [isFamilyHistoryAllowed],
  );

  return (
    <FamilyMemberHistoryAccessContext.Provider value={value}>
      {children}
    </FamilyMemberHistoryAccessContext.Provider>
  );
};

export const FamilyMemberHistoryProvider: FC<PropsWithChildren> = ({
  children,
}) => {
  const { medplum } = useMedplumContext();
  const familyMemberHistoryService = useMemo(
    () => new FamilyMemberHistoryService(medplum),
    [medplum],
  );
  const familyMemberHistories: FamilyMemberHistorySearch = useRecordSearch(
    familyMemberHistoryService.listFamilyMemberHistories,
  );

  const value = useMemo(
    () => ({ familyMemberHistories }),
    [familyMemberHistories],
  );

  return (
    <FamilyMemberHistoryContext.Provider value={value}>
      {children}
    </FamilyMemberHistoryContext.Provider>
  );
};
