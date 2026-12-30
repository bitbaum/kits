import type { HeteronymKind } from "./types.js";

export interface HeteronymLabels {
  title: string;
  lede: string;
  rootBadge: string;
  currentBadge: string;
  switchAction: string;
  switching: string;
  createTitle: string;
  nameLabel: string;
  namePlaceholder: string;
  kindLabel: string;
  noteLabel: string;
  notePlaceholder: string;
  createAction: string;
  creating: string;
  removeAction: string;
  confirmRemove: string;
  cancelAction: string;
  handoverAction: string;
  handoverReady: string;
  copyLink: string;
  copied: string;
  cancelHandover: string;
  signOutAll: string;
  kinds: Record<HeteronymKind, string>;
  errors: {
    loadFailed: string;
    createFailed: string;
    switchFailed: string;
    removeFailed: string;
    handoverFailed: string;
    limitReached: string;
    emailTaken: string;
    handoverInvalid: string;
  };
  accept: {
    title: string;
    lede: string;
    emailLabel: string;
    nameLabel: string;
    submit: string;
    submitting: string;
    done: string;
    signInLink: string;
    invalid: string;
    loading: string;
  };
}

export const DEFAULT_HETERONYM_LABELS: HeteronymLabels = {
  title: "Your lives",
  lede: "Hold separate, independent accounts under this login — for yourself, a studio, a pen name, an agent or a robot. Switch in one click; nothing public connects them.",
  rootBadge: "Main",
  currentBadge: "Active",
  switchAction: "Switch",
  switching: "Switching…",
  createTitle: "Create a new life",
  nameLabel: "Display name",
  namePlaceholder: "Zurich Studio, Pen Name, Research Bot…",
  kindLabel: "Kind",
  noteLabel: "Private note (optional)",
  notePlaceholder: "Only you see this",
  createAction: "Create life",
  creating: "Creating…",
  removeAction: "Remove",
  confirmRemove: "Confirm removal",
  cancelAction: "Cancel",
  handoverAction: "Hand over",
  handoverReady:
    "Single-use handover link (valid 7 days). When accepted, this life becomes independent and leaves your circle:",
  copyLink: "Copy link",
  copied: "Copied",
  cancelHandover: "Cancel handover",
  signOutAll: "Sign out all lives",
  kinds: {
    human: "Person",
    organization: "Organization",
    agent: "Agent",
    robot: "Robot",
    other: "Other",
  },
  errors: {
    loadFailed: "Could not load your lives.",
    createFailed: "Could not create that life. Check the name and try again.",
    switchFailed: "Could not switch right now. Try again.",
    removeFailed: "Could not remove that life.",
    handoverFailed: "Could not create a handover link.",
    limitReached: "You have reached the maximum number of lives.",
    emailTaken: "That email address already belongs to another account.",
    handoverInvalid: "This handover link is invalid or has expired.",
  },
  accept: {
    title: "Take over this account",
    lede: "Accepting gives this account your email address and removes every link to its previous keeper.",
    emailLabel: "Your email address",
    nameLabel: "Display name",
    submit: "Accept account",
    submitting: "Accepting…",
    done: "This account is now yours. Sign in with your email address to continue.",
    signInLink: "Go to sign in",
    invalid: "This handover link is invalid or has expired.",
    loading: "Checking handover link…",
  },
};

