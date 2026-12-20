import { Sun, Moon, Monitor, Sunrise } from "lucide-react";
import { useTheme } from "../theme/ThemeContext";
import type { AppearancePreference } from "../theme/appearance";

interface AppearanceOption {
  value: AppearancePreference;
  label: string;
  hint: string;
  Icon: typeof Sun;
}

const OPTIONS: AppearanceOption[] = [
  { value: "light", label: "Light", hint: "Always use the Day theme", Icon: Sun },
  { value: "dark", label: "Dark", hint: "Always use the Night theme", Icon: Moon },
  { value: "system", label: "System", hint: "Follow your device setting", Icon: Monitor },
  {
    value: "automatic",
    label: "Auto",
    hint: "Day between sunrise and sunset",
    Icon: Sunrise,
  },
];

interface AppearanceToggleProps {
  /** Render only icons (for the collapsed icon rail). */
  collapsed?: boolean;
}

/**
 * Appearance preference control (Phase 4 preference + Phase 5 segmented
 * control). Renders as an accessible radio group; switching persists the raw
 * preference and the ThemeProvider re-resolves the Day/Night theme.
 */
export default function AppearanceToggle({ collapsed = false }: AppearanceToggleProps) {
  const { preference, setPreference, automaticFellBackToSystem, allowedPreferences } =
    useTheme();

  // Only the admin-allowed options are offered. When just one is permitted
  // there is nothing to choose, so the control is hidden entirely.
  const visibleOptions = OPTIONS.filter((option) =>
    allowedPreferences.includes(option.value),
  );
  if (visibleOptions.length <= 1) return null;

  return (
    <div
      className={`appearance-toggle${collapsed ? " appearance-toggle--collapsed" : ""}`}
      role="radiogroup"
      aria-label="Appearance"
    >
      {!collapsed && <span className="appearance-toggle-label">Appearance</span>}
      <div className="appearance-toggle-options">
        {visibleOptions.map(({ value, label, hint, Icon }) => {
          const selected = preference === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={label}
              title={collapsed ? `${label} — ${hint}` : hint}
              className={`appearance-toggle-option${selected ? " active" : ""}`}
              onClick={() => setPreference(value)}
            >
              <Icon size={16} aria-hidden="true" />
              {!collapsed && <span>{label}</span>}
            </button>
          );
        })}
      </div>
      {!collapsed && automaticFellBackToSystem && (
        <p className="appearance-toggle-note">
          Auto needs a location; following your device setting instead.
        </p>
      )}
    </div>
  );
}
