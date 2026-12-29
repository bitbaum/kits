/**
 * Every screen with sample data, filled and empty, in German or English
 * (`?lang=`). What `test/browser.mjs` measures, and what to open when
 * changing `styles.css`: `pnpm run demo`, then serve the package folder.
 * The sample is long on purpose: German compounds, an address and a link
 * without a place to break.
 */
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  defineBackOffice,
  type AccessEvent,
  type HealthCheck,
  type InboxItem,
  type Lang,
  type Manager,
  type PreparedAction,
} from '../src/index.js';
import {
  BackOfficeFrame,
  Health,
  Inbox,
  InvitationLanding,
  AiMoney,
  Money,
  Overview,
  People,
  SpendSafety,
} from '../src/react/index.js';
import { spendSafety } from '../src/spend/index.js';
import { dayOf, numbersScreen, usageReport } from '../src/numbers/index.js';
import { Numbers } from '../src/numbers/react/index.js';
import { productsScreen, type ProductRow } from '../src/products/index.js';
import { Products } from '../src/products/react/index.js';
import type {
  CallGuide as Guide,
  InterviewGuide as Interview,
  PathStep,
} from '../src/growth/index.js';
import {
  CallGuide,
  CustomerPath,
  InterviewGuide,
  WhatTheySaid,
} from '../src/growth/react/index.js';

const lang: Lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'de';
const de = lang === 'de';
const product = 'Beispiel';
const base = '/demo/index.html';
const office = defineBackOffice({
  product,
  screens: [
    numbersScreen(product),
    productsScreen(),
    { id: 'quality', title: { de: 'Qualität', en: 'Quality' } },
  ],
});
const noop = async () => undefined;

const nothing = { accounts: null, joined: null, active: null, paying: null, mrrChf: null };
const products: ProductRow[] = [
  {
    id: 'one',
    name: 'Beispiel',
    href: 'https://beispiel.example/manage',
    up: true,
    state: 'read',
    figures: { accounts: 1284, joined: 212, active: 431, paying: 37, mrrChf: 1072.5 },
  },
  {
    id: 'two',
    name: 'Werkstattgenossenschaftsverzeichnis',
    href: 'https://werkstatt.example/manage',
    up: false,
    state: 'unreadable',
    figures: nothing,
  },
  {
    id: 'three',
    name: 'Neuland',
    href: 'https://neuland.example/',
    up: true,
    state: 'off',
    figures: nothing,
  },
];

const actions: PreparedAction[] = [
  {
    id: 'request:1',
    area: 'customers',
    urgency: 'now',
    title: de
      ? 'Alterszentrum Sonnenhalde-Oberwinterthur hat einen Pilot angefragt.'
      : 'Alterszentrum Sonnenhalde-Oberwinterthur asked for a pilot.',
    detail: de
      ? 'Die Antwort ist geschrieben. Lies sie durch und sende sie.'
      : 'The reply is written. Read it through and send it.',
    draft: {
      kind: 'mail',
      to: 'pflegedienstleitung.sonnenhalde@alterszentrum-oberwinterthur.example',
      subject: de ? 'Ihr Pilot mit Beispiel' : 'Your pilot with Beispiel',
      body: de
        ? 'Guten Tag Frau Muster\n\nVielen Dank für Ihre Anfrage. Gern richten wir einen Pilot für Ihr Team ein.\n\nFreundliche Grüsse'
        : 'Dear Ms Muster\n\nThank you for your request. We would be glad to set up a pilot for your team.\n\nKind regards',
    },
    act: {
      label: de ? 'Antwort ansehen und senden' : 'See the reply and send it',
      href: 'inbox#r-1',
    },
    since: '2026-11-28T08:00:00Z',
  },
  {
    id: 'people:alone',
    area: 'people',
    urgency: 'soon',
    title: de ? 'Nur du kannst Beispiel verwalten.' : 'Only you can manage Beispiel.',
    detail: de
      ? 'Lade eine zweite Person ein, damit der Zugang nie verloren geht.'
      : 'Invite a second person, so access is never lost.',
    act: { label: de ? 'Jemanden einladen' : 'Invite somebody', href: 'people' },
  },
  ...[3, 4, 5, 6, 7].map((n): PreparedAction => ({
    id: `growth:${n}`,
    area: 'growth',
    urgency: 'soon',
    title: de
      ? `Ein Beitrag für die Nachbarschaftsgruppe ist vorbereitet (${n}).`
      : `A post for the neighbourhood group is prepared (${n}).`,
    draft: {
      kind: 'post',
      body: 'https://beispiel.example/de/einladung/zum-gegenlesen?via=nachbarschaftsgruppe-winterthur-seen',
    },
    act: { label: de ? 'Nachricht ansehen' : 'See the message', href: 'quality' },
  })),
];