const DE_FORMAL: HeteronymLabels = {
  title: "Ihre Identitäten",
  lede: "Führen Sie mehrere unabhängige Konten unter dieser Anmeldung — für sich selbst, ein Studio, ein Pseudonym, einen Agenten oder einen Roboter. Ein Klick wechselt; öffentlich verbindet sie nichts.",
  rootBadge: "Hauptkonto",
  currentBadge: "Aktiv",
  switchAction: "Wechseln",
  switching: "Wechselt…",
  createTitle: "Neue Identität erstellen",
  nameLabel: "Anzeigename",
  namePlaceholder: "Studio Zürich, Pseudonym, Forschungs-Bot…",
  kindLabel: "Art",
  noteLabel: "Private Notiz (freiwillig)",
  notePlaceholder: "Nur für Sie sichtbar",
  createAction: "Identität erstellen",
  creating: "Erstellt…",
  removeAction: "Entfernen",
  confirmRemove: "Entfernen bestätigen",
  cancelAction: "Abbrechen",
  handoverAction: "Übergeben",
  handoverReady:
    "Einmaliger Übergabelink (7 Tage gültig). Nach der Annahme wird dieses Konto eigenständig und verlässt Ihren Kreis:",
  copyLink: "Link kopieren",
  copied: "Kopiert",
  cancelHandover: "Übergabe abbrechen",
  signOutAll: "Alle Identitäten abmelden",
  kinds: {
    human: "Person",
    organization: "Organisation",
    agent: "Agent",
    robot: "Roboter",
    other: "Andere",
  },
  errors: {
    loadFailed: "Ihre Identitäten konnten nicht geladen werden.",
    createFailed: "Die Identität konnte nicht erstellt werden.",
    switchFailed: "Der Wechsel hat nicht geklappt. Versuchen Sie es erneut.",
    removeFailed: "Diese Identität konnte nicht entfernt werden.",
    handoverFailed: "Der Übergabelink konnte nicht erstellt werden.",
    limitReached: "Die maximale Anzahl Identitäten ist erreicht.",
    emailTaken: "Diese E-Mail-Adresse gehört bereits zu einem anderen Konto.",
    handoverInvalid: "Dieser Übergabelink ist ungültig oder abgelaufen.",
  },
  accept: {
    title: "Dieses Konto übernehmen",
    lede: "Mit der Annahme erhält dieses Konto Ihre E-Mail-Adresse und trennt jede Verbindung zum bisherigen Kreis.",
    emailLabel: "Ihre E-Mail-Adresse",
    nameLabel: "Anzeigename",
    submit: "Konto übernehmen",
    submitting: "Wird übernommen…",
    done: "Dieses Konto gehört nun Ihnen. Melden Sie sich mit Ihrer E-Mail-Adresse an.",
    signInLink: "Zur Anmeldung",
    invalid: "Dieser Übergabelink ist ungültig oder abgelaufen.",
    loading: "Übergabelink wird geprüft…",
  },
};

const DE_INFORMAL: HeteronymLabels = {
  ...DE_FORMAL,
  title: "Deine Identitäten",
  lede: "Führe mehrere unabhängige Konten unter dieser Anmeldung — für dich selbst, ein Studio, ein Pseudonym, einen Agenten oder einen Roboter. Ein Klick wechselt; öffentlich verbindet sie nichts.",
  notePlaceholder: "Nur für dich sichtbar",
  handoverReady:
    "Einmaliger Übergabelink (7 Tage gültig). Nach der Annahme wird dieses Konto eigenständig und verlässt deinen Kreis:",
  errors: {
    ...DE_FORMAL.errors,
    loadFailed: "Deine Identitäten konnten nicht geladen werden.",
    switchFailed: "Der Wechsel hat nicht geklappt. Versuch es nochmals.",
  },
  accept: {
    ...DE_FORMAL.accept,
    lede: "Mit der Annahme erhält dieses Konto deine E-Mail-Adresse und trennt jede Verbindung zum bisherigen Kreis.",
    emailLabel: "Deine E-Mail-Adresse",
    done: "Dieses Konto gehört jetzt dir. Melde dich mit deiner E-Mail-Adresse an.",
  },
};

const GSW_FORMAL: HeteronymLabels = {
  ...DE_FORMAL,
  title: "Ihri Identitäte",
  lede: "Füehred Sie mehreri unabhängig Kontene under dere Aamäldig — für sich sälber, es Studio, es Pseudonym, en Agänt oder en Roboter. Mit eim Klick wächsled Sie; öffentlich verbindet si nüüt.",
  switchAction: "Wächsle",
  switching: "Wächslet…",
  createTitle: "Neui Identität mache",
  createAction: "Identität mache",
  creating: "Wird gmacht…",
  removeAction: "Entfärne",
  cancelAction: "Abbräche",
  handoverAction: "Übergäh",
  signOutAll: "Alli Identitäte abmälde",
};

