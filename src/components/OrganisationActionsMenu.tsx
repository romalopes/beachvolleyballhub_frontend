import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Organisation } from "../api";

/**
 * The actions a directory row offers (issue #288 Plan 2 Phase 3). Extracted here
 * because the row and the retired recursive node both used to carry a private
 * copy that had drifted; there is now exactly one menu, and the page decides
 * what each action *does* while this component decides what is *offered*.
 *
 * Offered is permission-driven, mirroring the server: `can_edit` gates Edit and
 * the archive/restore pair, `can_delete` gates Delete, and an unsupported action
 * is never rendered rather than rendered and refused.
 */
export type OrganisationRowAction = "view" | "edit" | "archive" | "restore" | "delete";

interface Props {
  organisation: Organisation;
  /** Fired when the user picks an action; the page owns the effect. */
  onAction: (action: OrganisationRowAction) => void;
}

export default function OrganisationActionsMenu({ organisation, onAction }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Dismiss on outside click or Escape, so the menu never traps the keyboard or
  // lingers over a row the pointer has moved on from.
  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const run = (action: OrganisationRowAction) => {
    setIsOpen(false);
    onAction(action);
  };

  const items: Array<{ action: OrganisationRowAction; label: string; destructive?: boolean }> = [
    { action: "view", label: "View" },
  ];
  if (organisation.can_edit) {
    items.push({ action: "edit", label: "Edit" });
    if (organisation.status === "active") {
      items.push({ action: "archive", label: "Archive", destructive: true });
    } else if (organisation.status === "archived") {
      items.push({ action: "restore", label: "Restore" });
    }
  }
  if (organisation.can_delete) {
    items.push({ action: "delete", label: "Delete", destructive: true });
  }

  return (
    // stopPropagation keeps a menu interaction from doubling as the row's
    // navigation click (IDENTITY_285: keep row navigation separate from menus).
    <div
      ref={containerRef}
      className="organisation-tree-node__actions"
      role="menu"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        className="organisation-tree-node__actions-trigger"
        aria-label={`Actions for ${organisation.name}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen(!isOpen);
        }}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="organisation-tree-node__actions-menu" role="menu">
          {items.map((item) => (
            <button
              key={item.action}
              role="menuitem"
              className={`organisation-tree-node__action-item${
                item.destructive ? " organisation-tree-node__action-item--destructive" : ""
              }`}
              onClick={() => run(item.action)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
