import {
  HEALTH_RECORDS_TAB,
  type HealthRecordsKindTab,
} from "../constants/routes";
import { useHealthRecordAccessContext } from "../contexts";

const useHealthRecordsKindTabs = (): HealthRecordsKindTab[] => {
  const { areDevicesAllowed, isFamilyHistoryAllowed } =
    useHealthRecordAccessContext();
  return Object.values(HEALTH_RECORDS_TAB).filter(({ key }) => {
    switch (key) {
      case HEALTH_RECORDS_TAB.DEVICES.key:
        return areDevicesAllowed;
      case HEALTH_RECORDS_TAB.FAMILY_HISTORY.key:
        return isFamilyHistoryAllowed;
      default:
        return true;
    }
  });
};

export default useHealthRecordsKindTabs;
