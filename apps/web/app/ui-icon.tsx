type IconName = "compass" | "pin" | "arrow" | "up-right" | "search" | "down" | "menu" | "chevron";
const paths: Record<IconName, string> = {
  compass: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-2.4 5.6L8 16l2.4-5.6L16 8Z",
  pin: "M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  arrow: "M3 12h16m-6-6 6 6-6 6",
  "up-right": "M6 18 18 6M7 6h11v11",
  search: "m21 21-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  down: "M12 3v16m-6-6 6 6 6-6",
  menu: "M3 6h18M7 12h14m-9 6h9",
  chevron: "m6 9 6 6 6-6",
};
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
