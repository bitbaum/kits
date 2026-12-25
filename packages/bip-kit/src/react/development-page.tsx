import { Fragment, type JSX } from "react";
import type { DevelopmentProfile } from "../development.js";
import { linkDevelopment, type LinkedChangeLine } from "../development-links.js";
import {
  ChangeAdvances,
  RoadmapTrail,
  linkedText,
  type developmentLinkLabels,
} from "./development-links.js";
import { safeHref } from "./inline.js";

export const developmentLabels = {
  roadmap: "Roadmap",
  changelog: "Changelog",
  home: "Back to the product",
  profile: "Full development profile",
  beta: "Beta — running, not released",
  source:
    "These records come from the canonical project profile. Planned work is not a delivery promise.",
  unavailable: "Development records are temporarily unavailable. Please try again shortly.",
  emptyRoadmap: "No roadmap items have been recorded yet.",
  emptyChangelog: "No changes have been recorded yet.",
  progress: "recorded progress",
  target: "Target",
};

/** Lines that follow each other under one heading. */
function underHeadings(lines: LinkedChangeLine[]) {
  const groups: { heading: string | null; lines: LinkedChangeLine[] }[] = [];
  for (const line of lines) {
    const last = groups.at(-1);
    if (last?.heading === line.heading) last.lines.push(line);
    else groups.push({ heading: line.heading, lines: [line] });
  }
  return groups;
}

export function DevelopmentPage({
  profile,
  section,
  homeHref = "/",
  profileHref,
  roadmapHref = "/roadmap",
  changelogHref = "/changelog",
  labels: suppliedLabels,
  linkLabels,
  statusLabels = {},
  headingLabels = {},
  formatDate = (date) => date,
}: {
  profile: DevelopmentProfile | null;
  section: "roadmap" | "changelog";
  homeHref?: string;
  /** The product's public profile. Left out, no link is drawn. */
  profileHref?: string;
  roadmapHref?: string;
  changelogHref?: string;
  /** The page's own words. An empty one is not drawn. */
  labels?: Partial<typeof developmentLabels>;
  /** The words between a goal and the changes that delivered it. */
  linkLabels?: Partial<typeof developmentLinkLabels>;
  /** The word for each status of a goal: `{ "in progress": "in Arbeit" }`. */
  statusLabels?: Record<string, string>;
  /** The word for each `###` heading of the changelog: `{ Added: "Neu" }`. */
  headingLabels?: Record<string, string>;
  formatDate?: (isoDate: string) => string;
}): JSX.Element | null {
  const labels = { ...developmentLabels, ...suppliedLabels };
  const linked = profile ? linkDevelopment(profile) : null;
  return (
    <article className="bp-development">
      <header>
        <a href={safeHref(homeHref) ?? "/"}>{labels.home}</a>
        {profile && <p className="bp-development-name">{profile.name}</p>}
        <h1>{labels[section]}</h1>
        {profile?.what && <p>{profile.what}</p>}
        {labels.beta && <p className="bp-development-meta">{labels.beta}</p>}
        <nav aria-label={labels.profile}>
          <a
            href={safeHref(roadmapHref) ?? "/roadmap"}
            aria-current={section === "roadmap" ? "page" : undefined}
          >
            {labels.roadmap}
          </a>
          <a
            href={safeHref(changelogHref) ?? "/changelog"}
            aria-current={section === "changelog" ? "page" : undefined}
          >
            {labels.changelog}
          </a>
          {profileHref && <a href={safeHref(profileHref) ?? "#"}>{labels.profile}</a>}
        </nav>
      </header>
      {!profile ? (
        <p role="status">{labels.unavailable}</p>
      ) : section === "roadmap" ? (
        linked && linked.goals.length ? (
          <ol className="bp-development-records">
            {linked.goals.map((goal) => (
              <li key={goal.anchor} id={goal.anchor}>
                <h2>{goal.title}</h2>
                <p className="bp-development-meta">
                  {goal.status && (statusLabels[goal.status] ?? goal.status)}
                  {goal.percent !== null && ` · ${goal.percent}% ${labels.progress}`}
                  {goal.targetDate && ` · ${labels.target}: ${goal.targetDate}`}
                </p>
                <RoadmapTrail
                  goal={goal}
                  changelogHref={changelogHref}
                  formatDate={formatDate}
                  labels={linkLabels}
                />
                {goal.source && (
                  <p>
                    <a href={safeHref(goal.source) ?? "#"}>Where this comes from</a>
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p>{labels.emptyRoadmap}</p>
        )
      ) : linked && linked.changes.length ? (
        <ol className="bp-development-records">
          {linked.changes.map((change) => (
            <li key={change.anchor} id={change.anchor}>
              <h2>
                <time dateTime={change.date}>{formatDate(change.date)}</time>
              </h2>
              {underHeadings(change.lines).map(({ heading, lines }, i) => (
                <Fragment key={i}>
                  {heading && <h3>{headingLabels[heading] ?? heading}</h3>}
                  {lines.map((line, j) => (
                    <p key={j} className="bp-development-entry">
                      {line.lead && <strong>{line.lead}</strong>}
                      {linkedText(line.text.slice(line.lead?.length ?? 0))}
                      <ChangeAdvances
                        advances={line.advances}
                        roadmapHref={roadmapHref}
                        labels={linkLabels}
                      />
                    </p>
                  ))}
                </Fragment>
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <p>{labels.emptyChangelog}</p>
      )}
      <footer>
        <p className="bp-development-meta">{labels.source}</p>
      </footer>
    </article>
  );
}
