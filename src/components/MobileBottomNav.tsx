import { NavLink } from "react-router-dom";
import { mobileBottomNavLinks } from "./nav-config";

export default function MobileBottomNav() {
  return (
    <nav className="mobile-bottom-nav" aria-label="Primary mobile navigation">
      {mobileBottomNavLinks.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          className={({ isActive }) =>
            isActive
              ? "mobile-bottom-nav-link active"
              : "mobile-bottom-nav-link"
          }
        >
          <Icon size={19} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
