import type { ManagerRole } from '../people.js';
import {
  DefaultLink,
  wordsFor,
  type FormAction,
  type LinkLike,
  type ScreenProps,
} from './shared.js';

export type InvitationLandingProps = ScreenProps & {
  Link?: LinkLike;
} & (
    | {
        /** Used, withdrawn or too old. */
        state: 'dead';
        /** The product's home page. */
        homeHref: string;
      }
    | {
        state: 'signed-out';
        /** What the invitation offers. */
        role: ManagerRole;
        /** The product's sign-in, coming back to this page afterwards. */
        signInHref: string;
      }
    | {
        state: 'signed-in';
        role: ManagerRole;
        /** The name or address of the account that would get the access; null for one that has neither. */
        account: string | null;
        /** Accepts the invitation for the signed-in account. The token stays with the product (bind it into the action). */
        accept: FormAction;
      }
  );

/**
 * Where an invitation lands. OPENING IT CHANGES NOTHING: the page says what
 * is offered and to which account, and a button accepts. A link opened by a
 * mail scanner, a preview, or the admin who made it to see that it works is
 * not used up, and nobody is let in by a page being fetched.
 */
export function InvitationLanding(props: InvitationLandingProps) {
  const { Link = DefaultLink } = props;
  const { lang, w } = wordsFor(props);
  const j = w.join;
  if (props.state === 'dead') {
    return (
      <div className="adk adk-join" lang={lang} data-adk-join="dead">
        <header className="adk-head">
          <h1 className="adk-title">{j.deadTitle}</h1>
          <p className="adk-lead">{j.deadLead}</p>
        </header>
        <div className="adk-body">
          <Link href={props.homeHref} className="adk-button adk-primary">
            {j.back}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="adk adk-join" lang={lang} data-adk-join={props.state}>
      <header className="adk-head">
        <h1 className="adk-title">{j.title}</h1>
        <p className="adk-lead">{j.lead[props.role]}</p>
      </header>
      <div className="adk-body">
        {props.state === 'signed-in' ? (
          <form action={props.accept} className="adk-form">
            <p>
              {props.account ? (
                <>
                  {j.signedInAs} <strong className="adk-user">{props.account}</strong>.
                </>
              ) : (
                j.orangecat
              )}{' '}
              {j.accountGets}
            </p>
            <button type="submit" className="adk-button adk-primary">
              {j.accept}
            </button>
          </form>
        ) : (
          <div className="adk-form">
            <p>{j.signInFirst}</p>
            <Link href={props.signInHref} className="adk-button adk-primary">
              {j.signIn}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
