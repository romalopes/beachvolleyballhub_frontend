import { Link } from "react-router-dom";
import { Activity, ClipboardList, Database, Receipt, ShieldCheck, Tags, Target, Dumbbell, FileText, Shield, PlayCircle, Settings, Mail, Package, Globe } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import SettingsLayout from "../../components/settings/SettingsLayout";

const RESOURCES = [
  {
    to: "/admin/analysis-requests",
    label: "Manage Analysis Requests",
    desc: "Triage hired analyses, assign coaches and follow production.",
    icon: ClipboardList,
  },
  {
    to: "/settings/analysis-packages",
    label: "Analysis Packages",
    desc: "Manage the analysis packages available for hire.",
    icon: Package,
  },
  {
    to: "/settings/invoices",
    label: "Invoices",
    desc: "Filter analysis-request invoices and email the PDF copy.",
    icon: Receipt,
  },
  {
    to: "/settings/contact-messages",
    label: "Contact Messages",
    desc: "Read, search and archive public contact enquiries.",
    icon: Mail,
  },
  {
    to: "/settings/disciplines",
    label: "Disciplines",
    desc: "Manage skill disciplines.",
    icon: Tags,
  },
  {
    to: "/settings/skills",
    label: "Skills",
    desc: "Manage skills taught in drills.",
    icon: Target,
  },
  {
    to: "/settings/video-categories",
    label: "Video Categories",
    desc: "Manage the sections of the video library.",
    icon: PlayCircle,
  },
  {
    to: "/settings/video-tags",
    label: "Video Tags",
    desc: "Manage the tags coaches can attach to videos.",
    icon: Tags,
  },
  {
    to: "/settings/countries",
    label: "Countries",
    desc: "Manage the country catalogue for locations and organisations.",
    icon: Globe,
  },
  {
    to: "/settings/drills",
    label: "Drills",
    desc: "Manage drills and their attributes.",
    icon: Dumbbell,
  },
  {
    to: "/settings/logs",
    label: "Logs",
    desc: "View audit trail of application activity.",
    icon: FileText,
  },
  {
    to: "/settings/configuration",
    label: "Configuration",
    desc: "Global settings: log persistence and email test mode.",
    icon: Settings,
  },
  {
    to: "/settings/api-health",
    label: "API Health",
    desc: "Probe the Rails API: system, auth, security guards and domain data.",
    icon: Activity,
  },
  {
    to: "/admin/users",
    label: "Admin",
    desc: "Manage user accounts and roles.",
    icon: Shield,
  },
];

export default function SettingsDashboard() {
  const { user } = useAuth();
  if (!user?.roles?.includes("admin")) {
    return (
      <div className="page">
        <div className="admin-error">Not authorized.</div>
      </div>
    );
  }

  return (
    <SettingsLayout
      title="Settings"
      description="Manage application data. Only admins can access these pages."
      hero={{
        eyebrow: "Admin console",
        highlights: [
          { icon: ShieldCheck, label: "Admins only" },
          { icon: Database, label: "Manage app data" },
          { icon: Activity, label: "Health and logs" },
        ],
        highlightsLabel: "Settings console features",
        theme: "library-hero--settings",
      }}
    >
      <div className="settings-grid">
        {RESOURCES.map((r) => {
          const Icon = r.icon;
          return (
            <Link key={r.to} to={r.to} className="settings-card">
              <span className="settings-card-icon">
                <Icon size={20} />
              </span>
              <span className="settings-card-title">{r.label}</span>
              <span className="settings-card-desc">{r.desc}</span>
            </Link>
          );
        })}
      </div>
    </SettingsLayout>
  );
}
