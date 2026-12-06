import { useSyncExternalStore } from "react";

/**
 * Tabs on the สร้างเกมเอง hub (/app/live): question sets, homework and classroom tools each get
 * their own window, so a teacher with many sets does not scroll past all of them to reach the
 * tools (ครูเลือกแบบ A แท็บสลับหน้าต่าง, 6 ธ.ค. 2569).
 */
export type HubTab = "sets" | "homework" | "tools";

export const HUB_TABS: readonly HubTab[] = Object.freeze(["sets", "homework", "tools"]);

/** The newest sets shown before "ดูทั้งหมด"; the rest fold away. */
export const SETS_PREVIEW = 3;

const STORAGE_KEY = "kru-live-hub-tab";

export function isHubTab(value: unknown): value is HubTab {
  return typeof value === "string" && (HUB_TABS as readonly string[]).includes(value);
}

/** The sets to list: the newest few, or all of them once the teacher opens the fold. */
export function previewSets<T>(sets: readonly T[], showAll: boolean): readonly T[] {
  return showAll ? sets : sets.slice(0, SETS_PREVIEW);
}

/** Arrow keys move between tabs and wrap around; Home and End jump to the ends. */
export function nextHubTab(current: HubTab, key: string): HubTab | null {
  const index = HUB_TABS.indexOf(current);
  switch (key) {
    case "ArrowRight": return HUB_TABS[(index + 1) % HUB_TABS.length];
    case "ArrowLeft": return HUB_TABS[(index - 1 + HUB_TABS.length) % HUB_TABS.length];
    case "Home": return HUB_TABS[0];
    case "End": return HUB_TABS[HUB_TABS.length - 1];
    default: return null;
  }
}

// The open tab is remembered on this device. Kept in memory too, so tabs still switch when the
// browser blocks storage.
let memory: HubTab | null = null;
const listeners = new Set<() => void>();

function read(): HubTab {
  if (memory) return memory;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isHubTab(saved)) return saved;
  } catch {
    // Storage blocked: start on the sets tab.
  }
  return "sets";
}

export function rememberHubTab(tab: HubTab): void {
  memory = tab;
  try {
    window.localStorage.setItem(STORAGE_KEY, tab);
  } catch {
    // Storage blocked: the tab still switches for this visit.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The open hub tab; the server render always starts on the sets tab. */
export function useHubTab(): [HubTab, (tab: HubTab) => void] {
  const tab = useSyncExternalStore(subscribe, read, () => "sets" as const);
  return [tab, rememberHubTab];
}
