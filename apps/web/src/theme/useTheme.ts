import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const THEME_KEY = "aa.theme";
const THEME_EVENT = "aa:theme-change";

function readStored(): string | null {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** 主题的共享状态即 html[data-theme] 属性，变更经 DOM 自定义事件广播。 */
function applyTheme(theme: Theme, persist: boolean): void {
  document.documentElement.setAttribute("data-theme", theme);
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // 存储不可用时仅本次会话生效。
    }
  }
  document.dispatchEvent(new CustomEvent(THEME_EVENT));
}

function subscribe(listener: () => void): () => void {
  document.addEventListener(THEME_EVENT, listener);
  return () => {
    document.removeEventListener(THEME_EVENT, listener);
  };
}

// 未显式选择时跟随系统偏好变化（jsdom 等环境无 matchMedia 则跳过）。
if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (readStored() === null) {
      applyTheme(media.matches ? "dark" : "light", false);
    }
  };
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", onChange);
  }
}

export interface UseThemeResult {
  readonly theme: Theme;
  readonly toggle: () => void;
}

export function useTheme(): UseThemeResult {
  const theme = useSyncExternalStore(
    subscribe,
    currentTheme,
    () => "light" as const,
  );
  return {
    theme,
    toggle: () => {
      applyTheme(theme === "dark" ? "light" : "dark", true);
    },
  };
}
