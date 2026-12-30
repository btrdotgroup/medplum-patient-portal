import { useMedplumContext } from "@medplum/react-hooks";
import { useMemo, type FC, type PropsWithChildren } from "react";

import { DeviceContext } from "../contexts";
import { useRecordSearch } from "../hooks";
import { DeviceService } from "../services";
import type { DeviceSearch } from "../types";

export const DeviceProvider: FC<PropsWithChildren> = ({ children }) => {
  const { medplum } = useMedplumContext();
  const deviceService = useMemo(() => new DeviceService(medplum), [medplum]);
  const devices: DeviceSearch = useRecordSearch(deviceService.listDevices);

  const value = useMemo(() => ({ devices }), [devices]);

  return (
    <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>
  );
};
