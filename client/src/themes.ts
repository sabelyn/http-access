export const themes = [
  { name: "Dark Theme", className: "dark-theme" },
  { name: "Light Theme", className: "light-theme" },
  { name: "High Contrast Dark Theme", className: "hc-dark-theme" },
  { name: "High Contrast Light Theme", className: "hc-light-theme" },
] as const;

export type ThemeName = (typeof themes)[number]["className"];
