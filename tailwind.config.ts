import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        brick: {
          50: "#fdf3ef", 100: "#fbe4da", 200: "#f6c7b3",
          300: "#efa084", 400: "#e67a55", 500: "#d95d33",
          600: "#bf4726", 700: "#9a3720", 800: "#7a2e1e",
          900: "#61281c",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "Segoe UI", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
