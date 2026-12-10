import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, ArrowRight, Clock, Eye } from "lucide-react";
import { api, type AnalysisSummary } from "../../api";

interface AnalysisCardProps {
  className?: string;
}

// Simple native date formatting to avoid date-fns dependency
function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function AnalysisCard({ className = "" }: AnalysisCardProps) {
  const [latestAnalysis, setLatestAnalysis] = useState<AnalysisSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    api
      .analyses({ page: 1, per_page: 1, sort: "created_at", direction: "desc" })
      .then(({ data }) => {
        if (!cancelled) {
          setLatestAnalysis(data[0] || null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load analysis");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className={`home-analysis-card ${className}`} aria-busy="true">
        <div className="home-analysis-card-header">
          <FileText className="home-analysis-card-icon" size={20} aria-hidden="true" />
          <h3>Analysis</h3>
        </div>
        <div className="home-analysis-card-skeleton">
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line skeleton-text" />
          <div className="skeleton-line skeleton-text short" />
          <div className="skeleton-line skeleton-meta" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`home-analysis-card ${className}`}>
        <div className="home-analysis-card-header">
          <FileText className="home-analysis-card-icon" size={20} aria-hidden="true" />
          <h3>Analysis</h3>
        </div>
        <p className="home-analysis-error">Unable to load latest analysis.</p>
        <Link to="/hire-analysis" className="home-analysis-cta">
          <ArrowRight size={14} aria-hidden="true" /> Request Analysis
        </Link>
      </div>
    );
  }

  if (!latestAnalysis) {
    return (
      <div className={`home-analysis-card ${className}`}>
        <div className="home-analysis-card-header">
          <FileText className="home-analysis-card-icon" size={20} aria-hidden="true" />
          <h3>Analysis</h3>
        </div>
        <p className="home-analysis-empty">No analyses yet.</p>
        <Link to="/hire-analysis" className="home-analysis-cta">
          <ArrowRight size={14} aria-hidden="true" /> Request Your First Analysis
        </Link>
      </div>
    );
  }

  const statusLabels: Record<string, string> = {
    draft: "Draft",
    published: "Published",
    archived: "Archived",
  };

  const statusColors: Record<string, string> = {
    draft: "var(--amber-600)",
    published: "var(--green-600)",
    archived: "var(--slate-500)",
  };

  return (
    <div className={`home-analysis-card ${className}`}>
      <div className="home-analysis-card-header">
        <FileText className="home-analysis-card-icon" size={20} aria-hidden="true" />
        <h3>Analysis</h3>
      </div>

      <article className="home-analysis-content">
        <Link to={`/analysis/${latestAnalysis.id}`} className="home-analysis-link">
          <h4 className="home-analysis-title">{latestAnalysis.title}</h4>
          {latestAnalysis.summary && (
            <p className="home-analysis-summary">{latestAnalysis.summary}</p>
          )}
        </Link>

        <div className="home-analysis-meta">
          <span className="home-analysis-status" style={{ backgroundColor: statusColors[latestAnalysis.status] || "var(--slate-500)" }}>
            {statusLabels[latestAnalysis.status] || latestAnalysis.status}
          </span>
          <span className="home-analysis-date">
            <Clock size={12} aria-hidden="true" />
            {formatDate(latestAnalysis.created_at)}
          </span>
          {latestAnalysis.organisation && (
            <span className="home-analysis-org">
              <Eye size={12} aria-hidden="true" />
              {latestAnalysis.organisation.name}
            </span>
          )}
        </div>
      </article>

      <div className="home-analysis-actions">
        <Link to={`/analysis/${latestAnalysis.id}`} className="home-analysis-view-btn">
          View Analysis <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <Link to="/hire-analysis" className="home-analysis-cta">
          <ArrowRight size={14} aria-hidden="true" /> Request Analysis
        </Link>
      </div>
    </div>
  );
}