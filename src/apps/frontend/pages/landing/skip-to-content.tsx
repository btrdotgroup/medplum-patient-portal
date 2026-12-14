import { Button, SIZE } from "baseui/button";
import { useState, type FC } from "react";

const SkipToContent: FC = () => {
  const [isFocused, setIsFocused] = useState(false);
  return (
    <div
      className={isFocused ? undefined : "visually-hidden"}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
    >
      <Button
        href="#main"
        size={SIZE.compact}
        data-testid="landing-skip-to-content"
      >
        Skip to content
      </Button>
    </div>
  );
};

export default SkipToContent;
