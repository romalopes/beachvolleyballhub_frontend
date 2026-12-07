import { useEffect } from "react";

interface TabMeta {
  key: string;
  label: string;
  description?: string;
  available: boolean;
  icon?: React.ReactNode;
  content?: React.ReactNode;
}

interface ProfileTabsProps {
  tabs: TabMeta[];
  activeTab: string;
  onSetTab: (tab: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  isOwner?: boolean;
}

export function ProfileTabs({ tabs, activeTab, onSetTab }: ProfileTabsProps) {
  const availableTabs = tabs.filter((t) => t.available);
  const defaultActive = availableTabs[0]?.key || "profile";

  useEffect(() => {
    if (!availableTabs.some((t) => t.key === activeTab)) {
      onSetTab(defaultActive);
    }
  }, [activeTab, availableTabs, onSetTab]);

  return (
    <div className="profile-tabs" role="tablist" aria-label="Profile tabs">
      <div className="tab-list" role="tablist" aria-label="Profile tabs">
        {availableTabs.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-controls={`tab-panel-${tab.key}`}
            aria-selected={activeTab === tab.key}
            onClick={() => onSetTab(tab.key)}
            disabled={!tab.available}
            className={`tab-button${activeTab === tab.key ? " tab-button--active" : ""}${!tab.available ? " tab-button--disabled" : ""}`}
          >
            {tab.icon && <span className="tab-icon">{tab.icon}</span>}
            <span className="tab-label">{tab.label}</span>
          </button>
        ))}
      </div>
      <div className="tab-panels">
        {availableTabs.map((tab) => (
          <div
            key={tab.key}
            role="tabpanel"
            id={`tab-panel-${tab.key}`}
            aria-labelledby={`tab-${tab.key}`}
            hidden={activeTab !== tab.key}
            className="tab-panel"
          >
            {tab.content}
          </div>
        ))}
      </div>
    </div>
  );
}