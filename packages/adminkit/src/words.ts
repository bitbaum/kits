/**
 * The back office's words, German and English. Plain words: nothing a person
 * who runs a product but does not build it would have to look up. German is
 * informal («du») in Swiss spelling (ss, never ß). Taken from heidi's
 * `lib/i18n/dictionaries/operator.ts`, its first implementation.
 *
 * Every value is a string, so a catalogue can be compared key by key and an
 * override can come from any translation file. Placeholders are `{product}`
 * (filled once, with the product's name) and the ones each line names
 * (`{n}`, `{date}`, `{address}`, `{name}`, `{role}`, `{actor}`, `{target}`,
 * `{to}`, `{count}`). A count has two lines, `one` and `other`.
 */
export const LANGS = ['de', 'en'] as const;
export type Lang = (typeof LANGS)[number];

export type Counted = { one: string; other: string };

const de = {
  eyebrow: '{product} verwalten',
  screens: {
    overview: 'Übersicht',
    inbox: 'Anfragen',
    people: 'Team',
    health: 'Zustand',
    money: 'Geld',
  },
  leads: {
    overview: 'Was heute auf dich wartet, schon vorbereitet. Darunter, wie es läuft.',
    inbox: 'Was Leute geschrieben haben. Die Antwort ist vorbereitet: lesen, anpassen, senden.',
    people:
      'Wer {product} verwalten darf. Lade jemanden mit einem Link ein: er gilt eine Woche und für eine Person.',
    health: 'Ob alles funktioniert.',
    money: 'Was eingegangen ist und wie Leute bezahlen können.',
  },
  overview: {
    welcome:
      'Du bist drin. Zurück hierher kommst du über «Verwalten» im Kontomenü: der runde Knopf oben rechts.',
    prepared: 'Für dich vorbereitet',
    nothing: 'Nichts wartet auf dich.',
    nothingAct: 'Schauen, ob alles funktioniert',
    more: 'Alle {n} ansehen',
    sevenDays: 'Letzte 7 Tage',
    before: 'davor {n}',
    draft: 'Vorbereiteter Text',
    draftTo: 'An {to}',
  },
  inbox: {
    none: 'Noch keine Anfrage.',
    open: 'Offen',
    done: 'Erledigt',
    replyTo: 'Antwort an {address}',
    send: 'Antwort senden',
    sent: 'Beantwortet am {date}',
    markDone: 'Ohne Antwort erledigen',
    reopen: 'Wieder öffnen',
    yourReply: 'Deine Antwort',
    sendFailed:
      'Die Antwort konnte nicht gesendet werden. Unter «Zustand» siehst du, ob E-Mail funktioniert.',
    justSent: 'Gesendet. Die Anfrage ist erledigt.',
  },
  people: {
    none: 'Noch niemand kann {product} verwalten.',
    history: 'Wer wann Zugang bekommen oder verloren hat',
    noHistory: 'Noch nichts aufgezeichnet.',
    somebody: 'jemand',
    event: {
      invited: '{actor} hat einen Einladungslink erstellt.',
      accepted: '{actor} hat eine Einladung angenommen.',
      revoked: '{actor} hat eine Einladung zurückgezogen.',
      removed: '{actor} hat {target} entfernt.',
      'made-admin': '{target} wurde Admin (bestätigt per E-Mail).',
      'first-admin': '{target} wurde der erste Admin.',
    },
    linkReady: 'Der Einladungslink ist bereit.',
    linkOnce:
      'Kopiere ihn und sende ihn jetzt der Person. Zur Sicherheit steht er nur dieses eine Mal hier. Ist er weg, erstellst du unten einfach einen neuen.',
    copy: 'Kopieren',
    copied: 'Kopiert',
    share: 'Teilen',
    you: '(du)',
    orangecat: 'Mit OrangeCat angemeldet',
    roleName: { admin: 'Admin', staff: 'Mitarbeit' },
    roles: {
      admin: 'Admin: alles, auch Team und Geld',
      staff: 'Mitarbeit: alles ausser Team und Geld',
    },
    remove: 'Entfernen',
    removeWho: '{name} entfernen',
    invite: 'Jemanden einladen',
    roleLegend: 'Was darf die Person?',
    makeLink: 'Einladungslink erstellen',
    pending: 'Noch nicht angenommene Einladungen',
    noPending: 'Keine Einladung ist offen.',
    pendingUntil: '{role} · gültig bis {date}',
    withdraw: 'Zurückziehen',
  },
  health: {
    good: 'Alles funktioniert.',
    bad: { one: '1 Sache funktioniert nicht.', other: '{n} Sachen funktionieren nicht.' },
    unknown: 'Der Zustand liess sich gerade nicht lesen.',
    again: 'Noch einmal versuchen',
    rows: {
      site: { name: 'Website', good: 'Erreichbar', bad: 'Nicht erreichbar' },
      data: {
        name: 'Gespeicherte Daten',
        good: 'Alles da',
        bad: 'Es fehlt etwas: Konten oder gespeicherte Angaben können betroffen sein',
      },
      mail: {
        name: 'E-Mail',
        good: 'Wird gesendet',
        bad: 'Wird nicht gesendet: Anmeldelinks und Antworten kommen nicht an',
      },
      chat: { name: 'Chat', good: 'Antwortet', bad: 'Hat zuletzt nicht immer geantwortet' },
    },
    support: 'Angaben für den Support',
    version: 'Version',
    errors: 'Letzte Fehler',
    noErrors: 'Keine aufgezeichnet.',
    errorSeen: '{count}× · zuletzt am {date}',
  },
  money: {
    none: 'Noch nichts ist eingegangen.',
    unreadable: 'Die Zahlen liessen sich gerade nicht lesen.',
    again: 'Noch einmal versuchen',
    ways: 'Zahlungsarten',
    noWays: 'Noch keine Zahlungsart ist eingerichtet.',
    on: 'Eingeschaltet',
    off: 'Noch nicht eingeschaltet',
  },
  spend: {
    safe: 'Nichts kann {product} heute etwas kosten.',
    open: 'Etwas kann heute Geld kosten, innerhalb der Tageslimiten.',
    verdicts: {
      blocked: 'Aus: kann nichts kosten',
      capped: 'Ein: kann Geld kosten, pro Tag begrenzt',
      account: 'Kostet nur, wenn das Konto beim Anbieter einen bezahlten Plan hat',
      fees: 'Live: Gebühren von eingehendem Geld, nie eine Rechnung',
      never: 'Kostet {product} nie etwas',
    },
    set: 'gesetzt',
    unset: 'nicht gesetzt',
    caps: 'Tageslimiten für bezahlte Aufrufe',
    funded: 'Was die Zahlungen der Kundschaft für KI erlauben',
    fundedRows: {
      revenue: 'Von der Kundschaft bezahlt',
      budget: 'Für KI erlaubt',
      spent: 'Für bezahlte KI ausgegeben',
    },
    payers: { one: '{n} Person zahlt', other: '{n} Personen zahlen' },
    fundedNone: 'Noch hat niemand bezahlt, also ist für ein bezahltes Modell nichts erlaubt.',
    fundedUnreadable: 'Die Zahlungen liessen sich gerade nicht lesen.',
    free: 'Kostet nichts',
  },
  aiMoney: {
    noLoss:
      '{product} kann mit KI nichts verlieren. Bezahlte Modelle laufen nur aus dem, was jemand bezahlt hat.',
    canLose: '{product} kann mit KI höchstens {amount} in dreissig Tagen verlieren, bis {date}.',
    month: 'Die letzten dreissig Tage',
    paidIn: 'Von der Kundschaft bezahlt',
    paidAi: 'KI für Zahlende',
    lossAi: 'KI für alle anderen, von uns bezahlt',
    left: 'Es bleiben {amount}, vor Gebühren und Steuern.',
    unreadable: 'Die Zahlen liessen sich gerade nicht lesen.',
    who: 'Wer was bekommt',
    key: {
      name: 'Mit eigenem KI-Schlüssel',
      gets: 'Alles, was der Schlüssel hergibt. Die Rechnung geht an die Person, nicht an uns.',
    },
    paying: {
      name: 'Mit Abo',
      gets: 'Bezahlte Modelle für höchstens {share}% dessen, was die Person bezahlt. Danach Gratismodelle.',
    },
    others: {
      name: 'Alle anderen',
      gets: 'Gratismodelle und das Angebot, ein Abo zu nehmen oder einen eigenen Schlüssel zu verwenden.',
      subsidised:
        'Bezahlte Modelle für höchstens {amount} pro Person in dreissig Tagen, dazu das Angebot, ein Abo zu nehmen.',
    },
    plans: 'Was das pro Abo heisst',
    plan: 'Von {price} gehen höchstens {models} an Modelle, mindestens {kept} bleiben.',
    set: 'Einstellen',
    fields: {
      keep: {
        label: 'Wir behalten von jeder Zahlung (%)',
        hint: 'Für Gebühren, Steuern und Gewinn. Von {floor} bis 100. Weniger würde bei jedem Abo Geld kosten.',
      },
      loss: {
        label: 'Höchster Verlust in dreissig Tagen ({currency})',
        hint: 'Was wir für Leute ausgeben, die nicht bezahlen. 0 heisst: nichts.',
      },
      person: {
        label: 'Davon höchstens pro Person ({currency})',
        hint: 'Mehr als 0, sobald ein Verlust erlaubt ist, und nie mehr als dieser.',
      },
      until: {
        label: 'Erlaubt bis',
        hint: 'Ein Tag in der Zukunft. Danach ist der Verlust von selbst wieder 0.',
      },
    },
    save: 'Speichern',
    saved: 'Gespeichert. Es gilt ab sofort.',
  },
  join: {
    deadTitle: 'Diese Einladung gilt nicht mehr',
    deadLead:
      'Der Link wurde schon benutzt, zurückgezogen oder ist älter als eine Woche. Bitte die Person, von der du ihn hast, um einen neuen.',
    back: 'Zur Startseite von {product}',
    title: 'Du bist eingeladen, {product} mitzuverwalten',
    lead: {
      admin: 'Jemand aus dem Team lädt dich als Admin ein: du darfst alles, auch Team und Geld.',
      staff:
        'Jemand aus dem Team lädt dich zur Mitarbeit ein: du darfst alles ausser Team und Geld.',
    },
    signedInAs: 'Du bist angemeldet als',
    orangecat: 'Du bist mit OrangeCat angemeldet.',
    accountGets: 'Dieses Konto bekommt den Zugang.',
    accept: 'Einladung annehmen',
    signInFirst:
      'Melde dich zuerst an oder erstelle ein Konto. Danach kommst du hierher zurück und nimmst die Einladung mit einem Tipp an.',
    signIn: 'Anmelden und annehmen',
  },
};

