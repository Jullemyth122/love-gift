"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Collapsible disclosure card used inside the studio composer so dense sub-controls
 * (building blocks, music, photos, note design, occasion, email drafts) fold cleanly
 * and never bloat or jump the outer studio card.
 */
export function ComposerSection({
  title,
  summary,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  hasValue = false,
  actions,
  children,
}: {
  title: string;
  summary?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hasValue?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const toggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <div className={`composer-section${isOpen ? " is-open" : ""}${hasValue ? " has-value" : ""}`}>
      <div className="composer-section-head">
        <button
          type="button"
          className="composer-section-trigger"
          aria-expanded={isOpen}
          onClick={toggle}
        >
          {icon && <span className="composer-section-icon" aria-hidden="true">{icon}</span>}
          <span className="composer-section-title">{title}</span>
          {summary && <span className={`composer-section-badge${hasValue ? " is-active" : ""}`}>{summary}</span>}
          <ChevronDown size={15} className="composer-section-chevron" aria-hidden="true" />
        </button>
        {actions && <div className="composer-section-actions">{actions}</div>}
      </div>
      <div className="composer-section-collapse" aria-hidden={!isOpen}>
        <div className="composer-section-inner">
          <div className="composer-section-body">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
