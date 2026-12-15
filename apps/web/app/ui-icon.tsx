type IconName =
  | "compass"
  | "pin"
  | "arrow"
  | "arrow-left"
  | "up-right"
  | "search"
  | "down"
  | "grip"
  | "menu"
  | "chevron"
  | "sparkles"
  | "clock"
  | "close"
  | "shield"
  | "users"
  | "calendar"
  | "copy"
  | "check"
  | "link"
  | "refresh"
  | "enter"
  | "home"
  | "bookmark"
  | "sliders"
  | "plus"
  | "person"
  | "undo"
  | "minus";

const paths: Record<IconName, string> = {
  compass: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-2.4 5.6L8 16l2.4-5.6L16 8Z",
  pin: "M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  arrow: "M3 12h16m-6-6 6 6-6 6",
  "arrow-left": "M21 12H5m6 6-6-6 6-6",
  "up-right": "M6 18 18 6M7 6h11v11",
  search: "m21 21-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  down: "M12 3v16m-6-6 6 6 6-6",
  grip: "M9 5h.25M15 5h.25M9 12h.25M15 12h.25M9 19h.25M15 19h.25",
  menu: "M3 6h18M7 12h14m-9 6h9",
  chevron: "m6 9 6 6 6-6",
  sparkles:
    "M12 3l1.7 4.7L18.5 9.5l-4.8 1.8L12 16l-1.7-4.7-4.8-1.8 4.8-1.8L12 3Zm6.5 11.5.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4Z",
  clock: "M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  close: "M6 6l12 12M18 6 6 18",
  shield: "M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z",
  users:
    "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19m16 0v-1.5a3.5 3.5 0 0 0-2.5-3.35M14 5.2a3.5 3.5 0 0 1 0 6.6M10 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  calendar:
    "M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  copy: "M9 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
  check: "m5 12 5 5L20 7",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.5 1.5M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.5-1.5",
  refresh: "M20 12a8 8 0 1 1-2.34-5.66L20 8.5M20 4v4.5h-4.5",
  enter: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  bookmark: "M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z",
  sliders:
    "M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
  plus: "M5 12h14M12 5v14",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
  undo: "m9 4-6 6 6 6M3 10h11a6 6 0 0 1 6 6v3",
  minus: "M5 12h14",
  home: "M3 10.5 12 3l9 7.5M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5",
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
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
