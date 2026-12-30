import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { botCharacterSrc, botSignatureColor, matchKnownBotCharacter } from "@/lib/grove/bot-characters";
import {
  accountStatusLabel,
  accountTypeLabel,
  accountFingerprint,
  filterAccounts,
  formatCost,
  formatPacific,
  formatPacificDate,
  groupProjectsByBot,
  needsYouItems,
  projectFingerprint,
  projectNeedsYou,
  projectTypeLabel,
  sortAccounts,
  type ProjectFeed,
  type ProjectTrackerAccount,
  type ProjectTrackerBot,
  type ProjectTrackerProject,
} from "@/lib/grove/projects";
import { useProjectsFeed } from "@/lib/grove/use-projects";
import { fieldClass } from "./ui";
import { ProjectStageIcon } from "./project-stage-icons";

export function ProjectsPage() {
  const { status, error, feed, previous, changed, reload } = useProjectsFeed();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6" data-projects-page="true">
      <header>
        <p className="text-xs uppercase tracking-[0.18em] text-mute">Projects</p>
        <h1 className="font-display text-4xl">What the bots are building</h1>
        <p className="mt-1 max-w-2xl text-sm text-mute">
          Project stage, blockers, and the accounts those projects use. Needs you items can be dismissed or answered.
        </p>
      </header>
      {status === "pages" ? (
        <p className="rounded-3xl bg-paper p-5 text-sm text-mute shadow-card">
          This published copy waits for the live Grove app to sync projects.
        </p>
      ) : null}
      {status === "error" ? <p className="text-sm text-clay">{error}</p> : null}
      {status === "loading" ? <div className="h-40 rounded-3xl bg-paper shadow-card" /> : null}
      {status === "ready" || status === "pages" ? (
        <>
          <NeedsYouStrip feed={feed} previous={previous} animate={changed} onChanged={reload} />
          <BotGroups feed={feed} previous={previous} animate={changed} />
          <AccountsTable feed={feed} previous={previous} animate={changed} />
        </>
      ) : null}
    </div>
  );
}

