import {
  accountName,
  mayRemove as ownMayRemove,
  type AccessEvent,
  type Actor,
  type Manager,
  type ManagerRole,
  type PendingInvite,
} from '../people.js';
import { FIELDS } from '../model.js';
import { fill } from '../words.js';
import { CopyLink } from './CopyLink.js';
import { dayFor, wordsFor, type DateProps, type FormAction, type ScreenProps } from './shared.js';

const ROLES: readonly ManagerRole[] = ['staff', 'admin'];

export type PeopleProps = ScreenProps &
  DateProps & {
    managers: readonly Manager[];
    /** Invitations not accepted yet. */
    pending: readonly PendingInvite[];
    /** The access history, newest first. */
    events: readonly AccessEvent[];
    /** Who is looking. */
    actor: Actor;
    /**
     * The whole address of an invitation that was just made, to show ONCE:
     * the product stores only its hash, so this is the only time it exists.
     */
    fresh?: string;
    /** Makes an invitation. Reads `role` (`staff` or `admin`). */
    invite: FormAction;
    /** Withdraws an invitation. Reads `id`. */
    revoke: FormAction;
    /** Removes somebody. Reads `user`. */
    remove: FormAction;
    /**
     * Which rows get a «Remove» button. Default: the rules of accountkit's
     * `mayRemove` (only an admin, never yourself, never the last admin). The
     * `remove` action must enforce them again.
     */
    mayRemove?: (actor: Actor, target: Manager, all: readonly Manager[]) => boolean;
  };

/** Who can manage this product; invite and remove. One primary button: make an invitation link. */
export function People(props: PeopleProps) {
  const { managers, pending, events, actor, mayRemove = ownMayRemove } = props;
  const { lang, w } = wordsFor(props);
  const p = w.people;
  const day = dayFor(props, lang);
  return (
    <section className="adk-screen" lang={lang} data-adk="people">
      {props.fresh && (
        <div className="adk-card adk-card-now adk-fresh" data-adk-fresh>
          <p className="adk-strong">{p.linkReady}</p>
          <p className="adk-secondary">{p.linkOnce}</p>
          <CopyLink text={props.fresh} words={{ copy: p.copy, copied: p.copied, share: p.share }} />
        </div>
      )}
      {managers.length === 0 ? (
        <p className="adk-empty" data-adk-empty>
          {p.none}
        </p>
      ) : (
        <ul className="adk-rows" data-adk-managers>
          {managers.map((m) => {
            const name = accountName(m) ?? p.orangecat;
            return (
              <li key={m.userId} className="adk-rowline">
                <div className="adk-rowtext">
                  <p className="adk-strong adk-user">
                    {name}
                    {m.userId === actor.userId ? ` ${p.you}` : ''}
                  </p>
                  <p className="adk-secondary">{p.roles[m.role]}</p>
                </div>
                {mayRemove(actor, m, managers) && (
                  <form action={props.remove}>
                    <input type="hidden" name={FIELDS.user} value={m.userId} />
                    <button
                      type="submit"
                      className="adk-button"
                      aria-label={fill(p.removeWho, { name })}
                    >
                      {p.remove}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <form action={props.invite} className="adk-block" data-adk-invite>
        <h2 className="adk-kicker">{p.invite}</h2>
        <fieldset className="adk-choices">
          <legend className="adk-secondary">{p.roleLegend}</legend>
          {ROLES.map((role) => (
            <label key={role} className="adk-choice">
              <input
                type="radio"
                name={FIELDS.role}
                value={role}
                defaultChecked={role === 'staff'}
              />
              <span>{p.roles[role]}</span>
            </label>
          ))}
        </fieldset>
        <button type="submit" className="adk-button adk-primary">
          {p.makeLink}
        </button>
      </form>
      <div className="adk-block" data-adk-pending>
        <h2 className="adk-kicker">{p.pending}</h2>
        {pending.length === 0 ? (
          <p className="adk-secondary">{p.noPending}</p>
        ) : (
          <ul className="adk-rows">
            {pending.map((invite) => (
              <li key={invite.id} className="adk-rowline">
                <p className="adk-rowtext">
                  {fill(p.pendingUntil, {
                    role: p.roleName[invite.role],
                    date: day(invite.expiresAt),
                  })}
                </p>
                <form action={props.revoke}>
                  <input type="hidden" name={FIELDS.id} value={invite.id} />
                  <button type="submit" className="adk-button">
                    {p.withdraw}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
      <details className="adk-details adk-block" data-adk-history>
        <summary>{p.history}</summary>
        {events.length === 0 ? (
          <p className="adk-secondary">{p.noHistory}</p>
        ) : (
          <ul className="adk-rows">
            {events.map((e) => (
              <li key={e.id} className="adk-rowstack">
                <p className="adk-user">
                  {fill(p.event[e.action] ?? '', {
                    actor: e.actorName ?? p.somebody,
                    target: e.targetName ?? p.somebody,
                  })}
                </p>
                <p className="adk-muted">{day(e.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