const GSW_INFORMAL: HeteronymLabels = {
  ...DE_INFORMAL,
  title: "Dini Identitäte",
  lede: "Füehr mehreri unabhängig Kontene under dere Aamäldig — für dich sälber, es Studio, es Pseudonym, en Agänt oder en Roboter. Mit eim Klick wächslisch; öffentlich verbindet si nüüt.",
  notePlaceholder: "Nume für dich sichtbar",
  switchAction: "Wächsle",
  switching: "Wächslet…",
  createTitle: "Neui Identität mache",
  createAction: "Identität mache",
  creating: "Wird gmacht…",
  removeAction: "Entfärne",
  cancelAction: "Abbräche",
  handoverAction: "Übergäh",
  signOutAll: "Alli Identitäte abmälde",
};

const FR: HeteronymLabels = {
  title: "Vos identités",
  lede: "Tenez plusieurs comptes indépendants sous cette connexion — pour vous, un studio, un pseudonyme, un agent ou un robot. Changez en un clic ; rien de public ne les relie.",
  rootBadge: "Principal",
  currentBadge: "Actif",
  switchAction: "Basculer",
  switching: "Basculement…",
  createTitle: "Créer une nouvelle identité",
  nameLabel: "Nom affiché",
  namePlaceholder: "Studio Genève, Pseudonyme, Bot…",
  kindLabel: "Type",
  noteLabel: "Note privée (facultatif)",
  notePlaceholder: "Visible uniquement par vous",
  createAction: "Créer l’identité",
  creating: "Création…",
  removeAction: "Supprimer",
  confirmRemove: "Confirmer la suppression",
  cancelAction: "Annuler",
  handoverAction: "Transférer",
  handoverReady:
    "Lien de transfert à usage unique (valable 7 jours). Une fois accepté, ce compte devient indépendant et quitte votre cercle :",
  copyLink: "Copier le lien",
  copied: "Copié",
  cancelHandover: "Annuler le transfert",
  signOutAll: "Déconnecter toutes les identités",
  kinds: {
    human: "Personne",
    organization: "Organisation",
    agent: "Agent",
    robot: "Robot",
    other: "Autre",
  },
  errors: {
    loadFailed: "Impossible de charger vos identités.",
    createFailed: "Impossible de créer cette identité.",
    switchFailed: "Le basculement a échoué. Réessayez.",
    removeFailed: "Impossible de supprimer cette identité.",
    handoverFailed: "Impossible de créer le lien de transfert.",
    limitReached: "Vous avez atteint le nombre maximal d’identités.",
    emailTaken: "Cette adresse e-mail appartient déjà à un autre compte.",
    handoverInvalid: "Ce lien de transfert est invalide ou a expiré.",
  },
  accept: {
    title: "Reprendre ce compte",
    lede: "Accepter associe votre adresse e-mail à ce compte et coupe tout lien avec son ancien détenteur.",
    emailLabel: "Votre adresse e-mail",
    nameLabel: "Nom affiché",
    submit: "Accepter le compte",
    submitting: "Validation…",
    done: "Ce compte est désormais le vôtre. Connectez-vous avec votre adresse e-mail.",
    signInLink: "Se connecter",
    invalid: "Ce lien de transfert est invalide ou a expiré.",
    loading: "Vérification du lien…",
  },
};

