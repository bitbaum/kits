import type { ReactNode } from 'react';
import { officeHref, type Act } from '../actions.js';
import { FIELDS, type InboxItem } from '../model.js';
import { fill } from '../words.js';
import {
  DefaultLink,
  classes,
  dayFor,
  wordsFor,
  type DateProps,
  type FormAction,
  type LinkLike,
  type ScreenProps,
} from './shared.js';

/** What a product's own reply field is given: post the text under `name`. */
export type ReplyFieldProps = { name: string; defaultValue: string; label: string };

export type InboxProps = ScreenProps &
  DateProps & {
    /** In the order to show: open ones first. */
    items: readonly InboxItem[];
    /** Sends the reply and closes the item. Reads `id` and `body`. Without it no item has a reply field. */
    reply?: FormAction;
    /** Closes an item without a reply, or opens it again. Reads `id` and `done` (`1` or `0`). Without it the button is not there. */
    setDone?: FormAction;
    /** What the last send did, said once at the top. */
    notice?: 'sent' | 'failed';
    /**
     * The product's own text field, with the microphone its other fields
     * have. Default: a plain textarea with 16px text.
     */
    renderReplyField?: (props: ReplyFieldProps) => ReactNode;
    /** With `emptyAction`: the path of the back office. */
    base?: string;
    /** A next step when nothing has come in: where requests come from. */
    emptyAction?: Act;
    Link?: LinkLike;
  };

/**
 * What people sent, each with its reply prepared. Sending happens here and
 * closes the item: nobody leaves for a mail program and comes back to tick a
 * box. One primary button: the first reply to send.
 */
export function Inbox(props: InboxProps) {
  const { items, Link = DefaultLink } = props;
  const { lang, w } = wordsFor(props);
  const i = w.inbox;
  const day = dayFor(props, lang);
  const field =
    props.renderReplyField ??
    ((f: ReplyFieldProps) => (
      <textarea
        className="adk-field adk-user"
        name={f.name}
        defaultValue={f.defaultValue}
        aria-label={f.label}
        rows={10}
        required
      />
    ));
  const firstOpen = props.reply
    ? items.find((item) => !item.done && !item.reply && item.replyTo)?.id
    : undefined;
  return (
    <section className="adk-screen" lang={lang} data-adk="inbox">
      {props.notice === 'sent' && (
        <p className="adk-notice" role="status" data-adk-notice="sent">
          {i.justSent}
        </p>
      )}
      {props.notice === 'failed' && (
        <p className="adk-notice adk-danger" role="alert" data-adk-notice="failed">
          {i.sendFailed}
        </p>
      )}
      {items.length === 0 ? (
        <div className="adk-empty" data-adk-empty>
          <p>{i.none}</p>
          {props.emptyAction && (
            <Link
              href={officeHref(props.base ?? '', props.emptyAction.href)}
              className="adk-button"
            >
              {props.emptyAction.label}
            </Link>
          )}
        </div>
      ) : (
        <ul className="adk-cards" data-adk-items>
          {items.map((item) => (
            <li
              key={item.id}
              id={`r-${item.id}`}
              className={classes('adk-card', !item.done && 'adk-card-now')}
              data-adk-item={item.done ? 'done' : 'open'}
            >
              <p className="adk-meta">
                {item.done ? i.done : i.open} · {day(item.receivedAt)}
                {item.kind && <span className="adk-user"> · {item.kind}</span>}
              </p>
              <p className="adk-card-title adk-user">{item.from}</p>
              {item.byline && <p className="adk-secondary adk-user">{item.byline}</p>}
              {item.message && <p className="adk-message adk-user">{item.message}</p>}
              {item.reply ? (
                <details className="adk-details">
                  <summary>{fill(i.sent, { date: day(item.reply.at) })}</summary>
                  <p className="adk-quote adk-user">{item.reply.text}</p>
                </details>
              ) : (
                !item.done &&
                item.replyTo &&
                props.reply && (
                  <form action={props.reply} className="adk-form">
                    <input type="hidden" name={FIELDS.id} value={item.id} />
                    <p className="adk-secondary adk-user">
                      {fill(i.replyTo, { address: item.replyTo })}
                    </p>
                    {field({
                      name: FIELDS.body,
                      defaultValue: item.draft ?? '',
                      label: i.yourReply,
                    })}
                    <button
                      type="submit"
                      className={classes('adk-button', item.id === firstOpen && 'adk-primary')}
                    >
                      {i.send}
                    </button>
                  </form>
                )
              )}
              {item.act && (
                <p>
                  <Link href={officeHref(props.base ?? '', item.act.href)} className="adk-button">
                    {item.act.label}
                  </Link>
                </p>
              )}
              {props.setDone && (
                <form action={props.setDone} className="adk-form-quiet">
                  <input type="hidden" name={FIELDS.id} value={item.id} />
                  <input type="hidden" name={FIELDS.done} value={item.done ? '0' : '1'} />
                  <button type="submit" className={item.done ? 'adk-button' : 'adk-link'}>
                    {item.done ? i.reopen : i.markDone}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
