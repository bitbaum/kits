/**
 * What somebody says to a DJ's assistant that is neither music nor a move of the
 * hand: who is to mix ("you do it", "let me"), yes to what was proposed, a
 * question about what the DJ itself is doing ("why?", "what was that?"), and
 * whether it is a question ("what is a bar?") or only politely put ("could you
 * play something calm?").
 */
import { folded } from "./letters.js";
import { langFrom, type Lang } from "./said.js";

/** Klangy by itself, both together, or whoever listens. */
export type WhoMixes = "auto" | "together" | "hand";

/** A question to the DJ about its own work: why this, what it just did, what comes next. */
export type AsksDj = "why" | "did" | "next";

type Words = Record<WhoMixes | "yes" | "asks" | "please" | AsksDj, string>;
/** Regular expressions as text, over small letters without accents. */
const SAID: Record<Lang, Words> = {
  en: {
    auto: "(?:you|klangy) (?:mix(?:es)?|do it|drive|take over)|(?:mix|do) it (?:for me|(?:all )?by yourself|yourself|automatically)|let klangy (?:mix|do it)|take over|auto ?pilot|auto(?:matic)?(?: mode| mix(?:ing)?)?|be (?:my|the) dj",
    together:
      "(?:let's (?:mix|do it) )?together|(?:let's )?(?:mix|do it) together|semi[ -]?auto(?:matic)?(?: mode)?|(?:help|guide) me (?:to )?mix|mix with me|(?:just )?(?:suggest|propose)(?: things)?",
    hand: "(?:let me|i want to|i'll|i will|i) (?:mix|do it|drive)(?: (?:it )?(?:myself|by myself|alone))?|by hand|manual(?:ly)?(?: mode| mix(?:ing)?)?|hands off|leave it to me|stop (?:helping|suggesting)|no (?:help|suggestions)",
    yes: "yes|yes please|yeah|yep|sure|ok|okay|do (?:it|that)|go ahead|sounds good|good idea|perfect",
    asks: "what|whats|what's|how|why|when|where|who|which|is|are|does|do i|do you|can i|could i|should i|am i|explain|tell me",
    please:
      "(?:can|could|would|will) you(?: please)?(?: mind)?|i(?:'d| would) like(?: you)? to|i want you to|please",
    why: "why(?: (?:this|that)(?: one| track| song| record)?| now| did you (?:do|choose|pick|play) (?:this|that)(?: one)?)?|how come|explain (?:this|that|it|yourself)",
    did: "what (?:are|were) you doing|what did you (?:just )?do|what was that|what (?:just )?happened|what(?:'s| is) (?:going on|happening)|what are you up to",
    next: "what(?:'s| is| comes) next|whats next|what (?:will|are) you (?:going to )?play(?:ing)?(?: next)?|what are you planning|what(?:'s| is) the plan|and then",
  },
  de: {
    auto: "(?:du|klangy) (?:mischst|mischt|machst es|macht es|ubernimmst|ubernimmt)|misch(?:e)? (?:du|(?:fur mich|von selbst|von allein|selbst))|mach (?:du|es (?:fur mich|von selbst|allein))|ubernimm(?: du)?|auto ?pilot|automatisch|automatik|sei (?:mein|der) dj",
    together:
      "zusammen|gemeinsam|(?:lass uns )?(?:zusammen|gemeinsam) mischen|halb ?automatisch|halbautomatik|hilf mir (?:beim )?mischen|misch mit mir|(?:nur )?vorschlagen|schlag (?:es )?(?:nur )?vor",
    hand: "(?:lass mich|ich (?:will|mochte|werde)) (?:selbst |selber |allein )?mischen|ich misch(?:e)?(?: selbst| selber| allein)?|von hand|manuell|hande weg|uberlass (?:es )?mir|keine (?:hilfe|vorschlage)|hilf mir nicht",
    yes: "ja|ja bitte|jawohl|klar|gern|gerne|okay|ok|mach das|mach es|los|gute idee|passt|perfekt",
    asks: "was|wie|warum|wieso|weshalb|wann|wo|wer|welche|welcher|welches|ist|sind|kann ich|soll ich|darf ich|erklar|erklare|sag mir",
    please:
      "(?:kannst|konntest|wurdest) du(?: mir)?(?: bitte)?|ich (?:hatte|mochte|will)(?: gern(?:e)?)?|bitte",
    why: "warum(?: (?:das|dies|diese|dieses|jetzt))?|wieso(?: das)?|weshalb|warum hast du das (?:gemacht|gewahlt|gespielt)|erklar(?:e)? (?:das|es|dich)",
    did: "was (?:machst|tust) du(?: da| gerade)?|was hast du (?:da |gerade |eben )?(?:gemacht|getan)|was war das|was ist (?:da )?(?:passiert|los)|was passiert(?: da| gerade)?",
    next: "was kommt (?:als nachstes|jetzt|danach|dann)|was spielst du (?:als nachstes|danach|dann)|was ist der plan|was hast du vor|und dann",
  },
  fr: {
    auto: "(?:vous|tu|klangy) (?:mixez|mixes|mixe)|(?:mixez|mixe) (?:pour moi|tout seul|vous-meme|toi-meme)|faites-le(?: pour moi)?|fais-le(?: pour moi)?|prenez la main|prends la main|pilote automatique|auto(?:matique)?|soyez mon dj|sois mon dj",
    together:
      "ensemble|mixons ensemble|semi[ -]?auto(?:matique)?|(?:aidez|aide)-moi a mixer|(?:mixez|mixe) avec moi|(?:proposez|propose)(?: seulement)?",
    hand: "(?:laissez|laisse)-moi (?:mixer|faire)|je (?:mixe|veux mixer|vais mixer)(?: (?:moi-meme|seul|seule))?|a la main|manuel(?:lement)?|je m'en occupe|sans aide|pas de (?:propositions|suggestions)",
    yes: "oui|oui merci|ouais|d'accord|ok|okay|bien sur|faites ca|fais ca|allez-y|vas-y|bonne idee|parfait",
    asks: "que|quoi|qu'est-ce|comment|pourquoi|quand|ou|qui|quel|quelle|quels|quelles|est-ce|c'est quoi|puis-je|dois-je|explique|expliquez|dis-moi|dites-moi",
    please:
      "(?:peux-tu|pouvez-vous|tu peux|vous pouvez|pourriez-vous|pourrais-tu)(?: me)?|je (?:voudrais|veux|souhaite)|s'il (?:vous|te) plait",
    why: "pourquoi(?: (?:ca|cela|celui-ci|celle-ci|maintenant))?|pourquoi (?:as-tu|avez-vous) fait ca|explique(?:z)?(?:-moi)? ca",
    did: "que fais-tu|que faites-vous|qu'est-ce que (?:tu fais|vous faites|tu as fait|vous avez fait)|c'etait quoi(?: ca)?|qu'est-ce qui se passe|que se passe-t-il|qu'est-ce qui s'est passe",
    next: "et apres|et ensuite|(?:c'est )?quoi (?:ensuite|la suite|apres)|qu'est-ce qui vient(?: apres| ensuite)?|quel est le plan|c'est quoi le plan",
  },
  es: {
    auto: "(?:tu mezclas|klangy mezcla|mezcla tu|mezclalo tu|hazlo tu|hazlo por mi|mezcla (?:por mi|solo))|encargate|piloto automatico|auto(?:matico)?|se mi dj",
    together:
      "juntos|mezclemos juntos|semi[ -]?auto(?:matico)?|ayudame a mezclar|mezcla conmigo|solo (?:sugiere|propon)|(?:sugiere|propon)",
    hand: "(?:dejame (?:mezclar|a mi)|yo mezclo|mezclo yo|quiero mezclar(?: yo)?)|a mano|manual(?:mente)?|sin ayuda|sin sugerencias|yo me encargo",
    yes: "si|si por favor|vale|ok|okay|claro|hazlo|haz eso|adelante|buena idea|perfecto",
    asks: "que|como|por que|cuando|donde|quien|cual|cuales|es|puedo|debo|explica|explicame|dime",
    please:
      "(?:puedes|podrias|me puedes|me podrias)|(?:quiero|quisiera|me gustaria)(?: que)?|por favor",
    why: "por que(?: (?:esto|eso|esta|este|ahora))?|por que (?:hiciste|has hecho) eso|explica(?:me)? (?:eso|esto)",
    did: "que (?:haces|estas haciendo|hiciste|has hecho)|que fue eso|que (?:pasa|paso|esta pasando)",
    next: "que (?:viene|sigue)(?: ahora| despues)?|que vas a (?:poner|tocar)(?: despues| ahora)?|cual es el plan|y luego|y despues",
  },
  pt: {
    auto: "(?:voce mixa|o klangy mixa|klangy mixa|mixa voce|mixe voce|faz voce|faca voce|faz por mim|faca por mim|mixe (?:por mim|sozinho))|assume|assuma|piloto automatico|auto(?:matico)?|seja meu dj",
    together:
      "juntos|vamos mixar juntos|semi[ -]?auto(?:matico)?|me ajud(?:a|e) a mixar|ajud(?:a|e)-me a mixar|mix(?:a|e) comigo|so (?:sugere|sugira)|(?:sugere|sugira)",
    hand: "(?:deixa eu mixar|deixe-me mixar|deixa comigo|eu mixo|quero mixar(?: sozinho| sozinha)?)|a mao|manual(?:mente)?|sem ajuda|sem sugestoes",
    yes: "sim|sim por favor|ok|okay|claro|faz isso|faca isso|pode ser|vai|boa ideia|perfeito",
    asks: "o que|que|como|por que|porque|quando|onde|quem|qual|quais|e possivel|posso|devo|explica|explique|me diz|diga-me",
    please:
      "(?:voce pode|pode|poderia|voce poderia)(?: me)?|(?:quero|queria|gostaria)(?: que(?: voce)?)?|por favor",
    why: "por ?que(?: (?:isso|isto|esta|este|agora))?|por ?que (?:fez|fizeste|voce fez) isso|explic(?:a|e) (?:isso|isto)",
    did: "o que (?:voce )?(?:esta fazendo|estas a fazer|faz|fazes|fez|fizeste)|o que foi isso|o que (?:esta acontecendo|aconteceu|se passa)",
    next: "o que vem(?: a seguir| depois| agora)?|o que (?:voce )?vai (?:tocar|por)(?: a seguir| depois)?|qual (?:e )?o plano|e depois",
  },
};

