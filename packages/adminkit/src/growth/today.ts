import type { PreparedAction, Provider } from '../actions.js';
import { problemsOf, type DraftProblem, type MailDraft } from './compose.js';
import {
  CADENCE,
  gradeOf,
  KNOWN_CADENCE,
  nextStep,
  STAGES,
  stateOf,
  type Grade,
  type GrowthEvent,
  type NextStep,
  type Prospect,
  type ProspectState,
  type Stage,
} from './pipeline.js';
import { postProblems, type Post } from './posts.js';

/**
 * What the growth screen and the Overview both read: for every prospect,
 * where it stands and what comes next; the drafts due today; and the first
 * post not yet posted. One function, so the two places never disagree.
 *
 * A product hands in its own prospects, its own draft-maker and its own
 * posts; nothing here knows which product it is.
 */

export type ProspectView = {
  prospect: Prospect;
  state: ProspectState;
  grade: Grade;
  next: NextStep;
  /** Only when `next` is `write`: the draft for that step, and what is still wrong with it. */
  draft?: MailDraft;
  problems?: DraftProblem[];
  events: GrowthEvent[];
};

export type GrowthToday = {
  views: ProspectView[];
  /** Due today, warmest first, then the strategy's order. */
  due: ProspectView[];
  /** Posts with the date each was posted, if it was. */
  posts: { post: Post; postedAt?: string }[];
  /** The first post that fits and has not been posted. */
  nextPost: Post | null;
};

const GRADE_RANK: Record<Grade, number> = { hot: 0, warm: 1, cold: 2 };

export function growthToday(input: {
  prospects: readonly Prospect[];
  events: ReadonlyMap<string, GrowthEvent[]>;
  now: Date;
  draft: (prospect: Prospect, step: number, name: string | undefined) => MailDraft;
  posts?: readonly Post[];
}): GrowthToday {
  const views = input.prospects.map((prospect): ProspectView => {
    const events = input.events.get(`prospect:${prospect.id}`) ?? [];
    const state = stateOf(events);
    const next = nextStep(state, input.now, prospect.contact.known ? KNOWN_CADENCE : CADENCE);
    const view: ProspectView = {
      prospect,
      state,
      grade: gradeOf(prospect, input.now),
      next,
      events,
    };
    if (next.kind === 'write') {
      view.draft = input.draft(prospect, next.step, state.name);
      view.problems = problemsOf(view.draft);
    }
    return view;
  });
  const due = views
    .filter((v) => v.next.kind === 'write')
    .sort(
      (a, b) => GRADE_RANK[a.grade] - GRADE_RANK[b.grade] || a.prospect.order - b.prospect.order,
    );
  const posts = (input.posts ?? []).map((post) => {
    const posted = (input.events.get(`post:${post.id}`) ?? [])
      .filter((e) => e.kind === 'posted')
      .at(-1);
    return posted ? { post, postedAt: posted.at } : { post };
  });
  const nextPost =
    posts.find((p) => !p.postedAt && postProblems(p.post).length === 0)?.post ?? null;
  return { views, due, posts, nextPost };
}

export type OrganisationView = {
  organisation: string;
  people: ProspectView[];
  /** The furthest anybody there has come; `closed` only when everybody is. */
  stage: Stage;
};

const same = (name: string) => name.trim().toLowerCase();

/**
 * The people of each organisation together, in the order given. One person who
 * said no does not close a place where somebody else said yes.
 */
export function byOrganisation(views: readonly ProspectView[]): OrganisationView[] {
  const groups = new Map<string, OrganisationView>();
  for (const view of views) {
    const key = same(view.prospect.organisation);
    const group = groups.get(key) ?? {
      organisation: view.prospect.organisation,
      people: [],
      stage: 'closed' as Stage,
    };
    group.people.push(view);
    const { stage } = view.state;
    if (stage !== 'closed' && (group.stage === 'closed' || further(stage, group.stage)))
      group.stage = stage;
    groups.set(key, group);
  }
  return [...groups.values()];
}

const further = (a: Stage, b: Stage) => STAGES.indexOf(a) > STAGES.indexOf(b);

/**
 * The Overview's share of it, as prepared actions (`../actions.ts`):
 * each message due today with its draft, and one post. `href` is the
 * product's growth screen.
 */
export function growthProvider(
  load: () => Promise<GrowthToday>,
  words: {
    write: (organisation: string, step: number, prospect: Prospect) => string;
    writeDetail: string;
    writeDo: string;
    post: string;
    postDetail: string;
    postDo: string;
    /** A meeting today or tomorrow, or one that has passed with nothing noted. */
    meet?: { title: (prospect: Prospect, on: Date) => string; detail: string; do: string };
  },
  href = 'growth',
): Provider {
  return async () => {
    const today = await load();
    const actions: PreparedAction[] = today.due.map((v) => ({
      id: `growth:${v.prospect.id}:${v.next.kind === 'write' ? v.next.step : 0}`,
      area: 'growth',
      urgency: 'soon',
      title: words.write(
        v.prospect.organisation,
        v.next.kind === 'write' ? v.next.step : 0,
        v.prospect,
      ),
      detail: words.writeDetail,
      ...(v.draft
        ? {
            draft: {
              kind: 'mail' as const,
              body: v.draft.body,
              subject: v.draft.subject,
              ...(v.state.email ? { to: v.state.email } : {}),
            },
          }
        : {}),
      act: { label: words.writeDo, href: `${href}#p-${v.prospect.id}` },
      since: v.next.kind === 'write' ? v.next.due : undefined,
    }));
    const soon = Date.now() + 36 * 3_600_000;
    for (const { prospect, state } of words.meet ? today.views : []) {
      if (!words.meet || !state.meetingOn || Date.parse(state.meetingOn) > soon) continue;
      actions.push({
        id: `growth:${prospect.id}:meeting`,
        area: 'growth',
        urgency: 'now',
        title: words.meet.title(prospect, new Date(state.meetingOn)),
        detail: words.meet.detail,
        act: { label: words.meet.do, href: `${href}#p-${prospect.id}` },
        since: state.meetingOn,
      });
    }
    if (today.nextPost) {
      actions.push({
        id: `growth:post:${today.nextPost.id}`,
        area: 'growth',
        urgency: 'soon',
        title: words.post,
        detail: words.postDetail,
        draft: { kind: 'post', body: today.nextPost.body },
        act: { label: words.postDo, href: `${href}#posts` },
      });
    }
    return actions;
  };
}
