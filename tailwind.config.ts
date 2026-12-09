import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17211e",
        muted: "#68746f",
        canvas: "#f4f5f1",
        forest: {
          50: "#edf5f1", 100: "#d7e9e0", 200: "#afd2c3",
          300: "#7fb6a2", 400: "#4f9781", 500: "#2f7d64",
          600: "#1f6f5c", 700: "#185a4b", 800: "#16483c", 900: "#123a30",
        },
        // Legacy semantic alias kept for existing screens.
        brick: {
          50: "#edf5f1", 100: "#d7e9e0", 200: "#afd2c3",
          300: "#7fb6a2", 400: "#4f9781", 500: "#2f7d64",
          600: "#1f6f5c", 700: "#185a4b", 800: "#16483c", 900: "#123a30",
        },
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "system-ui", "Segoe UI", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
