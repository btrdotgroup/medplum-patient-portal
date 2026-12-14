import { useStyletron } from "baseui";
import type { FC } from "react";

interface BrandMarkProperties {
  size: number;
}

const BrandMark: FC<BrandMarkProperties> = ({ size }) => {
  const [, { colors }] = useStyletron();
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill={colors.contentPrimary} />
      <path
        d="M14 7v14M7 14h14"
        stroke={colors.contentInversePrimary}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
};

export default BrandMark;
