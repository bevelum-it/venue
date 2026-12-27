import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Hind Siliguri", "sans-serif"],
        bn: ["Hind Siliguri", "Inter", "sans-serif"],
      },
      // Terracotta, marigold, deep teal and cream. `slate` and `emerald` are re-tinted so existing classes follow the theme.
      colors: {
        white: "#fffbf3",
        brand: {
          50: "#fbeee9",
          100: "#f6d9d0",
          200: "#ecb5a6",
          300: "#e08f7a",
          400: "#cc6250",
          500: "#b4433a",
          600: "#a22f30",
          700: "#8c2328",
          800: "#732024",
          900: "#27433f",
          950: "#1b322f",
        },
        gold: {
          50: "#fdf6e3",
          100: "#f9e8bd",
          200: "#f2d58c",
          400: "#e0a63a",
          500: "#c98a24",
          600: "#a86c18",
          700: "#854f12",
        },
        slate: {
          50: "#f8f0e1",
          100: "#f1e6d2",
          200: "#e5d5ba",
          300: "#d3bd9c",
          400: "#a68d72",
          500: "#7d6756",
          600: "#655145",
          700: "#4d3c33",
          800: "#352924",
          900: "#271d1a",
          950: "#171110",
        },
        emerald: {
          50: "#e8f1ee",
          100: "#d3e5df",
          200: "#b0cfc6",
          300: "#84b0a5",
          400: "#5a9184",
          500: "#3d7a6e",
          600: "#2f665c",
          700: "#27544c",
          800: "#21443f",
          900: "#1b3733",
          950: "#10211f",
        },
      },
    },
  },
  plugins: [],
};

export default config;
