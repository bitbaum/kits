import type { Consent, IntakeKind, Lang, Privacy, PrivacyPolicy } from "./types.ts";

export const DEFAULT_PRIVACY_BY_KIND: Readonly<Record<string, Privacy>> = Object.freeze({
  police_report: "local-only",
  complaint: "local-only",
  appeal: "local-only",
});

export type PrivacyReason =
  "kind-default" | "policy" | "caller-strict" | "consent" | "no-kind-fail-closed";

/** Anything that is not literally "standard" is read as the strict value. */
function strictest(value: Privacy): Privacy {
  return value === "standard" ? "standard" : "local-only";
}

function byPolicy(
  kind: IntakeKind | undefined,
  policy: PrivacyPolicy | undefined,
): { privacy: Privacy; reason: PrivacyReason } {
  const fallback = policy?.fallback;
  if (!kind) {
    return fallback === undefined
      ? { privacy: "local-only", reason: "no-kind-fail-closed" }
      : { privacy: strictest(fallback), reason: "policy" };
  }
  // hasOwn: a kind arrives from a form field, and "constructor" is a string too.
  const named =
    policy?.byKind && Object.hasOwn(policy.byKind, kind) ? policy.byKind[kind] : undefined;
  if (named !== undefined) return { privacy: strictest(named), reason: "policy" };
  if (Object.hasOwn(DEFAULT_PRIVACY_BY_KIND, kind)) {
    return { privacy: DEFAULT_PRIVACY_BY_KIND[kind]!, reason: "kind-default" };
  }
  return fallback === undefined
    ? { privacy: "standard", reason: "kind-default" }
    : { privacy: strictest(fallback), reason: "policy" };
}

/**
 * The effective privacy of one call. A stricter ask from the caller always wins;
 * only the person's on-screen consent moves a local-only kind to standard.
 */
export function resolvePrivacy(input: {
  kind?: IntakeKind;
  privacy?: Privacy;
  consent?: Consent;
  policy?: PrivacyPolicy;
}): { privacy: Privacy; reason: PrivacyReason } {
  if (input.privacy !== undefined && strictest(input.privacy) === "local-only") {
    return { privacy: "local-only", reason: "caller-strict" };
  }
  const base = byPolicy(input.kind, input.policy);
  if (base.privacy === "local-only" && input.consent?.externalProcessing === true) {
    return { privacy: "standard", reason: "consent" };
  }
  return base;
}

/**
 * The shared wording for a product's privacy text. The product shows the note
 * for the mode that actually applies.
 */
export const PRIVACY_NOTE: Readonly<Record<Lang, Readonly<Record<Privacy, string>>>> = {
  de: {
    standard:
      "Ihre Aufnahme wird zur Umwandlung in Text an Groq, ein externes Unternehmen, gesendet; steht Groq nicht zur Verfügung, übernimmt das unser eigener Server. Der Text kann an Groq oder OpenRouter gesendet werden, um Angaben wie Wer, Was, Wann und Wo zu erkennen.",
    "local-only":
      "Ihre Aufnahme bleibt auf unserem eigenen Server: Sie wird dort in Text umgewandelt, und weder Aufnahme noch Text werden an ein externes Unternehmen gesendet.",
  },
  en: {
    standard:
      "Your recording is sent to Groq, an outside company, to be turned into text; if Groq is unavailable, our own server does it. The text may be sent to Groq or OpenRouter to pick out who, what, when and where.",
    "local-only":
      "Your recording stays on our own server: it is turned into text there, and neither the recording nor the text is sent to any outside company.",
  },
  // fr, it, ru, es: machine-drafted, for review by a human before a product shows them.
  fr: {
    standard:
      "Votre enregistrement est envoyé à Groq, une entreprise externe, pour être transcrit ; si Groq n'est pas disponible, notre propre serveur s'en charge. Le texte peut être envoyé à Groq ou à OpenRouter pour en extraire qui, quoi, quand et où.",
    "local-only":
      "Votre enregistrement reste sur notre propre serveur : il y est transcrit, et ni l'enregistrement ni le texte ne sont envoyés à une entreprise externe.",
  },
  it: {
    standard:
      "La registrazione viene inviata a Groq, un'azienda esterna, per essere trascritta; se Groq non è disponibile, se ne occupa il nostro server. Il testo può essere inviato a Groq o a OpenRouter per individuare chi, che cosa, quando e dove.",
    "local-only":
      "La registrazione resta sul nostro server: viene trascritta lì, e né la registrazione né il testo vengono inviati ad aziende esterne.",
  },
  ru: {
    standard:
      "Ваша запись отправляется в Groq, стороннюю компанию, для преобразования в текст; если Groq недоступен, это делает наш собственный сервер. Текст может быть отправлен в Groq или OpenRouter, чтобы определить, кто, что, когда и где.",
    "local-only":
      "Ваша запись остаётся на нашем собственном сервере: там она преобразуется в текст, и ни запись, ни текст не передаются сторонним компаниям.",
  },
  es: {
    standard:
      "Su grabación se envía a Groq, una empresa externa, para convertirla en texto; si Groq no está disponible, lo hace nuestro propio servidor. El texto puede enviarse a Groq u OpenRouter para identificar quién, qué, cuándo y dónde.",
    "local-only":
      "Su grabación permanece en nuestro propio servidor: allí se convierte en texto, y ni la grabación ni el texto se envían a ninguna empresa externa.",
  },
};
