import type { Config } from "tailwindcss";

const config: Config = {
  // Dark mode is opt-in per page: styles under `dark:` apply inside an element
  // with the `dark` class (Codenames adds it when its dark mode is on).
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
export default config;




