import type { DashboardStats, PublicProfileDashboard as DashboardData } from "../../api";

function StatCards({ stats }: { stats: DashboardStats }) {
  return <div className="dashboard-stat-grid">
    <div><strong>{stats.total}</strong><span>Visible records</span></div>
    <div><strong>{stats.official}</strong><span>Official</span></div>
    <div><strong>{stats.self_reported}</strong><span>Self-reported</span></div>
    <div><strong>{stats.upcoming}</strong><span>Upcoming</span></div>
  </div>;
}

function ActivityChart({ stats }: { stats: DashboardStats }) {
  const years = Object.entries(stats.activity_by_year).sort(([a], [b]) => a.localeCompare(b));
  if (!years.length) return <p>No dated public activity to chart.</p>;
  const max = Math.max(...years.map(([, count]) => count), 1);
  return <div className="dashboard-activity" aria-label="Visible activity by year">
    <h3>Activity by year</h3>
    {years.map(([year, count]) => <div className="dashboard-activity__row" key={year}>
      <span>{year}</span><div className="dashboard-activity__track" aria-hidden="true">
        <span style={{ width: `${(count / max) * 100}%` }} /></div><strong>{count}</strong>
    </div>)}
  </div>;
}

function RoleDashboard({ title, stats }: { title: string; stats: DashboardStats }) {
  return <section className="dashboard-role">
    <h2>{title}</h2><StatCards stats={stats} />
    {!!stats.skill_levels?.length && <div className="dashboard-skill-levels"><h3>Official skill level</h3>
      {stats.skill_levels.map((skill) => <p key={skill.player_profile_id}>
        <strong>{skill.display_name}: {skill.level}</strong>
        {skill.score != null && <span> · {skill.score}/100</span>}
        {skill.source_name && <span> · Source: {skill.source_name}</span>}
      </p>)}</div>}
    {!!Object.keys(stats.by_kind).length && <ul className="dashboard-kind-list" aria-label="Records by kind">
      {Object.entries(stats.by_kind).sort(([a], [b]) => a.localeCompare(b)).map(([kind, count]) =>
        <li key={kind}><span>{kind.replaceAll("_", " ")}</span><strong>{count}</strong></li>)}
    </ul>}
    <ActivityChart stats={stats} />
  </section>;
}

export function PublicProfileDashboard({ dashboard }: { dashboard: DashboardData }) {
  return <div className="public-profile-dashboard">
    <p className="dashboard-provenance">Totals include only records visible on this profile. Official and self-reported history is never merged into a single verified count.</p>
    {dashboard.player && <RoleDashboard title="Player dashboard" stats={dashboard.player} />}
    {dashboard.coach && <RoleDashboard title="Coach dashboard" stats={dashboard.coach} />}
    {!dashboard.player && !dashboard.coach && <p>No player or coach portfolio is attached to this account.</p>}
    <section className="dashboard-role"><h2>Profile summary</h2><StatCards stats={dashboard.totals} />
      <p>{dashboard.public_locations_count} public account location{dashboard.public_locations_count === 1 ? "" : "s"}</p>
    </section>
  </div>;
}
