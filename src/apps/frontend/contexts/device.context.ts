import { createContext, useContext } from "react";

import type { DeviceSearch, Nullable } from "../types";

type DeviceContextType = {
  devices: DeviceSearch;
};

export const DeviceContext = createContext<Nullable<DeviceContextType>>(null);

export const useDeviceContext = (): DeviceContextType => {
  const deviceContext = useContext(DeviceContext);
  if (!deviceContext) {
    throw new Error("useDeviceContext must be used inside DeviceProvider");
  }
  return deviceContext;
};