const IT: HeteronymLabels = {
  title: "Le tue identità",
  lede: "Gestisci più account indipendenti sotto questo accesso — per te, uno studio, uno pseudonimo, un agente o un robot. Cambia con un clic; nulla di pubblico li collega.",
  rootBadge: "Principale",
  currentBadge: "Attivo",
  switchAction: "Cambia",
  switching: "Cambio…",
  createTitle: "Crea una nuova identità",
  nameLabel: "Nome visualizzato",
  namePlaceholder: "Studio Lugano, Pseudonimo, Bot…",
  kindLabel: "Tipo",
  noteLabel: "Nota privata (facoltativa)",
  notePlaceholder: "Visibile solo a te",
  createAction: "Crea identità",
  creating: "Creazione…",
  removeAction: "Rimuovi",
  confirmRemove: "Conferma rimozione",
  cancelAction: "Annulla",
  handoverAction: "Cedi",
  handoverReady:
    "Link di cessione monouso (valido 7 giorni). Una volta accettato, questo account diventa indipendente:",
  copyLink: "Copia link",
  copied: "Copiato",
  cancelHandover: "Annulla cessione",
  signOutAll: "Esci da tutte le identità",
  kinds: {
    human: "Persona",
    organization: "Organizzazione",
    agent: "Agente",
    robot: "Robot",
    other: "Altro",
  },
  errors: {
    loadFailed: "Impossibile caricare le tue identità.",
    createFailed: "Impossibile creare questa identità.",
    switchFailed: "Cambio non riuscito. Riprova.",
    removeFailed: "Impossibile rimuovere questa identità.",
    handoverFailed: "Impossibile creare il link di cessione.",
    limitReached: "Hai raggiunto il numero massimo di identità.",
    emailTaken: "Questo indirizzo e-mail appartiene già a un altro account.",
    handoverInvalid: "Questo link di cessione non è valido o è scaduto.",
  },
  accept: {
    title: "Prendi in carico questo account",
    lede: "Accettando assegni il tuo indirizzo e-mail a questo account e rimuovi ogni legame precedente.",
    emailLabel: "Il tuo indirizzo e-mail",
    nameLabel: "Nome visualizzato",
    submit: "Accetta account",
    submitting: "Conferma…",
    done: "Questo account ora è tuo. Accedi con la tua e-mail.",
    signInLink: "Vai all’accesso",
    invalid: "Questo link di cessione non è valido o è scaduto.",
    loading: "Verifica del link…",
  },
};

const RU: HeteronymLabels = {
  title: "Ваши личности",
  lede: "Держите несколько независимых аккаунтов под одним входом — для себя, студии, псевдонима, агента или робота. Переключайтесь в один клик; публично их ничто не связывает.",
  rootBadge: "Основной",
  currentBadge: "Активен",
  switchAction: "Переключиться",
  switching: "Переключение…",
  createTitle: "Создать новую личность",
  nameLabel: "Отображаемое имя",
  namePlaceholder: "Студия, Псевдоним, Бот-исследователь…",
  kindLabel: "Тип",
  noteLabel: "Личная заметка (необязательно)",
  notePlaceholder: "Видна только вам",
  createAction: "Создать личность",
  creating: "Создание…",
  removeAction: "Удалить",
  confirmRemove: "Подтвердить удаление",
  cancelAction: "Отмена",
  handoverAction: "Передать",
  handoverReady:
    "Одноразовая ссылка передачи (действует 7 дней). После принятия аккаунт станет независимым и выйдет из вашего круга:",
  copyLink: "Скопировать ссылку",
  copied: "Скопировано",
  cancelHandover: "Отменить передачу",
  signOutAll: "Выйти из всех личностей",
  kinds: {
    human: "Человек",
    organization: "Организация",
    agent: "Агент",
    robot: "Робот",
    other: "Другое",
  },
  errors: {
    loadFailed: "Не удалось загрузить список личностей.",
    createFailed: "Не удалось создать личность.",
    switchFailed: "Не удалось переключиться. Попробуйте ещё раз.",
    removeFailed: "Не удалось удалить личность.",
    handoverFailed: "Не удалось создать ссылку передачи.",
    limitReached: "Достигнут лимит количества личностей.",
    emailTaken: "Этот адрес электронной почты уже занят другим аккаунтом.",
    handoverInvalid: "Эта ссылка передачи недействительна или истекла.",
  },
  accept: {
    title: "Принять этот аккаунт",
    lede: "После принятия аккаунт привяжется к вашей почте и полностью отделится от прежнего хранителя.",
    emailLabel: "Ваш адрес электронной почты",
    nameLabel: "Отображаемое имя",
    submit: "Принять аккаунт",
    submitting: "Принятие…",
    done: "Теперь этот аккаунт ваш. Войдите по своему адресу почты.",
    signInLink: "Перейти ко входу",
    invalid: "Эта ссылка передачи недействительна или истекла.",
    loading: "Проверка ссылки…",
  },
};

