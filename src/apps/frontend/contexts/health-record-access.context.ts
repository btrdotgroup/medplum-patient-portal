import { createContext, useContext } from "react";

import type { Nullable } from "../types";

type HealthRecordAccessContextType = {
  areDevicesAllowed: boolean;
  isFamilyHistoryAllowed: boolean;
};

export const HealthRecordAccessContext =
  createContext<Nullable<HealthRecordAccessContextType>>(null);

export const useHealthRecordAccessContext =
  (): HealthRecordAccessContextType => {
    const healthRecordAccessContext = useContext(HealthRecordAccessContext);
    if (!healthRecordAccessContext) {
      throw new Error(
        "useHealthRecordAccessContext must be used inside HealthRecordAccessProvider",
      );
    }
    return healthRecordAccessContext;
  };