const short = (s: string) =>
  folded(s)
    .replace(/[’]/g, "'")
    .replace(/[!.,;:…¡¿?"“”«»]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const whole = (said: string) => new RegExp(`^(?:${said})$`);
/** In the page's language, and in English, which is said everywhere. */
const at = (page: string, key: keyof Words) => {
  const lang = langFrom(page);
  return lang === "en" ? [SAID.en[key]] : [SAID[lang][key], SAID.en[key]];
};

/** Said without the courtesy around it: "could you play something calm, please?" is "play something calm". */
export function plainlyPut(text: string, lang: string): string {
  const s = text.trim().replace(/[\s?]+$/, "");
  const plain = folded(s).replace(/[’]/g, "'");
  // cut from the sentence as it was written, so a name keeps its letters; folding changes no length but in "ß" and the like
  if (plain.length !== s.length) return s;
  for (const p of at(lang, "please")) {
    const m = new RegExp(`^(?:${p})(?![a-z])[ ,]*`).exec(plain);
    const e = new RegExp(`[ ,]*(?<![a-z])(?:please|bitte|s'il (?:vous|te) plait|por favor)$`).exec(
      plain,
    );
    const from = m?.[0].length ?? 0;
    const to = e?.index ?? s.length;
    if (from || e) return from < to ? s.slice(from, to).trim() : s;
  }
  return s;
}

/** Whether an answer is wanted, not a deed: "what is a bar?", "why this one", and not "could you play…?". */
export function isQuestion(text: string, lang: string): boolean {
  const s = short(text);
  if (at(lang, "please").some((p) => new RegExp(`^(?:${p})(?![a-z])`).test(s))) return false;
  if (at(lang, "asks").some((q) => new RegExp(`^(?:${q})(?![a-z])`).test(s))) return true;
  return /\?\s*$/.test(text) && s.split(" ").length > 2;
}

/** Who is to mix, where that is all a sentence says. */
export function whoMixes(text: string, lang: string): WhoMixes | null {
  const s = short(plainlyPut(text, lang));
  for (const who of ["together", "hand", "auto"] as const)
    if (at(lang, who).some((w) => whole(w).test(s))) return who;
  return null;
}

/**
 * Whether the DJ is asked about its own work, and nothing else: "why?", "what
 * was that?", "what comes next?". Such a question is answered from the plan
 * itself, so the answer is what really happens. Anything else is `null`.
 */
export function asksDj(text: string, lang: string): AsksDj | null {
  const s = short(text);
  for (const what of ["did", "next", "why"] as const)
    if (at(lang, what).some((w) => whole(w).test(s))) return what;
  return null;
}

/** "Yes, do that": to what was proposed. */
export const isYes = (text: string, lang: string): boolean =>
  at(lang, "yes").some((y) => whole(y).test(short(text)));
