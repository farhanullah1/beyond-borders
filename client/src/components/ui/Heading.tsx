import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon, type IconName } from "./Icon";

/** Section colours (see "section colours" in index.css). */
export type Tone = "blue" | "sky" | "green" | "red" | "gold" | "navy";

/**
 * A heading's own button: pill-shaped, in the section's colour, with an arrow in a dot.
 * Everyday buttons are squarish, so these always read as "this section's action".
 */
export function HeadingButton({ to, onClick, tone, children, disabled }: { to?: string; onClick?: () => void; tone?: Tone; children: ReactNode; disabled?: boolean }) {
  const inner = (
    <>
      {children}
      <span className="bb-sh-btn-dot" aria-hidden="true">
        <Icon name="arrow" className="h-3.5 w-3.5" strokeWidth={2.6} />
      </span>
    </>
  );
  if (to) {
    return (
      <Link to={to} className="bb-sh-btn" data-tone={tone}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="bb-sh-btn" data-tone={tone}>
      {inner}
    </button>
  );
}

/** A section heading: icon chip in the section's colour, a heavy title, and its own button. */
export function SectionHeading({
  id,
  tone = "blue",
  icon,
  title,
  sub,
  action,
  as: Tag = "h2",
  className = "",
}: {
  id?: string;
  tone?: Tone;
  icon: IconName;
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={`bb-sh ${className}`} data-tone={tone}>
      <span className="bb-sh-icon" aria-hidden="true">
        <Icon name={icon} className="h-[22px] w-[22px]" strokeWidth={2.1} />
      </span>
      <div className="bb-sh-text">
        <Tag id={id} className="bb-sh-title">
          {title}
        </Tag>
        {sub && <p className="bb-sh-sub">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** The header at the top of a page: dotted panel, the section's colour on top, its icon chip. */
export function PageHeader({
  tone = "blue",
  icon,
  title,
  children,
  actions,
  back,
  className = "",
}: {
  tone?: Tone;
  icon: IconName;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
  className?: string;
}) {
  return (
    <header className={`bb-ph ${className}`} data-tone={tone}>
      <div className="bb-ph-main">
        <span className="bb-ph-icon" aria-hidden="true">
          <Icon name={icon} className="h-6 w-6 md:h-7 md:w-7" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          {back && (
            <Link to={back.to} className="bb-ph-back">
              {back.label}
            </Link>
          )}
          <h1>{title}</h1>
          {children && <div className="mt-2 max-w-2xl [&_p]:m-0">{children}</div>}
        </div>
      </div>
      {actions && <div className="bb-ph-actions">{actions}</div>}
    </header>
  );
}
