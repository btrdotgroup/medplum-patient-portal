import type { Device, DeviceDeviceName } from "@medplum/fhirtypes";

import { DEVICE_NAME_TYPE } from "../constants/fhir";
import { nameCodeableConcept } from "./fhir-text";

const NAME_TYPES_BY_PREFERENCE: DeviceDeviceName["type"][] = [
  DEVICE_NAME_TYPE.USER_FRIENDLY_NAME,
  DEVICE_NAME_TYPE.PATIENT_REPORTED_NAME,
  DEVICE_NAME_TYPE.UDI_LABEL_NAME,
  DEVICE_NAME_TYPE.MANUFACTURER_NAME,
  DEVICE_NAME_TYPE.MODEL_NAME,
];

const rankNameType = ({ type }: DeviceDeviceName): number =>
  NAME_TYPES_BY_PREFERENCE.includes(type)
    ? NAME_TYPES_BY_PREFERENCE.indexOf(type)
    : NAME_TYPES_BY_PREFERENCE.length;

export const listDeviceNames = ({ deviceName = [] }: Device): string[] => [
  ...new Set(
    [...deviceName]
      .sort((first, second) => rankNameType(first) - rankNameType(second))
      .map(({ name }) => name),
  ),
];

export const nameDevice = (device: Device): string => {
  const [preferredName] = listDeviceNames(device);
  return preferredName || nameCodeableConcept(device.type) || "Device";
};
