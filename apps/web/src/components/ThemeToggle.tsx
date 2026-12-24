import { useTheme } from "@/theme/useTheme.ts";

import styles from "./ThemeToggle.module.css";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const target = theme === "dark" ? "浅色" : "深色";
  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={toggle}
      aria-label={`切换到${target}主题`}
    >
      {target}
    </button>
  );
}
