import { useEffect, useRef } from "react";

export function useOptionScroll(open: boolean, index: number) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    list.current?.children[index]?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [open, index]);
  return list;
}
