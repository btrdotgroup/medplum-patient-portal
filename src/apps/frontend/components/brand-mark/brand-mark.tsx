import { useStyletron } from "baseui";
import type { Sizing } from "baseui/themes";
import type { FC } from "react";

interface BrandMarkProperties {
  size: keyof Sizing;
}

const BrandMark: FC<BrandMarkProperties> = ({ size }) => {
  const [, { colors, sizing }] = useStyletron();
  return (
    <svg
      width={sizing[size]}
      height={sizing[size]}
      viewBox="0 0 28 28"
      aria-hidden="true"
    >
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