export type Words = typeof de;

const en: Words = {
  eyebrow: 'Manage {product}',
  screens: {
    overview: 'Overview',
    inbox: 'Requests',
    people: 'Team',
    health: 'Health',
    money: 'Money',
  },
  leads: {
    overview: 'What is waiting for you today, already prepared. Below it, how things are going.',
    inbox: 'What people wrote. The reply is prepared: read it, adjust it, send it.',
    people:
      'Who may manage {product}. Invite somebody with a link: it works for one week and for one person.',
    health: 'Whether everything works.',
    money: 'What came in, and how people can pay.',
  },
  overview: {
    welcome:
      'You are in. The way back here is «Manage» in the account menu: the round button at the top right.',
    prepared: 'Prepared for you',
    nothing: 'Nothing is waiting for you.',
    nothingAct: 'Check that everything works',
    more: 'See all {n}',
    sevenDays: 'Last 7 days',
    before: 'before that {n}',
    draft: 'Prepared text',
    draftTo: 'To {to}',
  },
  inbox: {
    none: 'No request yet.',
    open: 'Open',
    done: 'Done',
    replyTo: 'Reply to {address}',
    send: 'Send the reply',
    sent: 'Answered on {date}',
    markDone: 'Done without a reply',
    reopen: 'Open again',
    yourReply: 'Your reply',
    sendFailed: 'The reply could not be sent. «Health» shows whether email works.',
    justSent: 'Sent. The request is done.',
  },
  people: {
    none: 'Nobody can manage {product} yet.',
    history: 'Who got or lost access, and when',
    noHistory: 'Nothing recorded yet.',
    somebody: 'somebody',
    event: {
      invited: '{actor} made an invitation link.',
      accepted: '{actor} accepted an invitation.',
      revoked: '{actor} withdrew an invitation.',
      removed: '{actor} removed {target}.',
      'made-admin': '{target} became an admin (confirmed by email).',
      'first-admin': '{target} became the first admin.',
    },
    linkReady: 'The invitation link is ready.',
    linkOnce:
      'Copy it and send it to the person now. To keep it safe, it is shown here this one time only. If it is gone, just make a new one below.',
    copy: 'Copy',
    copied: 'Copied',
    share: 'Share',
    you: '(you)',
    orangecat: 'Signed in with OrangeCat',
    roleName: { admin: 'Admin', staff: 'Staff' },
    roles: {
      admin: 'Admin: everything, including team and money',
      staff: 'Staff: everything except team and money',
    },
    remove: 'Remove',
    removeWho: 'Remove {name}',
    invite: 'Invite somebody',
    roleLegend: 'What may the person do?',
    makeLink: 'Make an invitation link',
    pending: 'Invitations not accepted yet',
    noPending: 'No invitation is open.',
    pendingUntil: '{role} · works until {date}',
    withdraw: 'Withdraw',
  },
  health: {
    good: 'Everything works.',
    bad: { one: '1 thing is not working.', other: '{n} things are not working.' },
    unknown: 'The state could not be read just now.',
    again: 'Try again',
    rows: {
      site: { name: 'Website', good: 'Reachable', bad: 'Not reachable' },
      data: {
        name: 'Stored data',
        good: 'All there',
        bad: 'Something is missing: accounts or saved entries may be affected',
      },
      mail: {
        name: 'Email',
        good: 'Being sent',
        bad: 'Not being sent: sign-in links and replies do not arrive',
      },
      chat: { name: 'Chat', good: 'Answering', bad: 'Did not always answer lately' },
    },
    support: 'Details for support',
    version: 'Version',
    errors: 'Recent errors',
    noErrors: 'None recorded.',
    errorSeen: '{count}× · last on {date}',
  },
  money: {
    none: 'Nothing has come in yet.',
    unreadable: 'The numbers could not be read just now.',
    again: 'Try again',
    ways: 'Ways to pay',
    noWays: 'No way to pay is set up yet.',
    on: 'Switched on',
    off: 'Not switched on yet',
  },
  spend: {
    safe: 'Nothing can cost {product} money today.',
    open: 'Something can cost money today, inside the daily caps.',
    verdicts: {
      blocked: 'Off: cannot cost anything',
      capped: 'On: can cost money, capped per day',
      account: 'Costs only if the provider account is on a paid plan',
      fees: 'Live: fees out of money received, never a bill',
      never: 'Never costs {product} anything',
    },
    set: 'set',
    unset: 'not set',
    caps: 'Daily caps on paid calls',
    funded: "What customers' payments allow for AI",
    fundedRows: {
      revenue: 'Paid by customers',
      budget: 'Allowed for AI',
      spent: 'Spent on paid AI',
    },
    payers: { one: '{n} person paying', other: '{n} people paying' },
    fundedNone: 'Nobody has paid yet, so nothing is allowed for a paid model.',
    fundedUnreadable: 'The payments could not be read just now.',
    free: 'Costs nothing',
  },
  aiMoney: {
    noLoss: '{product} cannot lose money on AI. Paid models run only on what somebody has paid.',
    canLose: '{product} can lose at most {amount} on AI in thirty days, until {date}.',
    month: 'The last thirty days',
    paidIn: 'Paid by customers',
    paidAi: 'AI for people who pay',
    lossAi: 'AI for everybody else, paid by us',
    left: '{amount} is left, before fees and tax.',
    unreadable: 'The numbers could not be read just now.',
    who: 'Who gets what',
    key: {
      name: 'With their own AI key',
      gets: 'Everything the key provides. The bill goes to them, not to us.',
    },
    paying: {
      name: 'With a subscription',
      gets: 'Paid models for at most {share}% of what the person pays. After that, free models.',
    },
    others: {
      name: 'Everybody else',
      gets: 'Free models, and the offer to subscribe or use a key of their own.',
      subsidised:
        'Paid models for at most {amount} a person in thirty days, and the offer to subscribe.',
    },
    plans: 'What that means for each plan',
    plan: 'Of {price}, at most {models} goes to models and at least {kept} is kept.',
    set: 'Set it',
    fields: {
      keep: {
        label: 'We keep of every payment (%)',
        hint: 'For fees, tax and profit. From {floor} to 100. Less would lose money on every subscription.',
      },
      loss: {
        label: 'Most we may lose in thirty days ({currency})',
        hint: 'What we spend on people who do not pay. 0 means nothing.',
      },
      person: {
        label: 'Of that, at most per person ({currency})',
        hint: 'More than 0 once a loss is allowed, and never more than that loss.',
      },
      until: {
        label: 'Allowed until',
        hint: 'A day in the future. After it the loss is 0 again by itself.',
      },
    },
    save: 'Save',
    saved: 'Saved. It applies from now on.',
  },
  join: {
    deadTitle: 'This invitation no longer works',
    deadLead:
      'The link was already used, withdrawn, or is older than a week. Ask the person who sent it for a new one.',
    back: 'To the {product} home page',
    title: 'You are invited to help manage {product}',
    lead: {
      admin:
        'Somebody on the team invites you as an admin: you may do everything, including team and money.',
      staff:
        'Somebody on the team invites you as staff: you may do everything except team and money.',
    },
    signedInAs: 'You are signed in as',
    orangecat: 'You are signed in with OrangeCat.',
    accountGets: 'This account will get the access.',
    accept: 'Accept the invitation',
    signInFirst:
      'Sign in or make an account first. You then come back here and accept the invitation with one tap.',
    signIn: 'Sign in and accept',
  },
};