const RM: HeteronymLabels = {
  title: "Vossas identitads",
  lede: "Tegnai plirs contos independents sut questa annunzia — per Vus, in studio, in pseudonim, in agent u in robot. Midai cun in clic; nagut public n’als collia.",
  rootBadge: "Principal",
  currentBadge: "Activ",
  switchAction: "Midar",
  switching: "Mida…",
  createTitle: "Crear ina nova identitad",
  nameLabel: "Num mussà",
  namePlaceholder: "Studio, Pseudonim, Bot…",
  kindLabel: "Tip",
  noteLabel: "Notizia privata (facultativ)",
  notePlaceholder: "Mo visibel per Vus",
  createAction: "Crear identitad",
  creating: "Crea…",
  removeAction: "Allontanar",
  confirmRemove: "Confermar",
  cancelAction: "Interrumper",
  handoverAction: "Surdar",
  handoverReady:
    "Colliaziun da surdada unica (valaivla 7 dis). Cura ch’ella vegn acceptada, daventa quest conto independent:",
  copyLink: "Copiar colliaziun",
  copied: "Copià",
  cancelHandover: "Interrumper surdada",
  signOutAll: "S’annunziar giu da tut las identitads",
  kinds: {
    human: "Persuna",
    organization: "Organisaziun",
    agent: "Agent",
    robot: "Robot",
    other: "Auter",
  },
  errors: {
    loadFailed: "N’ha betg pudì chargiar vossas identitads.",
    createFailed: "N’ha betg pudì crear questa identitad.",
    switchFailed: "La midada n’è betg reussida. Empruvai anc ina giada.",
    removeFailed: "N’ha betg pudì allontanar questa identitad.",
    handoverFailed: "N’ha betg pudì crear la colliaziun da surdada.",
    limitReached: "Il dumber maximal d’identitads è cuntanschì.",
    emailTaken: "Questa adressa d’e-mail tutga gia ad in auter conto.",
    handoverInvalid: "Questa colliaziun da surdada è nunvalaivla u scadida.",
  },
  accept: {
    title: "Surpigliar quest conto",
    lede: "Cun acceptar survegn quest conto vossa adressa d’e-mail e stizza mintga colliaziun precedenta.",
    emailLabel: "Vossa adressa d’e-mail",
    nameLabel: "Num mussà",
    submit: "Acceptar il conto",
    submitting: "Accepta…",
    done: "Quest conto tutga ussa a Vus. S’annunziai cun vossa adressa d’e-mail.",
    signInLink: "A l’annunzia",
    invalid: "Questa colliaziun da surdada è nunvalaivla u scadida.",
    loading: "Verifitgescha la colliaziun…",
  },
};

export function heteronymLabelsFor(
  locale?: string,
  options?: { informal?: boolean },
): HeteronymLabels {
  const base = (locale ?? "en").toLowerCase().split(/[-_]/)[0];
  const informal = options?.informal === true;
  if (base === "de") return informal ? DE_INFORMAL : DE_FORMAL;
  if (base === "gsw") return informal ? GSW_INFORMAL : GSW_FORMAL;
  if (base === "fr") return FR;
  if (base === "it") return IT;
  if (base === "ru") return RU;
  if (base === "rm") return RM;
  return DEFAULT_HETERONYM_LABELS;
}
