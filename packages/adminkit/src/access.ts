/**
 * The People screen's three forms, read and carried out. A product's server
 * actions are then one line each; the rules stay in accountkit
 * (`@bitbaum/accountkit/auth/managers`), whose functions check the actor
 * again inside the statement. This package does not import it: it is handed in.
 */
import { FIELDS } from './model.js';
import type { ManagerRole } from './people.js';

/** What `createManagers()` returns, as far as these forms need it. */
export type AccessChanges = {
  invite(actor: ManagerActor, role: ManagerRole): Promise<string>;
  revoke(actor: ManagerActor, id: string): Promise<boolean>;
  remove(actor: ManagerActor, userId: string): Promise<boolean>;
};
export type ManagerActor = { userId: string; role: ManagerRole };

export type AccessForms = {
  /** The new invitation's token, to show ONCE; null when nothing was made. */
  invite(form: FormData): Promise<string | null>;
  revoke(form: FormData): Promise<boolean>;
  remove(form: FormData): Promise<boolean>;
};

const refused = (error: unknown): boolean =>
  error instanceof Error && error.name === 'ManagerRefusal';

/**
 * `actor` is who the session says is asking, read in the action itself: a
 * server action is an address anybody can post to, whatever page showed the
 * form. Anybody but an admin gets the quiet "no"; a real failure throws.
 */
export function accessForms(
  changes: AccessChanges,
  actor: ManagerActor | null | undefined,
): AccessForms {
  const admin = actor?.role === 'admin' ? actor : null;
  const text = (form: FormData, name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  const attempt = async <T>(no: T, change: (who: ManagerActor) => Promise<T>): Promise<T> => {
    if (!admin) return no;
    try {
      return await change(admin);
    } catch (error) {
      if (refused(error)) return no;
      throw error;
    }
  };
  return {
    invite: (form) =>
      attempt<string | null>(null, async (who) => {
        const role = text(form, FIELDS.role);
        return role === 'admin' || role === 'staff' ? changes.invite(who, role) : null;
      }),
    revoke: (form) => attempt(false, (who) => changes.revoke(who, text(form, FIELDS.id))),
    remove: (form) => attempt(false, (who) => changes.remove(who, text(form, FIELDS.user))),
  };
}
