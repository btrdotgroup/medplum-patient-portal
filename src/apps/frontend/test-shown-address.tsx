import type { FC } from "react";
import { useLocation } from "react-router";

export const ShownAddressSearch: FC = () => (
  <span data-testid="shown-address-search">{useLocation().search}</span>
);
