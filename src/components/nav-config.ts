import {
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  CreditCard,
  Dumbbell,
  Eye,
  FileText,
  GraduationCap,
  Home,
  Inbox,
  Layers,
  LayoutTemplate,
  Mail,
  MapPin,
  Network,
  Package,
  Pencil,
  PlayCircle,
  Settings,
  Sparkles,
  Star,
  Target,
  Trophy,
  UserCircle,
  Users,
  UsersRound,
  UserPlus,
  UserCheck,
  UserMinus,
  UserX,
  Volleyball,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";

export type SidebarLink = {
  path: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  /** coach + curator + admin — mirrors the app's ManagerRoute gate. */
  staffOnly?: boolean;
  /** curator + admin only — mirrors PlatformStaffRoute (the platform inbox). */
  platformStaffOnly?: boolean;
  badge?: React.ReactNode;
};

export type SidebarGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  items: SidebarLink[];
  staffOnly?: boolean;
  adminOnly?: boolean;
  platformStaffOnly?: boolean;
};

export const homeLink: SidebarLink = { path: "/", label: "Home", icon: Home };

export const navGroups: SidebarGroup[] = [
  {
    id: "development",
    label: "Development",
    icon: GraduationCap,
    items: [
      { path: "/skills", label: "Skills", icon: Target },
      { path: "/drills", label: "Drills", icon: Dumbbell },
      { path: "/videos", label: "Videos", icon: PlayCircle },
      { path: "/analyses", label: "Analysis", icon: FileText },
      { path: "/hire-analysis", label: "Hire Analysis", icon: Sparkles },
    ],
  },
  {
    id: "training_management",
    label: "Training Management",
    icon: ClipboardList,
    items: [
      { path: "/training", label: "Sessions", icon: ClipboardList },
      { path: "/training/templates", label: "Templates", icon: LayoutTemplate },
      { path: "/training/plans", label: "Plans", icon: UsersRound },
      { path: "/training/series", label: "Series", icon: ClipboardList },
      { path: "/schedule", label: "Schedule", icon: CalendarDays },
    ],
  },
  {
    id: "community",
    label: "Community & Events",
    icon: Network,
    items: [
      {
        path: "/players",
        label: "Players",
        icon: Users,
        // ManagerRoute lets a coach manage the catalogue, so the link must
        // follow the route gate rather than the narrower platform-staff gate.
        staffOnly: true,
      },
      {
        path: "/coaches",
        label: "Coaches",
        icon: Volleyball,
        staffOnly: true,
      },
      { path: "/organisations", label: "Organisations", icon: Building2 },
      { path: "/groups", label: "Groups", icon: UsersRound },
      { path: "/locations", label: "Locations", icon: MapPin },
      { path: "/tournaments", label: "Tournaments", icon: Trophy },
    ],
  },
  {
    id: "assessments",
    label: "Assessments",
    icon: Layers,
    staffOnly: true,
    items: [
      { path: "/assessments", label: "Assessments", icon: Star },
      {
        path: "/assessment-sessions",
        label: "Assessment sessions",
        icon: CalendarDays,
      },
      {
        path: "/ranking-consolidations",
        label: "Ranking consolidations",
        icon: Trophy,
      },
      {
        path: "/assessment-definitions",
        label: "Assessment definitions",
        icon: ClipboardList,
      },
    ],
  },
  {
    id: "analysis_group",
    label: "Analysis",
    icon: FileText,
    items: [
      { path: "/hire-analysis", label: "Hire Analysis", icon: Sparkles },
      {
        path: "/admin/analysis-requests",
        label: "Analysys Requests",
        icon: ClipboardList,
        platformStaffOnly: true,
      },
      { path: "/analyses", label: "Analysis", icon: FileText },
      {
        path: "/my/analysis-requests",
        label: "My Analysis Requests",
        icon: ClipboardList,
      },
      {
        path: "/settings/analysis-packages",
        label: "Analysis Packages",
        icon: Package,
        platformStaffOnly: true,
      },
      {
        path: "/assessment-sessions",
        label: "Assessment sessions",
        icon: CalendarDays,
      },
      {
        path: "/ranking-consolidations",
        label: "Ranking consolidations",
        icon: Trophy,
      },
    ],
  },
  {
    id: "social",
    label: "Social",
    icon: Users,
    items: [
      { path: "/messages", label: "Messages", icon: MessageCircle },
      { path: "/playing-availability", label: "My Availability", icon: CalendarCheck },
      { path: "/people", label: "Discover People", icon: Users },
      { path: "/friends", label: "Friends", icon: UserCheck },
      { path: "/friend-requests", label: "Friend Requests", icon: UserPlus },
      { path: "/followers", label: "Followers", icon: UsersRound },
      { path: "/following", label: "Following", icon: UserMinus },
      { path: "/blocked", label: "Blocked", icon: UserX },
    ],
  },
];

export const userGroup: SidebarGroup = {
  id: "user",
  label: "User",
  icon: UserCircle,
  items: [
    { path: "/identity", label: "Identity", icon: UsersRound },
    {
      path: "/public-profile/edit",
      label: "Edit public profile",
      icon: Pencil,
    },
    { path: "/profiles/:slug", label: "View public profile", icon: Eye },
    { path: "/settings", label: "Settings", icon: Settings, adminOnly: true },
    {
      // The inbox route is gated by PlatformStaffRoute (curator + admin), one
      // step wider than the admin-only Settings dashboard, so it gets its own
      // entry rather than living behind a Settings link a curator cannot open.
      path: "/settings/contact-messages",
      label: "Contact Messages",
      icon: Inbox,
      platformStaffOnly: true,
    },
    { path: "/account", label: "Account", icon: UserCircle },
    { path: "/subscribe", label: "Plans & pricing", icon: Sparkles },
    { path: "/billing", label: "Billing", icon: CreditCard },
    {
      path: "/settings/subscriptions",
      label: "Subscriptions",
      icon: CreditCard,
      adminOnly: true,
    },
  ],
};

export const tournamentsLink: SidebarLink = {
  path: "/tournaments",
  label: "Tournaments",
  icon: Trophy,
};

export const hireAnalysisLink: SidebarLink = {
  path: "/hire-analysis",
  label: "Hire Analysis",
  icon: Sparkles,
};

export const contactLink: SidebarLink = {
  path: "/contact",
  label: "Contact",
  icon: Mail,
};

export const peopleLink: SidebarLink = {
  path: "/people",
  label: "Discover People",
  icon: Users,
};

export const mobileBottomNavLinks: SidebarLink[] = [
  { path: "/", label: "Home", icon: Home },
  { path: "/drills", label: "Drills", icon: Dumbbell },
  { path: "/training", label: "Training", icon: ClipboardList },
  { path: "/tournaments", label: "Tournaments", icon: Trophy },
  { path: "/hire-analysis", label: "Hire Analysis", icon: Sparkles },
  { path: "/people", label: "Discover People", icon: Users },
];
