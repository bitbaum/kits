import {
  FLOOR_PERCENT,
  POLICY_FIELDS,
  lossBudget,
  paidBudget,
  type MoneyPolicy,
  type PolicyField,
  type TypedPolicy,
} from '../spend/policy.js';
import { fill } from '../words.js';
import {
  classes,
  dayFor,
  wordsFor,
  type DateProps,
  type FormAction,
  type ScreenProps,
} from './shared.js';

export type AiMoneyProps = ScreenProps &
  DateProps & {
    /** `readPolicy(…)` of what the product stored. */
    policy: MoneyPolicy;
    /** Writes an amount in millionths the way the reader reads money: `CHF 12.40`. */
    money: (micro: number) => string;
    /** The currency the owner types amounts in: `CHF`. */
    currency: string;
    /** The last thirty days, in millionths. `null`: could not be read. */
    month: { paidInMicro: number; paidAiMicro: number; lossAiMicro: number } | null;
    /** The plans, to show what the share means for each. */
    plans?: readonly { name: string; priceMicro: number; ceilingMicro?: number }[];
    /** The product's server action: `policyFromForm(form)`, store, come back. */
    save: FormAction;
    /** The field `policyFromForm` refused, after a save that did not go through. */
    problem?: PolicyField | null;
    /** What was typed in that save (`typedPolicy`), so it is still in the fields. */
    typed?: TypedPolicy;
    /** The last save went through. */
    saved?: boolean;
    floorPercent?: number;
    now?: Date;
  };

const plain = (micro: number) => String(Math.round(micro / 10_000) / 100);

/**
 * WHAT THE MODELS MAY COST, AND WHO PAYS: the most that can be lost, in one
 * sentence; the four numbers the owner sets; then the last thirty days and
 * what the numbers mean per plan and per kind of person. The form is `#adk-policy`
 * and a field `#adk-keep` and so on: come back there after a save. Renders on
 * the server; stores nothing itself.
 */
export function AiMoney(props: AiMoneyProps) {
  const { policy, money, currency, month, plans = [], save, problem, typed, saved, now } = props;
  const floor = props.floorPercent ?? FLOOR_PERCENT;
  const { lang, w } = wordsFor(props);
  const a = w.aiMoney;
  const loss = lossBudget(policy, now);
  const day = dayFor(props, lang);
  const fields: { id: PolicyField; value: string; type: 'text' | 'date'; hint: string }[] = [
    {
      id: 'keep',
      value: String(policy.keepPercent),
      type: 'text',
      hint: fill(a.fields.keep.hint, { floor: String(floor) }),
    },
    { id: 'loss', value: plain(policy.lossMicro), type: 'text', hint: a.fields.loss.hint },
    { id: 'person', value: plain(policy.perPersonMicro), type: 'text', hint: a.fields.person.hint },
    { id: 'until', value: policy.until ?? '', type: 'date', hint: a.fields.until.hint },
  ];
  return (
    <section className="adk-screen" lang={lang} data-adk="ai-money">
      <p
        className={classes('adk-verdict', loss > 0 && 'adk-danger')}
        data-adk-verdict={loss > 0 ? 'bad' : 'good'}
        role="status"
      >
        {loss > 0
          ? fill(a.canLose, { amount: money(loss), date: day(`${policy.until}T12:00:00Z`) })
          : a.noLoss}
      </p>
      <form id="adk-policy" action={save} className="adk-form adk-block" data-adk-policy>
        <h2 className="adk-kicker">{a.set}</h2>
        {saved && !problem && <p role="status">{a.saved}</p>}
        {fields.map((f) => (
          <div key={f.id} className="adk-set">
            <label htmlFor={`adk-${f.id}`} className="adk-strong">
              {fill(a.fields[f.id].label, { currency })}
            </label>
            <input
              id={`adk-${f.id}`}
              name={POLICY_FIELDS[f.id]}
              type={f.type}
              inputMode={f.type === 'text' ? 'decimal' : undefined}
              defaultValue={typed?.[f.id] ?? f.value}
              aria-invalid={problem === f.id ? true : undefined}
              aria-describedby={`adk-${f.id}-hint`}
              className="adk-input"
            />
            <p
              id={`adk-${f.id}-hint`}
              className={problem === f.id ? 'adk-danger' : 'adk-secondary'}
              role={problem === f.id ? 'alert' : undefined}
            >
              {f.hint}
            </p>
          </div>
        ))}
        <button type="submit" className="adk-button adk-primary">
          {a.save}
        </button>
      </form>
      <div className="adk-block" data-adk-month={month ? 'read' : 'unreadable'}>
        <h2 className="adk-kicker">{a.month}</h2>
        {month ? (
          <>
            <dl className="adk-tiles adk-tiles-money">
              {(
                [
                  [a.paidIn, month.paidInMicro],
                  [a.paidAi, month.paidAiMicro],
                  [a.lossAi, month.lossAiMicro],
                ] as const
              ).map(([label, micro]) => (
                <div key={label} className="adk-tile">
                  <dt className="adk-secondary">{label}</dt>
                  <dd className="adk-figure">{money(micro)}</dd>
                </div>
              ))}
            </dl>
            <p className="adk-secondary adk-note" data-adk-left>
              {fill(a.left, {
                amount: money(month.paidInMicro - month.paidAiMicro - month.lossAiMicro),
              })}
            </p>
          </>
        ) : (
          <p className="adk-secondary">{a.unreadable}</p>
        )}
      </div>
      {plans.length > 0 && (
        <div className="adk-block" data-adk-plans>
          <h2 className="adk-kicker">{a.plans}</h2>
          <ul className="adk-rows">
            {plans.map((plan) => {
              const most = paidBudget(policy, plan.priceMicro, plan.ceilingMicro);
              return (
                <li key={plan.name} className="adk-rowstack">
                  <p className="adk-strong adk-user">{plan.name}</p>
                  <p className="adk-secondary">
                    {fill(a.plan, {
                      price: money(plan.priceMicro),
                      models: money(most),
                      kept: money(plan.priceMicro - most),
                    })}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="adk-block" data-adk-who>
        <h2 className="adk-kicker">{a.who}</h2>
        <ul className="adk-rows">
          {(
            [
              ['key', a.key],
              [
                'paying',
                {
                  name: a.paying.name,
                  gets: fill(a.paying.gets, { share: String(100 - policy.keepPercent) }),
                },
              ],
              [
                'others',
                {
                  name: a.others.name,
                  gets:
                    loss > 0
                      ? fill(a.others.subsidised, { amount: money(policy.perPersonMicro) })
                      : a.others.gets,
                },
              ],
            ] as const
          ).map(([id, row]) => (
            <li key={id} className="adk-rowstack">
              <p className="adk-strong">{row.name}</p>
              <p className="adk-secondary">{row.gets}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
