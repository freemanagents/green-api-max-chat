const icon = (path: string) => () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const PlusIcon = icon("M12 5v14M5 12h14");
export const BackIcon = icon("M20 12H4m7-7-7 7 7 7");
export const SendIcon = icon("M12 19V5m-6 6 6-6 6 6");
export const LogoutIcon = icon("M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9");
