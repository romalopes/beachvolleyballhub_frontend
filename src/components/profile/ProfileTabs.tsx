import type { KeyboardEvent } from "react";
import type { TabMeta } from "../../api";

interface Props { tabs: TabMeta[]; activeTab: string; onSetTab: (tab: string) => void }

export function ProfileTabs({ tabs, activeTab, onSetTab }: Props) {
  const available = tabs.filter((tab) => tab.available);
  const select = (key: string, focus = false) => {
    onSetTab(key);
    if (focus) document.getElementById(`public-profile-tab-${key}`)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (index + 1) % available.length;
    if (event.key === "ArrowLeft") next = (index - 1 + available.length) % available.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = available.length - 1;
    if (next !== null) { event.preventDefault(); select(available[next].key, true); }
  };

  return <nav className="public-profile-tabs" aria-label="Public profile sections">
    <div role="tablist" className="public-profile-tabs__list">
      {available.map((tab, index) => <button key={tab.key} id={`public-profile-tab-${tab.key}`}
        type="button" role="tab" aria-selected={activeTab === tab.key}
        aria-controls="public-profile-tab-panel" tabIndex={activeTab === tab.key ? 0 : -1}
        className={activeTab === tab.key ? "active" : ""} onClick={() => select(tab.key)}
        onKeyDown={(event) => onKeyDown(event, index)}>{tab.label}</button>)}
    </div>
  </nav>;
}
