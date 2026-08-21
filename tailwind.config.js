/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          dark: "#00A195", // Dark Teal
          main: "#00D6C9", // Teal principal
          ink: "#252525",  // Texto oscuro
          bg: "#F3F4F1",   // Fondo claro
        },
      },
    },
  },
  plugins: [],
};