const trends = [
  { label: de ? 'Besuche auf der Startseite' : 'Visits to the home page', now: 412, before: 388 },
  { label: de ? 'Menschen, die gefragt haben' : 'People who asked', now: 57, before: 80 },
  { label: de ? 'Neue Konten' : 'New accounts', now: 9, before: 9 },
  { label: de ? 'Anfragen von Organisationen' : 'Requests from organisations', now: 2, before: 0 },
];

const items: InboxItem[] = [
  {
    id: '1',
    receivedAt: '2026-11-28T08:00:00Z',
    from: 'Alterszentrum Sonnenhalde-Oberwinterthur',
    byline: de
      ? 'Anna Muster, Pflegedienstleitung · 12 Personen'
      : 'Anna Muster, head of care · 12 people',
    kind: de ? 'Pflege' : 'Care',
    message: de
      ? 'Wir möchten das mit unseren neuen Mitarbeitenden ausprobieren.\nGeht das noch vor Weihnachten?'
      : 'We would like to try this with our new staff.\nIs that possible before Christmas?',
    replyTo: 'pflegedienstleitung.sonnenhalde@alterszentrum-oberwinterthur.example',
    draft: actions[0]!.draft!.body,
    act: { label: de ? 'Diese Organisation öffnen' : 'Open this organisation', href: 'quality' },
    done: false,
  },
  {
    id: '2',
    receivedAt: '2026-11-27T10:00:00Z',
    from: 'Bäckerei Hug',
    kind: 'Feedback',
    message: de ? 'Danke, es funktioniert.' : 'Thank you, it works.',
    done: false,
  },
  {
    id: '3',
    receivedAt: '2026-11-20T10:00:00Z',
    from: 'Spitex Zürich Limmat',
    byline: 'Reto Keller',
    replyTo: 'reto.keller@spitex.example',
    done: true,
    reply: {
      text: de ? 'Guten Tag Herr Keller\n\nGern.' : 'Dear Mr Keller\n\nGladly.',
      at: '2026-11-21T09:00:00Z',
    },
  },
  { id: '4', receivedAt: '2026-11-19T10:00:00Z', from: 'Gasthaus Rössli', done: true },
];

const managers: Manager[] = [
  { userId: 'u1', name: 'Mao Nakamoto', email: 'mao@beispiel.example', role: 'admin' },
  {
    userId: 'u2',
    name: null,
    email: 'maximiliane.von-hohenlandenberg@genossenschaft-kalkbreite.example',
    role: 'admin',
  },
  { userId: 'u3', name: null, email: 'u3@orangecat.invalid', role: 'staff' },
];
const events: AccessEvent[] = [
  {
    id: 'e3',
    at: '2026-11-29T12:00:00Z',
    action: 'removed',
    actorName: 'Mao Nakamoto',
    targetName: 'Reto Keller',
  },
  {
    id: 'e2',
    at: '2026-11-28T12:00:00Z',
    action: 'invited',
    actorName: 'Mao Nakamoto',
    targetName: null,
  },
  {
    id: 'e1',
    at: '2026-11-20T12:00:00Z',
    action: 'first-admin',
    actorName: null,
    targetName: 'Mao Nakamoto',
  },
];

const checks: HealthCheck[] = [
  { id: 'site', ok: true },
  { id: 'data', ok: true },
  {
    id: 'mail',
    ok: false,
    act: { label: de ? 'Was fehlt, ansehen' : 'See what is missing', href: 'health' },
  },
  { id: 'chat', ok: true },
  {
    id: 'payments',
    ok: true,
    name: de ? 'Zahlungen' : 'Payments',
    status: de ? 'Kommen an' : 'Arriving',
  },
];

function Case({ name, current, children }: { name: string; current: string; children: ReactNode }) {
  return (
    <div className="demo-case" data-demo={name}>
      <BackOfficeFrame office={office} current={current} role="admin" base={base} lang={lang}>
        {children}
      </BackOfficeFrame>
    </div>
  );
}

const shared = { product, lang, base };