function NeedsYouStrip({
  feed,
  previous,
  animate,
  onChanged,
}: {
  feed: ProjectFeed;
  previous: ProjectFeed | null;
  animate: boolean;
  onChanged: () => Promise<void>;
}) {
  const reduce = useReducedMotion();
  const items = needsYouItems(feed);
  const previousIds = new Set(previous ? needsYouItems(previous).map((item) => item.blockerId) : []);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");

  const runAction = async (blockerId: string, action: "dismiss" | "confirm" | "not_necessary") => {
    setBusyId(blockerId);
    setActionError("");
    try {
      const response = await fetch("/api/projects/needs-you", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ blockerId, action }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not update that item.");
      await onChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update that item.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="rounded-3xl bg-paper p-4 shadow-card sm:p-5" data-needs-you="true">
      <div className="flex items-center gap-2">
        <span className="inline-flex size-2.5 rounded-full bg-clay" aria-hidden="true" />
        <h2 className="font-display text-2xl">Needs you</h2>
      </div>
      {items.length === 0 ? <p className="mt-3 text-sm text-mute">Nothing needs you.</p> : null}
      {actionError ? <p className="mt-2 text-sm text-clay">{actionError}</p> : null}
      <ul className="mt-3 space-y-2">
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const entering = animate && previous != null && !previousIds.has(item.blockerId);
            return (
              <motion.li
                key={item.blockerId}
                layout={!reduce}
                initial={reduce || !entering ? false : { opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 1 } : { opacity: 0, y: -10 }}
                transition={{ duration: reduce ? 0 : entering ? 0.22 : 0.18, ease: "easeOut" }}
                className="flex items-start gap-3 rounded-2xl bg-sand px-3 py-3"
                data-needs-you-item={item.blockerId}
              >
                <BotAvatar botId={item.botId} name={item.botName} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {item.projectName}
                    <span className="ml-2 rounded-full bg-clay px-2 py-0.5 text-[11px] font-medium text-paper">Needs you</span>
                  </p>
                  <p className="mt-1 text-sm text-ink">{item.summary}</p>
                  <p className="mt-1 text-xs text-mute">
                    {item.botName} · Opened {formatPacific(item.openedAt)} PT
                  </p>
                  {item.error ? <p className="mt-1 text-xs text-clay">Could not deliver that answer: {item.error}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="h-9 rounded-full bg-teal px-3 text-xs font-medium text-paper disabled:opacity-40"
                      disabled={busyId === item.blockerId}
                      data-needs-you-confirm={item.blockerId}
                      onClick={() => void runAction(item.blockerId, "confirm")}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className="h-9 rounded-full bg-paper px-3 text-xs font-medium text-ink shadow-card disabled:opacity-40"
                      disabled={busyId === item.blockerId}
                      data-needs-you-not-necessary={item.blockerId}
                      onClick={() => void runAction(item.blockerId, "not_necessary")}
                    >
                      Not necessary
                    </button>
                    <button
                      type="button"
                      className="h-9 rounded-full px-3 text-xs text-mute hover:text-ink disabled:opacity-40"
                      disabled={busyId === item.blockerId}
                      data-needs-you-dismiss={item.blockerId}
                      onClick={() => void runAction(item.blockerId, "dismiss")}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function BotGroups({
  feed,
  previous,
  animate,
}: {
  feed: ProjectFeed;
  previous: ProjectFeed | null;
  animate: boolean;
}) {
  const groups = groupProjectsByBot(feed);
  if (groups.length === 0) {
    return (
      <section className="rounded-3xl bg-paper p-5 shadow-card">
        <h2 className="font-display text-2xl">Projects</h2>
        <p className="mt-2 text-sm text-mute">No projects have synced yet.</p>
      </section>
    );
  }
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <BotGroup
          key={group.bot.id}
          bot={group.bot}
          projects={group.projects}
          previous={previous}
          animate={animate}
        />
      ))}
    </div>
  );
}

export function BotGroup({
  bot,
  projects,
  previous,
  animate,
}: {
  bot: ProjectTrackerBot;
  projects: ProjectTrackerProject[];
  previous: ProjectFeed | null;
  animate: boolean;
}) {
  const reduce = useReducedMotion();
  const previousProjects = new Map((previous?.projects ?? []).map((project) => [project.id, project]));
  return (
    <section className="rounded-3xl bg-paper p-4 shadow-card sm:p-5" data-bot-group={bot.id}>
      <header className="flex items-center gap-3">
        <BotAvatar botId={bot.id} name={bot.name} size={44} />
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-none">{bot.name}</h2>
          {bot.previousNames.length ? (
            <p className="mt-1 text-xs text-mute">Previously {bot.previousNames.join(", ")}</p>
          ) : null}
        </div>
      </header>
      <ul className="mt-4 space-y-3">
        {projects.map((project) => (
          <motion.li key={project.id} layout={!reduce}>
            <ProjectRow
              project={project}
              previous={previousProjects.get(project.id) ?? null}
              animate={animate}
            />
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

export function ProjectRow({
  project,
  previous,
  animate,
}: {
  project: ProjectTrackerProject;
  previous: ProjectTrackerProject | null;
  animate: boolean;
}) {
  const reduce = useReducedMotion();
  const changed = Boolean(animate && previous && projectFingerprint(previous) !== projectFingerprint(project));
  const needsYou = projectNeedsYou(project);
  return (
    <motion.article
      className="relative overflow-hidden rounded-2xl bg-cream px-3 py-3 sm:px-4"
      data-project-row={project.id}
      animate={
        reduce || !changed
          ? { backgroundColor: "rgba(243, 238, 228, 1)" }
          : { backgroundColor: ["rgba(215, 239, 233, 1)", "rgba(243, 238, 228, 1)"] }
      }
      transition={{ duration: reduce || !changed ? 0 : 0.9, ease: "easeOut" }}
    >
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{project.name}</h3>
            <span className="text-xs text-mute">{projectTypeLabel(project.type)}</span>
            <StatusChip status={project.status} />
            {project.blocked ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[11px] text-clay">
                <span aria-hidden="true">⚑</span>
                Blocked
              </span>
            ) : null}
            {needsYou ? (
              <span className="rounded-full bg-clay px-2 py-0.5 text-[11px] font-medium text-paper">Needs you</span>
            ) : null}
            {project.confidence === "inferred" ? (
              <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-mute">inferred</span>
            ) : null}
          </div>
          {project.nextStep ? <p className="mt-2 text-sm text-ink">Next: {project.nextStep}</p> : null}
          <p className="mt-1 text-xs text-mute">Last activity {formatPacific(project.lastActivityAt)} PT</p>
        </div>
        <div>
          <p className="mb-1 text-[11px] uppercase tracking-[0.16em] text-mute">Project stage</p>
          <ProjectStageStepper
            stages={project.projectStages}
            current={project.projectStage}
            previous={previous?.projectStage ?? project.projectStage}
            animate={changed}
          />
        </div>
      </div>
    </motion.article>
  );
}

export function ProjectStageStepper({
  stages,
  current,
  previous,
  animate,
}: {
  stages: string[];
  current: string;
  previous: string;
  animate: boolean;
}) {
  const reduce = useReducedMotion();
  const currentIndex = Math.max(0, stages.indexOf(current));
  const previousIndex = Math.max(0, stages.indexOf(previous));
  const last = Math.max(stages.length - 1, 1);
  const fill = currentIndex / last;
  const fromFill = previousIndex / last;
  const marker = currentIndex / last;
  const fromMarker = previousIndex / last;
  const shouldMove = Boolean(animate && previous !== current && !reduce);

  const inset = stages.length > 1 ? 50 / stages.length : 50;

  return (
    <div className="w-full" data-project-stage-stepper="true" aria-label={`Project stage ${current}`}>
      <div className="relative">
        <div
          className="absolute top-3 h-1 -translate-y-1/2 rounded-full bg-line sm:top-5"
          style={{ left: `${inset}%`, right: `${inset}%` }}
        />
        <motion.div
          className="absolute top-3 h-1 -translate-y-1/2 rounded-full bg-teal sm:top-5"
          style={{ left: `${inset}%` }}
          initial={shouldMove ? { width: `calc((100% - ${inset * 2}%) * ${fromFill})` } : false}
          animate={{ width: `calc((100% - ${inset * 2}%) * ${fill})` }}
          transition={{ duration: shouldMove ? 0.5 : 0, ease: "easeOut" }}
        />
        <motion.div
          className="absolute top-3 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-deep shadow-card sm:top-5"
          initial={shouldMove ? { left: `calc(${inset}% + (100% - ${inset * 2}%) * ${fromMarker})` } : false}
          animate={{ left: `calc(${inset}% + (100% - ${inset * 2}%) * ${marker})` }}
          transition={{ duration: shouldMove ? 0.45 : 0, ease: "easeOut" }}
        />
        <ol className="relative flex justify-between gap-1">
          {stages.map((stage, index) => {
            const tone = index < currentIndex ? "complete" : index === currentIndex ? "current" : "future";
            const becameCurrent = shouldMove && stage === current;
            return (
              <li key={`${stage}-${index}`} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <motion.div
                  initial={becameCurrent ? { scale: 0.92 } : false}
                  animate={{ scale: 1 }}
                  transition={{ duration: becameCurrent ? 0.2 : 0, ease: "easeOut" }}
                >
                  <ProjectStageIcon stage={stage} tone={tone} size={24} className="sm:hidden" />
                  <ProjectStageIcon stage={stage} tone={tone} size={40} className="hidden sm:block" />
                </motion.div>
                <span
                  className={cn(
                    "max-w-full text-center text-[10px] leading-tight sm:text-xs",
                    tone === "current" ? "font-medium text-ink" : "text-mute",
                  )}
                >
                  {stage}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function AccountsTable({
  feed,
  previous,
  animate,
}: {
  feed: ProjectFeed;
  previous: ProjectFeed | null;
  animate: boolean;
}) {
  const [query, setQuery] = useState("");
  const projectName = useMemo(() => new Map(feed.projects.map((project) => [project.id, project.name])), [feed.projects]);
  const rows = sortAccounts(filterAccounts(feed.accounts, feed.projects, query));
  const previousAccounts = new Map((previous?.accounts ?? []).map((account) => [account.id, account]));

  return (
    <section className="rounded-3xl bg-paper p-4 shadow-card sm:p-5" data-accounts-table="true">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl">Accounts & Domains</h2>
          <p className="mt-1 text-sm text-mute">Trials ending soonest come first.</p>
        </div>
        <label className="block w-full sm:max-w-xs">
          <span className="sr-only">Search accounts</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search service, handle, type, project"
            className={fieldClass}
            data-account-search="true"
          />
        </label>
      </div>
      <div className="mt-4 overflow-x-auto pb-2">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-[0.12em] text-mute">
            <tr>
              <th className="px-2 py-2 font-medium">Service</th>
              <th className="px-2 py-2 font-medium">Handle or URL</th>
              <th className="px-2 py-2 font-medium">Type</th>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 font-medium">Linked projects</th>
              <th className="px-2 py-2 font-medium">Cost</th>
              <th className="px-2 py-2 font-medium">Trial end</th>
              <th className="px-2 py-2 font-medium">Renewal</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-2 py-4 text-mute" colSpan={8}>
                  {query.trim() ? "No accounts match that search." : "No accounts have synced yet."}
                </td>
              </tr>
            ) : (
              rows.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  projectName={projectName}
                  previous={previousAccounts.get(account.id) ?? null}
                  animate={animate && !query.trim()}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AccountRow({
  account,
  projectName,
  previous,
  animate,
}: {
  account: ProjectTrackerAccount;
  projectName: Map<string, string>;
  previous: ProjectTrackerAccount | null;
  animate: boolean;
}) {
  const reduce = useReducedMotion();
  const changed = Boolean(
    animate && (!previous || accountFingerprint(previous) !== accountFingerprint(account)),
  );
  const linked = account.linkedProjectIds.map((id) => projectName.get(id) ?? id).join(", ") || "—";
  return (
    <motion.tr
      data-account-row={account.id}
      animate={
        reduce || !changed
          ? { backgroundColor: "rgba(255, 252, 247, 0)" }
          : { backgroundColor: ["rgba(215, 239, 233, 0.95)", "rgba(255, 252, 247, 0)"] }
      }
      transition={{ duration: reduce || !changed ? 0 : 0.9, ease: "easeOut" }}
    >
      <td className="px-2 py-2 font-medium">{account.service}</td>
      <td className="px-2 py-2">{account.handleOrUrl || "—"}</td>
      <td className="px-2 py-2 capitalize">{accountTypeLabel(account.type)}</td>
      <td className="px-2 py-2 capitalize">{accountStatusLabel(account.status)}</td>
      <td className="px-2 py-2">{linked}</td>
      <td className="px-2 py-2">{formatCost(account.cost)}</td>
      <td className="px-2 py-2">{formatPacificDate(account.trialEndsAt)}</td>
      <td className="px-2 py-2">{formatPacificDate(account.renewalAt)}</td>
    </motion.tr>
  );
}

function StatusChip({ status }: { status: ProjectTrackerProject["status"] }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] capitalize",
        status === "active" ? "bg-mist text-teal-deep" : "bg-paper text-mute",
      )}
    >
      {status}
    </span>
  );
}

function BotAvatar({ botId, name, size }: { botId: string; name: string; size: number }) {
  const character = matchKnownBotCharacter({ id: botId, name });
  if (character) {
    return (
      <img
        src={botCharacterSrc(character)}
        alt=""
        width={size}
        height={size}
        className="rounded-full bg-mist object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const color = botSignatureColor({ id: botId, name });
  return (
    <span
      className="inline-flex items-center justify-center rounded-full text-xs font-medium text-paper"
      style={{ width: size, height: size, background: color }}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