/** The two catalogues as written, `{product}` not yet filled. */
export const BACK_OFFICE_WORDS: Readonly<Record<Lang, Words>> = { de, en };

type DeepPartial<T> = { [K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]> };
/** Any part of the catalogue, in the product's words. */
export type LabelOverrides = DeepPartial<Words>;

/** `de` for German and its varieties (`de-CH`, `gsw`), `en` for everybody else. */
export function backOfficeLang(locale: string | null | undefined): Lang {
  return /^(de|gsw)\b/i.test(locale ?? '') ? 'de' : 'en';
}

/** `{name}` → its value; a placeholder nobody gave a value for stays as written. */
export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : whole,
  );
}

/** The line for a count: `one` for exactly 1, `other` for the rest, `{n}` filled. */
export function counted(line: Counted, n: number): string {
  return fill(n === 1 ? line.one : line.other, { n });
}

type Tree = { [key: string]: string | Tree };

function build(base: Tree, over: Tree | undefined, product: string): Tree {
  const out: Tree = {};
  for (const [key, value] of Object.entries(base)) {
    const given = over?.[key];
    out[key] =
      typeof value === 'string'
        ? fill(typeof given === 'string' ? given : value, { product })
        : build(value, typeof given === 'object' ? given : undefined, product);
  }
  return out;
}

/**
 * The words one back office shows: the catalogue for `lang`, the product's
 * `overrides` laid over it, `{product}` filled. A key the catalogue does not
 * have is ignored.
 */
export function backOfficeWords(lang: Lang, product: string, overrides?: LabelOverrides): Words {
  return build(BACK_OFFICE_WORDS[lang], overrides as Tree | undefined, product) as Words;
}

/** A date as a person reads it (`30.11.2026`, `30 Nov 2026`), in the product's time zone. */
export function formatDay(iso: string, lang: Lang, timeZone = 'Europe/Zurich'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', {
      dateStyle: 'medium',
      timeZone,
    }).format(date);
  } catch {
    return iso.slice(0, 10);
  }
}