const guide: Guide = {
  goal: de ? 'Ein Termin von zwanzig Minuten.' : 'A meeting of twenty minutes.',
  before: [de ? 'Ihre Seite im Browser öffnen.' : 'Open their page in the browser.'],
  steps: [
    {
      id: 'right-person',
      title: de ? 'Die richtige Person' : 'The right person',
      say: de
        ? 'Guten Tag, Muster vom Beispiel. Wer ist bei Ihnen für die Weiterbildung zuständig?'
        : 'Hello, Muster from Beispiel. Who is in charge of training?',
      answers: [
        {
          they: de ? 'Das bin ich' : 'That is me',
          you: de ? 'Schön, dann bin ich richtig.' : 'Good, then I am right here.',
        },
        {
          they: de ? 'Schicken Sie eine E-Mail' : 'Send an e-mail',
          you: de ? 'Gern. An welche Adresse?' : 'Gladly. To which address?',
          outcome: 'info',
        },
      ],
    },
    {
      id: 'question',
      title: de ? 'Die Frage' : 'The question',
      say: de ? 'Wie machen Sie es heute?' : 'How do you do it today?',
      listen: de ? 'Wer das Problem hat, und wie oft.' : 'Who has the problem, and how often.',
    },
  ],
  objections: [
    {
      they: de ? 'Keine Zeit' : 'No time',
      you: de ? 'Wann passt es besser?' : 'When is a better time?',
    },
  ],
  never: [de ? 'Einen Preis erfinden.' : 'Make up a price.'],
  voicemail: de ? 'Guten Tag, ich melde mich morgen.' : 'Hello, I will call again tomorrow.',
};
const interview: Interview = {
  goal: de ? 'Eine Sache ist abgemacht.' : 'One thing is agreed.',
  before: [de ? 'Keine Namen von Kundschaft notieren.' : 'Write down no customer names.'],
  parts: [
    {
      id: 'day',
      title: de ? 'Der Arbeitsalltag' : 'Their day',
      minutes: 7,
      say: de ? 'Wie war Ihr letzter Arbeitstag?' : 'What was your last working day like?',
      ask: [de ? 'Was ging unter?' : 'What got lost?'],
      listen: de ? 'Zettel und Listen' : 'notes and lists',
    },
    {
      id: 'demo',
      title: de ? 'Ausprobieren' : 'Try it',
      minutes: 10,
      say: de ? 'Probieren Sie es selbst.' : 'Please try it yourself.',
      show: { label: de ? 'Demo öffnen' : 'Open the demo', href: '#demo' },
    },
  ],
  never: [de ? 'Etwas versprechen.' : 'Promise anything.'],
};
const path: PathStep[] = [
  {
    id: 'mail',
    who: 'you',
    when: de ? 'Tag 0' : 'Day 0',
    title: de ? 'Die erste E-Mail' : 'The first e-mail',
    mail: { subject: 'Ihr Team', body: 'Guten Tag\n\nhttps://beispiel.example/org/alterszentrum' },
  },
  {
    id: 'page',
    who: 'them',
    when: de ? 'Am selben Tag' : 'The same day',
    title: de ? 'Die Seite hinter dem Link' : 'The page behind the link',
    text: de ? 'Eine Frage aus ihrem Alltag.' : 'A question from their day.',
    link: { label: de ? 'Seite öffnen' : 'Open the page', href: base },
  },
];

// A product growing over three months: the same every time it is opened.
const now = new Date();
const back = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000);
const people = Array.from({ length: 46 }, (_, i) => ({
  id: `p${i}`,
  joined: back(Math.floor(88 * (1 - Math.sqrt(i / 46)))),
  name: i % 4 === 0 ? null : `Anna-Katharina Oberwinterthurer ${i}`,
  email: `pflegedienstleitung.sonnenhalde.${i}@alterszentrum-oberwinterthur.example`,
  via: [de ? 'Per Mail' : 'Email link', 'Google', 'OrangeCat'][i % 3],
}));
const usage = usageReport(
  {
    people,
    use: people.flatMap((p, i) =>
      Array.from({ length: 90 }, (_, d) => d)
        .filter((d) => back(d) >= p.joined && (d * 7919 + i * 104729) % 97 < (i % 5 === 0 ? 4 : 22))
        .map((d) => ({
          actor: p.id,
          day: dayOf(back(d)),
          what: (de ? ['Frage gestellt', 'Lektion gemacht'] : ['Asked a question', 'Did a lesson'])[
            d % 2
          ],
          times: 1 + (i % 3),
        })),
    ),
  },
  now,
);

