import {
  HEALTH_RECORDS_TAB,
  type HealthRecordsKindTab,
} from "../constants/routes";
import { useFamilyMemberHistoryAccessContext } from "../contexts";

const useHealthRecordsKindTabs = (): HealthRecordsKindTab[] => {
  const { isFamilyHistoryAllowed } = useFamilyMemberHistoryAccessContext();
  return Object.values(HEALTH_RECORDS_TAB).filter(
    ({ key }) =>
      isFamilyHistoryAllowed || key !== HEALTH_RECORDS_TAB.FAMILY_HISTORY.key,
  );
};

export default useHealthRecordsKindTabs;
