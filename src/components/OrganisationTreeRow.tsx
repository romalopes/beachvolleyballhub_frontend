import { ChevronRight, MoreHorizontal, Users, Group } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import type { Organisation } from "../api";
import OrganisationIdentity from "./OrganisationIdentity";

export interface OrganisationTreeRowProps {
  row: Organisation & {
    isCollapsed: boolean;
    isMatch: boolean;
    isFocused: boolean;
  };
  onToggle: (id: number) => void;
  onSelect: (slug: string) => void;
}

function ActionsMenu({
  organisation,
  onClose,
}: {
  organisation: Organisation;
  onClose: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const handleAction = (action: () => void) => {
    action();
    setIsOpen(false);
    onClose();
  };

  return (
    <div className="organisation-tree-node__actions" role="menu">
      <button
        type="button"
        className="organisation-tree-node__actions-trigger"
        aria-label={`Actions for ${organisation.name}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={() => setIsOpen(!isOpen)}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="organisation-tree-node__actions-menu" role="menu">
          <button
            role="menuitem"
            className="organisation-tree-node__action-item"
            onClick={() => handleAction(() => (window.location.href = `/organisations/${organisation.slug}`))}
          >
            View
          </button>
          {organisation.can_edit && (
            <>
              <button
                role="menuitem"
                className="organisation-tree-node__action-item"
                onClick={() => handleAction(() => (window.location.href = `/organisations/${organisation.slug}?edit=1`))}
              >
                Edit
              </button>
              {organisation.status === "active" && (
                <button
                  role="menuitem"
                  className="organisation-tree-node__action-item organisation-tree-node__action-item--destructive"
                  onClick={() => handleAction(() => { /* archive action */ })}
                >
                  Archive
                </button>
              )}
              {organisation.status === "archived" && (
                <button
                  role="menuitem"
                  className="organisation-tree-node__action-item"
                  onClick={() => handleAction(() => { /* restore action */ })}
                >
                  Restore
                </button>
              )}
            </>
          )}
          {organisation.can_delete && (
            <button
              role="menuitem"
              className="organisation-tree-node__action-item organisation-tree-node__action-item--destructive"
              onClick={() => handleAction(() => { /* delete action */ })}
            >
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function OrganisationTreeRow({
  row,
  onToggle,
  onSelect,
}: OrganisationTreeRowProps) {
  const organisation = row;
  const isCollapsed = row.isCollapsed;
  const isHighlighted = row.isMatch;
  const isFocused = row.isFocused;
  const hasChildren = organisation.child_count > 0;

  const indent = organisation.depth * 24; // 24px per level

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onToggle(organisation.id);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onToggle(organisation.id);
    }
  };

  const handleRowClick = (e: React.MouseEvent) => {
    // Only navigate if the click didn't originate from the expand button or actions menu
    if ((e.target as HTMLElement).closest("button")) return;
    onSelect(organisation.slug);
  };

  return (
    <li
      className={`organisation-tree-node ${isFocused ? "focused" : ""} ${isHighlighted ? "highlighted" : ""} ${organisation.status === "archived" ? "archived" : ""}`}
      style={{ paddingLeft: `${indent}px` }}
      data-organisation-id={organisation.id}
      onClick={handleRowClick}
    >
      <div className="organisation-tree-node__row">
        <div className="organisation-tree-node__org-col">
          {hasChildren && (
            <button
              type="button"
              className="organisation-tree-node__expand"
              onClick={handleToggle}
              onKeyDown={handleKeyDown}
              aria-expanded={!isCollapsed}
              aria-controls={`org-children-${organisation.id}`}
              aria-label={isCollapsed ? `Expand ${organisation.name}` : `Collapse ${organisation.name}`}
            >
              <ChevronRight
                size={14}
                className={isCollapsed ? "collapsed" : "expanded"}
                aria-hidden="true"
              />
            </button>
          )}

          <div className="organisation-tree-node__content">
            <OrganisationIdentity
              logoUrl={organisation.logo_url}
              logoAttached={organisation.logo_attached}
              acronym={organisation.acronym}
            />

            <Link
              to={`/organisations/${organisation.slug}`}
              className="organisation-tree-node__name"
              onClick={(e) => e.stopPropagation()}
              aria-current={isFocused ? "true" : undefined}
            >
              {organisation.name}
            </Link>
          </div>
        </div>

        <span className="organisation-tree-node__type">
          {organisation.organisation_type.replace(/_/g, " ")}
        </span>
        <span className={`organisation-tree-node__status ${organisation.status}`}>
          <span className="organisation-tree-node__status-dot" aria-hidden="true" />
          {organisation.status_label}
        </span>

        <span className="organisation-tree-node__count" aria-label={`${organisation.member_count} members`}>
          <Users size={14} aria-hidden="true" />
          {organisation.member_count}
        </span>

        <span className="organisation-tree-node__count" aria-label={`${organisation.group_count} groups`}>
          <Group size={14} aria-hidden="true" />
          {organisation.group_count}
        </span>

        {hasChildren && (
          <span className="organisation-tree-node__child-count" aria-label={`${organisation.child_count} child organisation${organisation.child_count === 1 ? "" : "s"}`}>
            {organisation.child_count}
          </span>
        )}

        <ActionsMenu organisation={organisation} onClose={() => {}} />
      </div>
    </li>
  );
}