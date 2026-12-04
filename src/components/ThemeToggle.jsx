import { Moon, Sun } from "./Icons.jsx";

export default function ThemeToggle({ theme, onToggle }) {
  const next = theme === "light" ? "dark" : "light";
  return (
    <button className="theme-btn" onClick={onToggle} aria-label={`Switch to ${next} mode`}>
      {theme === "light" ? <Moon /> : <Sun />}
    </button>
  );
}
