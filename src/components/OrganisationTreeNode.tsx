import { ChevronRight, MoreHorizontal, Users, Group } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import type { Organisation } from "../api";
import OrganisationIdentity from "./OrganisationIdentity";

export interface OrganisationTreeNodeProps {
  organisation: Organisation;
  depth: number;
  childCount: number;
  collapsedIds: Set<number>;
  onToggle: (id: number) => void;
  searchTerm?: string;
  highlightedIds?: Set<number>;
  children?: OrganisationTreeNodeProps[];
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

export default function OrganisationTreeNode({
  organisation,
  depth,
  childCount,
  collapsedIds,
  onToggle,
  searchTerm = "",
  highlightedIds = new Set(),
  children = [],
}: OrganisationTreeNodeProps) {
  const isCollapsed = collapsedIds.has(organisation.id);
  const isHighlighted = highlightedIds.has(organisation.id);
  const hasChildren = childCount > 0 || children.length > 0;

  const indent = depth * 24; // 24px per level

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

  return (
    <li
      className={`organisation-tree-node ${isHighlighted ? "highlighted" : ""} ${organisation.status === "archived" ? "archived" : ""}`}
      style={{ paddingLeft: `${indent}px` }}
      data-organisation-id={organisation.id}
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
              aria-current={isHighlighted ? "true" : undefined}
            >
              {organisation.name}
            </Link>
          </div>
        </div>

        <span className="organisation-tree-node__type">{organisation.organisation_type.replace(/_/g, " ")}</span>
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
          <span className="organisation-tree-node__child-count" aria-label={`${childCount} child organisation${childCount === 1 ? "" : "s"}`}>
            {childCount}
          </span>
        )}

        <ActionsMenu organisation={organisation} onClose={() => {}} />
      </div>

      {!isCollapsed && hasChildren && children.length > 0 && (
        <ul
          id={`org-children-${organisation.id}`}
          className="organisation-tree-node__children"
          role="group"
          aria-label={`${organisation.name} children`}
        >
          {children.map((child) => (
            <OrganisationTreeNode
              key={child.organisation.id}
              {...child}
              collapsedIds={collapsedIds}
              onToggle={onToggle}
              searchTerm={searchTerm}
              highlightedIds={highlightedIds}
            />
          ))}
        </ul>
      )}
    </li>
  );
}