createRoot(document.getElementById('root')!).render(
  <>
    <Case name="overview" current="overview">
      <Overview {...shared} actions={actions} trends={trends} welcome />
    </Case>
    <Case name="overview-empty" current="overview">
      <Overview {...shared} actions={[]} />
    </Case>
    <Case name="inbox" current="inbox">
      <Inbox {...shared} items={items} reply={noop} setDone={noop} notice="failed" />
    </Case>
    <Case name="inbox-empty" current="inbox">
      <Inbox {...shared} items={[]} reply={noop} setDone={noop} />
    </Case>
    <Case name="people" current="people">
      <People
        {...shared}
        managers={managers}
        pending={[{ id: 'p1', role: 'staff', expiresAt: '2026-12-05T12:00:00Z' }]}
        events={events}
        actor={{ userId: 'u1', role: 'admin' }}
        fresh="https://beispiel.example/de/manage/join?t=4f1c9a7e2b6d4c0f9e8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c"
        invite={noop}
        revoke={noop}
        remove={noop}
      />
    </Case>
    <Case name="people-empty" current="people">
      <People
        {...shared}
        managers={managers.slice(0, 1)}
        pending={[]}
        events={[]}
        actor={{ userId: 'u1', role: 'admin' }}
        invite={noop}
        revoke={noop}
        remove={noop}
      />
    </Case>
    <Case name="health" current="health">
      <Health
        {...shared}
        checks={checks}
        notes={[
          de
            ? 'Der Chat läuft mit einem kostenlosen Kontingent. An einem Tag mit vielen Fragen kann es aufgebraucht sein.'
            : 'The chat runs on a free allowance. On a day with many questions it can be used up.',
        ]}
        support={{
          version: '4902841c0ffee4902841c0ffee4902841c0ffee0',
          errors: [
            {
              message:
                'TypeError: Cannot read properties of undefined (reading "organisationRequestIdentifier")',
              where: '/api/organisations/requests/[id]/reply',
              count: 3,
              lastSeen: '2026-11-29T18:00:00Z',
            },
          ],
        }}
      />
    </Case>
    <Case name="health-empty" current="health">
      <Health {...shared} checks={null} />
    </Case>
    <Case name="money" current="money">
      <Money
        {...shared}
        figures={[
          { label: de ? 'Pässe, die jetzt gültig sind' : 'Passes valid right now', value: 14 },
          {
            label: de ? 'Verkauft in den letzten 12 Wochen' : 'Sold in the last 12 weeks',
            value: 31,
          },
        ]}
        ways={[
          { name: 'TWINT', on: true },
          {
            name: de ? 'Kreditkarte' : 'Credit card',
            on: false,
            missing: de
              ? 'Der Vertrag mit dem Zahlungsanbieter ist noch nicht unterschrieben.'
              : 'The contract with the payment provider is not signed yet.',
            act: { label: de ? 'Kreditkarte einrichten' : 'Set up credit cards', href: 'money' },
          },
        ]}
        links={[
          {
            title: de ? 'Pass-Codes' : 'Pass codes',
            body: de
              ? 'Codes ausstellen, mit denen die Leute einer Organisation einen Pass bekommen.'
              : 'Issue codes that give an organisation’s people a pass.',
            href: '/demo/index.html',
          },
        ]}
      />
    </Case>
    <Case name="ai-money" current="money">
      <AiMoney
        {...shared}
        policy={{
          keepPercent: 88,
          lossMicro: 200_000_000,
          perPersonMicro: 2_000_000,
          until: '2099-06-30',
        }}
        money={(micro) => `CHF ${(micro / 1_000_000).toFixed(2)}`}
        currency="CHF"
        month={{ paidInMicro: 420_000_000, paidAiMicro: 31_000_000, lossAiMicro: 64_000_000 }}
        plans={[{ name: 'Beispiel Plus', priceMicro: 15_000_000 }]}
        save={noop}
        problem="until"
      />
    </Case>
    <Case name="spend" current="money">
      <SpendSafety
        {...shared}
        safety={spendSafety(
          {
            BEISPIEL_PAID_MODELS: 'm',
            OPENROUTER_API_KEY: 'k',
            GROQ_API_KEY: 'g',
            BEISPIEL_PASS_OPENROUTER_API_KEY: 'p',
            STRIPE_SECRET_KEY: 'sk_test_1',
          },
          {
            gate: {
              killSwitch: false,
              optedIn: true,
              killSwitchName: 'AI_PAID_DISABLED=0',
              optInName: 'BEISPIEL_AI_PAID_OK=1',
            },
            caps: null,
            paths: [
              {
                id: 'models',
                kind: 'paid',
                models: ['BEISPIEL_PAID_MODELS'],
                key: 'OPENROUTER_API_KEY',
              },
              {
                id: 'route',
                kind: 'account-pattern',
                pattern: /^BEISPIEL_PASS_[A-Z]+_API_KEY$/,
                placeholder: 'BEISPIEL_PASS_GROQ_API_KEY',
              },
              { id: 'chat', kind: 'account', keys: ['GROQ_API_KEY'] },
              { id: 'own-key', kind: 'never' },
              { id: 'stripe', kind: 'payments', key: 'STRIPE_SECRET_KEY' },
            ],
          },
        )}
        paths={{
          models: {
            name: de ? 'Stärkere Modelle für zahlende Leute' : 'Stronger models for paying people',
            what: de ? 'Bezahlte Modelle, die ein Abo kauft.' : 'Paid models a subscription buys.',
          },
          route: { name: de ? 'Eigene Schlüssel der Bezahlroute' : 'The paid route’s own keys' },
          chat: { name: de ? 'Der Gratis-Chat' : 'The free chat' },
          'own-key': { name: de ? 'Der eigene Schlüssel einer Person' : 'A person’s own key' },
          stripe: { name: 'Stripe' },
        }}
        caps={[
          {
            label: product,
            line: de ? '40 Aufrufe · 200’000 Tokens hinein' : '40 calls · 200,000 tokens in',
          },
        ]}
        funded={{ revenue: 'CHF 1’240.00', budget: 'CHF 148.80', spent: 'CHF 12.40', payers: 9 }}
        free={[
          de
            ? 'Gäste und Gratiskonten: nur Gratismodelle, nie ein bezahltes.'
            : 'Guests and free accounts: free models only, never a paid one.',
        ]}
      />
    </Case>
    <Case name="numbers" current="numbers">
      <Numbers report={usage} base={base} lang={lang} />
    </Case>
    <Case name="products" current="products">
      <Products rows={products} lang={lang} />
    </Case>
    <Case name="products-empty" current="products">
      <Products rows={[]} lang={lang} />
    </Case>
    <Case name="numbers-empty" current="numbers">
      <Numbers report={usageReport({ people: [], use: [] }, now)} base={base} lang={lang} />
    </Case>
    <Case name="call-guide" current="overview">
      <CallGuide
        guide={guide}
        phone={{ href: 'tel:+41000000000', label: '+41 00 000 00 00' }}
        save={noop}
        id="a"
        lang={lang}
      />
    </Case>
    <Case name="customer-path" current="overview">
      <CustomerPath steps={path} lang={lang} />
    </Case>
    <Case name="interview" current="overview">
      <InterviewGuide guide={interview} save={noop} id="a" draft="a" lang={lang} />
    </Case>
    <Case name="what-they-said" current="overview">
      <WhatTheySaid
        lang={lang}
        said={[
          {
            part: 'day',
            title: de ? 'Der Arbeitsalltag' : 'Their day',
            said: [
              {
                who: 'Maximiliane von Hohenlandenberg',
                text: de ? 'Drei Listen.' : 'Three lists.',
              },
              { who: 'Kim', text: de ? 'Das suche ich im Postfach.' : 'I search my inbox.' },
            ],
          },
        ]}
      />
    </Case>
    <Case name="money-empty" current="money">
      <Money {...shared} figures={null} ways={[]} />
    </Case>
    <div className="demo-case" data-demo="join-signed-in">
      <InvitationLanding
        product={product}
        lang={lang}
        state="signed-in"
        role="staff"
        account="maximiliane.von-hohenlandenberg@genossenschaft-kalkbreite.example"
        accept={noop}
      />
    </div>
    <div className="demo-case" data-demo="join-signed-out">
      <InvitationLanding
        product={product}
        lang={lang}
        state="signed-out"
        role="admin"
        signInHref={base}
      />
    </div>
    <div className="demo-case" data-demo="join-dead">
      <InvitationLanding product={product} lang={lang} state="dead" homeHref={base} />
    </div>
  </>,
);
