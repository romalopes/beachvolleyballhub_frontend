import { useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { User, Settings, FolderOpen } from "lucide-react";

interface PublicProfileHeaderProps {
  profile: { display_name: string; avatar_url?: string; nationality?: string; years_experience?: number; tab?: string };
  tabs: { key: string; label: string; available: boolean }[];
  onTabChange: (key: string) => void;
  isOwner: boolean;
}

export function PublicProfileHeader({
  profile,
  tabs,
  onTabChange,
  isOwner,
}: PublicProfileHeaderProps) {
  void isOwner;
  void useAuth;
  const [selectedTab, setSelectedTab] = useState(
    profile?.tab || tabs[0]?.key || "profile"
  );

  // Sync tab state with parent when profile loads
  useEffect(() => {
    if (profile?.tab) {
      setSelectedTab(profile.tab);
    }
  }, [profile?.tab]);

  return (
    <header className="profile-header" aria-labelledby="profile-header-title">
      <div className="profile-avatar">
        {profile.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt={profile.display_name}
            className="profile-avatar-img"
          />
        ) : (
          <div className="avatar-empty">
            <User size={32} />
          </div>
        )}
      </div>

      <div className="profile-info">
        <h2 id="profile-header-title" className="profile-name">
          {profile.display_name}
        </h2>
        {profile.nationality && (
          <span className="profile-meta">{profile.nationality}</span>
        )}
        {profile.years_experience !== undefined && (
          <span className="profile-meta">
            {profile.years_experience} years experience
          </span>
        )}
      </div>

      <nav className="profile-tabs-nav" aria-label="Profile tab navigation">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`profile-tab-button${selectedTab === tab.key ? " profile-tab-button--selected" : ""}${tab.available ? "" : " profile-tab-button--disabled"}`}
            onClick={() => {
              onTabChange(tab.key);
              setSelectedTab(tab.key);
            }}
            disabled={!tab.available}
            aria-pressed={selectedTab === tab.key}
            aria-label={tab.label}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {isOwner && (
        <div className="profile-actions">
          <button
            className="profile-action-btn"
            onClick={() => window.open("/account", "_self")}
          >
            <Settings /> Manage settings
          </button>
          <button
            className="profile-action-btn"
            onClick={() => window.open("/identity", "_self")}
          >
            <FolderOpen /> View identity
          </button>
        </div>
      )}
    </header>
  );
}