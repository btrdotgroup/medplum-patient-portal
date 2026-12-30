import { Operator, type Filter } from "@medplum/core";
import type { Device } from "@medplum/fhirtypes";

import constant from "../../constants";
import {
  DEVICE_STATUS,
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import {
  ServiceResponse,
  type DevicePage,
  type ListDevicesParameters,
} from "../../types";
import { nameDevice } from "../../utilities";
import MedplumService from "../medplum/medplum.service";

const TEXT_SEARCH_PARAMETERS = [
  SEARCH_PARAMETER.DEVICE_NAME,
  SEARCH_PARAMETER.UDI_CARRIER,
  SEARCH_PARAMETER.UDI_DEVICE_IDENTIFIER,
];

export default class DeviceService extends MedplumService {
  listDevices = async (
    parameters: ListDevicesParameters,
  ): Promise<ServiceResponse<DevicePage>> => {
    const { resources } = await this.searchAllPages(
      RESOURCE_TYPE.DEVICE,
      DeviceService.toFilters(parameters),
    );
    return new ServiceResponse({
      nextPosition: null,
      resources: [...resources].sort(DeviceService.compareNames),
    });
  };

  private static compareNames(first: Device, second: Device): number {
    return nameDevice(first).localeCompare(
      nameDevice(second),
      constant.LOCALE,
      {
        numeric: true,
      },
    );
  }

  private static toFilters({
    patientReference,
    recordFilter,
  }: ListDevicesParameters): Filter[] {
    return [
      {
        code: SEARCH_PARAMETER.PATIENT,
        operator: Operator.EQUALS,
        value: patientReference,
      },
      {
        code: SEARCH_PARAMETER.STATUS,
        operator: Operator.NOT,
        value: DEVICE_STATUS.ENTERED_IN_ERROR,
      },
      ...MedplumService.toSourceFilters(recordFilter),
      ...MedplumService.toAnyParameterFilters(
        recordFilter,
        TEXT_SEARCH_PARAMETERS,
      ),
    ];
  }
}
