import { DEFAULT_AUTH_LABELS, type AuthLabels } from "./labels.js";

/**
 * The account screens' words in every language a fleet product speaks, so a
 * product passes `authLabelsFor(locale)` instead of keeping its own copy.
 * Five copies of these sentences in five repositories would drift the way
 * every copied list in the fleet has; one here cannot.
 *
 * German is written the Swiss way (ss, never ß) and says "Sie"; a product that
 * says "du" passes `{ informal: true }`. Romansh (Rumantsch Grischun)
 * still wants a native reader's pass. A product whose roles have other names
 * overrides `account.roles` and nothing else (Heidi calls its customers
 * learners); a role whose name is "" is not shown. The role names here are the package's generic ones.
 */
const de = {
  passwordVisibility: {
    show: "Passwort anzeigen",
    hide: "Passwort ausblenden",
  },
  recovery: {
    forgot: "Passwort vergessen?",
    send: "Link zum Zurücksetzen schicken",
    sent: "Falls ein Konto mit dieser Adresse wiederhergestellt werden kann, kommt bald ein Link. Prüfen Sie auch den Spamordner.",
    reset: "Passwort zurücksetzen",
    newPassword: "Neues Passwort",
    invalidToken:
      "Dieser Link ist ungültig oder abgelaufen. Fordern Sie einen neuen an.",
    success:
      "Ihr Passwort wurde geändert. Melden Sie sich mit dem neuen Passwort an.",
  },
  signIn: "Anmelden",
  createAccount: "Konto erstellen",
  withSignin: "Weiter mit Google, GitHub oder Facebook",
  withSigninProviders: "Weiter mit {providers}",
  listOr: "oder",
  withOrangecat: "Weiter mit OrangeCat",
  withGithub: "Weiter mit GitHub",
  withPasskey: "Mit Passkey anmelden",
  withLink: "Stattdessen einen Anmeldelink per E-Mail schicken",
  sendLink: "Anmeldelink per E-Mail schicken",
  signUpWithLink: "Stattdessen einen Link per E-Mail senden",
  orEmail: "oder mit E-Mail",
  email: "E-Mail",
  password: "Passwort",
  displayName: "Anzeigename",
  displayNameHint:
    "Freiwillig. Irgendetwas — es muss nicht Ihr echter Name sein.",
  checkInbox:
    "Wir haben einen Link an {email} geschickt. Öffnen Sie ihn auf diesem Gerät. Er gilt 10 Minuten.",
  codePrompt:
    "Auf einem anderen Gerät? Geben Sie hier den 6-stelligen Code aus derselben E-Mail ein.",
  signInWithCode: "Mit dem Code anmelden",
  lightning: {
    withLightning: "Mit einer Lightning-Wallet anmelden",
    name: "Lightning-Wallet",
    prompt:
      "Scannen Sie dies mit Ihrer Lightning-Wallet oder öffnen Sie es in einer Wallet auf diesem Gerät. Es wird nichts bezahlt.",
    qr: "QR-Code für Ihre Lightning-Wallet",
    open: "In meiner Wallet öffnen",
    expired: "Dieser Code ist abgelaufen.",
    retry: "Neuen Code zeigen",
    taken: "Mit dieser Wallet meldet sich bereits ein anderes Konto an.",
  },
  code: {
    invalid:
      "Dieser Code ist nicht gültig. Prüfen Sie ihn oder melden Sie sich mit Ihrer E-Mail an.",
    needsAnotherMethod:
      "Dieses Konto hat eine Anmeldung in zwei Schritten. Melden Sie sich mit E-Mail und Passwort oder einem Passkey an.",
    useEmail: "Stattdessen mit E-Mail anmelden",
  },
  claim: {
    submit: "Konto einrichten",
    verifyEmail:
      "Wir haben einen Link an {email} geschickt. Öffnen Sie ihn, um Ihre Adresse zu bestätigen, und melden Sie sich dann an.",
    signIn:
      "Ihr Konto ist verknüpft. Melden Sie sich an, um mit Ihrem zweiten Schritt abzuschliessen.",
    invalid: "Dieser Code oder Link ist nicht gültig oder abgelaufen.",
    alreadyClaimed:
      "Zu diesem Code gibt es schon ein Konto. Melden Sie sich an oder setzen Sie das Passwort zurück.",
    emailTaken:
      "Diese Adresse gehört zu einem anderen Konto. Nehmen Sie eine andere Adresse oder melden Sie sich zuerst dort an.",
    emailNeedsRecovery:
      "Zu dieser Adresse gibt es ein Konto ohne Passwort. Setzen Sie sein Passwort über «Passwort vergessen?» und kommen Sie dann zurück.",
    linkPasswordMismatch:
      "Zu dieser Adresse gibt es schon ein Konto. Geben Sie dessen Passwort ein, um beide zu verknüpfen.",
    verifiedEmailMismatch:
      "Dieser Zugang gehört zu einer anderen, bestätigten Adresse. Verwenden Sie diese Adresse.",
    emailInvalid: "Geben Sie eine E-Mail-Adresse an, die Post empfangen kann.",
  },
  ways: {
    more: "Weitere Wege zur Anmeldung",
    notYet: "Noch nicht verbunden",
  },
  confirm: {
    title: "Bestätigen Sie zuerst, dass Sie es sind",
    why: "Ihre Anmeldung ist schon eine Weile her. Wer ändert, wie Sie sich anmelden, wird nochmals gefragt, damit das niemand sonst an einem offenen Computer tut.",
    withPasskey: "Mit einem Passkey bestätigen",
    byEmail: "Code an {email} schicken",
    code: "Der 6-stellige Code, den wir an {email} geschickt haben",
    cancel: "Jetzt nicht",
  },
  passkey: {
    elsewhere:
      "Dieser Computer kann selbst keinen Passkey aufbewahren. Öffnen Sie diese Seite auf Ihrem Telefon und fügen Sie dort einen hinzu, oder nehmen Sie einen Sicherheitsschlüssel.",
    other: "Telefon oder Sicherheitsschlüssel verwenden",
    name: "{browser} auf {system}",
    added: "Passkey hinzugefügt.",
    cancelled:
      "Es wurde kein Passkey hinzugefügt: Das Fenster wurde geschlossen oder die Zeit lief ab. Hat dieser Computer keinen Fingerabdruckleser, wählen Sie in jenem Fenster Ihr Telefon und scannen Sie damit den Code.",
    exists: "Dieses Gerät hat schon einen Passkey für dieses Konto.",
    unsupported:
      "Dieser Browser kann keine Passkeys erstellen. Ein anderer kann es.",
  },
  picture: {
    choose: "Bild auswählen",
    change: "Bild ändern",
    remove: "Entfernen",
    unreadable: "Diese Datei ist kein Bild, das dieser Browser lesen kann.",
  },
  confirmInbox:
    "Wir haben einen Link an {email} geschickt. Öffnen Sie ihn, um die Adresse zu bestätigen und das Konto fertig einzurichten.",
  back: "Zurück",
  totpPrompt: "Geben Sie den 6-stelligen Code aus Ihrer Authenticator-App ein.",
  backupPrompt:
    "Geben Sie einen der Backup-Codes ein, die Sie beim Einrichten gespeichert haben.",
  totpCode: "Code",
  backupCode: "Backup-Code",
  trustDevice: "Diesem Gerät 30 Tage lang vertrauen",
  verify: "Bestätigen",
  useTotp: "Stattdessen die Authenticator-App verwenden",
  useBackup: "Stattdessen einen Backup-Code verwenden",
  resendVerification: "Bestätigungslink nochmals schicken",
  noAccount: "Noch kein Konto?",
  haveAccount: "Schon ein Konto?",
  errors: {
    rateLimited:
      "Zu viele Versuche. Warten Sie ein paar Minuten und versuchen Sie es dann nochmals.",
    unavailable:
      "Konten sind gerade nicht verfügbar. Versuchen Sie es etwas später nochmals.",
    generic:
      "Das hat nicht geklappt. Versuchen Sie es nochmals oder wählen Sie einen anderen Weg.",
    emailFirst: "Geben Sie zuerst Ihre E-Mail-Adresse ein.",
    INVALID_EMAIL_OR_PASSWORD:
      "E-Mail und Passwort passen nicht zusammen. Prüfen Sie beides oder melden Sie sich mit einem Link an.",
    EMAIL_NOT_VERIFIED:
      "Bestätigen Sie zuerst Ihre E-Mail-Adresse — der Link ist in Ihrem Posteingang.",
    USER_ALREADY_EXISTS:
      "Mit dieser Adresse gibt es schon ein Konto. Melden Sie sich stattdessen an.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Mit dieser Adresse gibt es schon ein Konto. Melden Sie sich stattdessen an.",
    PASSWORD_TOO_SHORT: "Bitte geben Sie ein Passwort ein.",
    PASSWORD_TOO_LONG: "Das Passwort darf höchstens 128 Zeichen haben.",
    INVALID_EMAIL: "Das sieht nicht nach einer E-Mail-Adresse aus.",
    INVALID_CODE:
      "Dieser Code stimmt nicht oder ist abgelaufen. Nehmen Sie den neuesten.",
    INVALID_TWO_FACTOR_CODE:
      "Dieser Code stimmt nicht oder ist abgelaufen. Nehmen Sie den neuesten.",
    SESSION_EXPIRED:
      "Melden Sie sich zur Sicherheit erneut an, bevor Sie das ändern.",
    INVALID_PASSWORD: "Dieses Passwort stimmt nicht.",
    notRegistered:
      "Mit dieser Adresse gibt es noch kein Konto. Erstellen Sie eines oder prüfen Sie die Schreibweise.",
    noPasswordSet:
      "Für dieses Konto ist kein Passwort gesetzt. Melden Sie sich mit einem Link, einem Passkey oder einem verbundenen Anbieter an.",
    wrongPassword:
      "Das Passwort stimmt nicht. Versuchen Sie es noch einmal oder melden Sie sich mit einem Link an.",
  },
  account: {
    addEmail: "E-Mail-Adresse hinzufügen",
    addEmailHint:
      "Wenn die Adresse verwendet werden kann, senden wir einen Bestätigungslink. Öffnen Sie ihn und kommen Sie hierher zurück.",
    sendEmailVerification: "Bestätigung senden",
    emailVerificationSent:
      "Wenn die Adresse verwendet werden kann, ist ein Bestätigungslink unterwegs. Öffnen Sie ihn und kommen Sie hierher zurück.",
    addPasswordByEmail: "Passwort per E-Mail hinzufügen",
    passwordEmailSent:
      "Wenn die Adresse E-Mails empfangen kann, ist ein Passwort-Link unterwegs.",
    devices: "Andere Geräte",
    devicesLede:
      "Noch irgendwo angemeldet, wo Sie es nicht mehr brauchen? Das beendet jede Sitzung ausser dieser.",
    signOutOthers: "Überall sonst abmelden",
    othersSignedOut: "Erledigt. Nur dieses Gerät ist angemeldet.",
    linkTaken:
      "Nicht hinzugefügt: Damit meldet sich hier schon ein anderes Konto an. Melden Sie sich ab, damit wieder an, und löschen Sie zuerst jenes Konto, wenn Sie es nicht mehr brauchen.",
    linkFailed:
      "Nicht hinzugefügt. Es wurde nichts geändert; Sie können es noch einmal versuchen.",
    profile: "Profil",
    noEmail: "Keine hinzugefügt",
    unverified: "noch nicht bestätigt",
    role: "Rolle",
    roles: {
      customer: "Kundin oder Kunde",
      helper: "Helferin oder Helfer",
      professional: "Fachperson",
      staff: "Team",
      admin: "Administration",
    },
    save: "Speichern",
    saved: "Gespeichert.",
    methods: "Wege zur Anmeldung",
    methodPassword: "E-Mail und Passwort",
    link: "{method} hinzufügen",
    passkeys: "Passkeys",
    passkeysLede:
      "Mit Fingerabdruck, Gesicht oder Geräte-PIN anmelden statt mit Passwort.",
    passkeyDefaultName: "Passkey",
    remove: "Entfernen",
    addPasskey: "Passkey hinzufügen",
    twoFactor: "Anmeldung in zwei Schritten",
    twoFactorOn:
      "Ein. Bei der Anmeldung wird ein Code aus Ihrer Authenticator-App verlangt.",
    twoFactorOff:
      "Aus. Schalten Sie sie ein, um bei jeder Anmeldung einen Code zu verlangen.",
    currentPassword: "Aktuelles Passwort",
    currentPasswordHint:
      "Nötig, wenn Ihr Konto ein Passwort hat. Ohne Passwort zuerst neu anmelden.",
    scan: "Fügen Sie dieses Konto Ihrer Authenticator-App hinzu und geben Sie dann den angezeigten Code ein.",
    openAuthenticator: "In der Authenticator-App öffnen",
    scanQr: "QR-Code für die Authenticator-App",
    secret: "Oder diesen Schlüssel in der App eingeben:",
    backupCodes:
      "Bewahren Sie diese Backup-Codes sicher auf. Jeder funktioniert einmal, falls Sie Ihr Telefon verlieren.",
    turnOn: "Einschalten",
    turnOff: "Ausschalten",
    setUp: "Einrichten",
    leave: "Abmelden oder gehen",
    signOut: "Abmelden",
    deleteConfirm: "Um Ihr Konto und alles darin zu löschen, tippen Sie {word}",
    deleteWord: "löschen",
    delete: "Mein Konto löschen",
  },
} satisfies AuthLabels;

/** The same for a product that says "du" to people. A test holds that no "Sie" is left. */
const deInformal: AuthLabels = {
  ...de,
  recovery: {
    ...de.recovery,
    sent: "Falls ein Konto mit dieser Adresse wiederhergestellt werden kann, kommt bald ein Link. Schau auch im Spamordner nach.",
    invalidToken:
      "Dieser Link ist ungültig oder abgelaufen. Fordere einen neuen an.",
    success:
      "Dein Passwort wurde geändert. Melde dich mit dem neuen Passwort an.",
  },
  displayNameHint:
    "Freiwillig. Irgendetwas — es muss nicht dein echter Name sein.",
  checkInbox:
    "Wir haben einen Link an {email} geschickt. Öffne ihn auf diesem Gerät. Er gilt 10 Minuten.",
  codePrompt:
    "Auf einem anderen Gerät? Gib hier den 6-stelligen Code aus derselben E-Mail ein.",
  lightning: {
    ...de.lightning,
    prompt:
      "Scanne dies mit deiner Lightning-Wallet oder öffne es in einer Wallet auf diesem Gerät. Es wird nichts bezahlt.",
    qr: "QR-Code für deine Lightning-Wallet",
  },
  code: {
    ...de.code,
    invalid:
      "Dieser Code ist nicht gültig. Prüfe ihn oder melde dich mit deiner E-Mail an.",
    needsAnotherMethod:
      "Dieses Konto hat eine Anmeldung in zwei Schritten. Melde dich mit E-Mail und Passwort oder einem Passkey an.",
  },
  claim: {
    ...de.claim,
    verifyEmail:
      "Wir haben einen Link an {email} geschickt. Öffne ihn, um deine Adresse zu bestätigen, und melde dich dann an.",
    signIn:
      "Dein Konto ist verknüpft. Melde dich an, um mit deinem zweiten Schritt abzuschliessen.",
    alreadyClaimed:
      "Zu diesem Code gibt es schon ein Konto. Melde dich an oder setze das Passwort zurück.",
    emailTaken:
      "Diese Adresse gehört zu einem anderen Konto. Nimm eine andere Adresse oder melde dich zuerst dort an.",
    emailNeedsRecovery:
      "Zu dieser Adresse gibt es ein Konto ohne Passwort. Setze sein Passwort über «Passwort vergessen?» und komm dann zurück.",
    linkPasswordMismatch:
      "Zu dieser Adresse gibt es schon ein Konto. Gib dessen Passwort ein, um beide zu verknüpfen.",
    verifiedEmailMismatch:
      "Dieser Zugang gehört zu einer anderen, bestätigten Adresse. Verwende diese Adresse.",
    emailInvalid: "Gib eine E-Mail-Adresse an, die Post empfangen kann.",
  },
  confirm: {
    ...de.confirm,
    title: "Bestätige zuerst, dass du es bist",
    why: "Deine Anmeldung ist schon eine Weile her. Wer ändert, wie du dich anmeldest, wird nochmals gefragt, damit das niemand sonst an einem offenen Computer tut.",
  },
  passkey: {
    ...de.passkey,
    elsewhere:
      "Dieser Computer kann selbst keinen Passkey aufbewahren. Öffne diese Seite auf deinem Telefon und füge dort einen hinzu, oder nimm einen Sicherheitsschlüssel.",
    cancelled:
      "Es wurde kein Passkey hinzugefügt: Das Fenster wurde geschlossen oder die Zeit lief ab. Hat dieser Computer keinen Fingerabdruckleser, wähle in jenem Fenster dein Telefon und scanne damit den Code.",
  },
  confirmInbox:
    "Wir haben einen Link an {email} geschickt. Öffne ihn, um die Adresse zu bestätigen und das Konto fertig einzurichten.",
  totpPrompt: "Gib den 6-stelligen Code aus deiner Authenticator-App ein.",
  backupPrompt:
    "Gib einen der Backup-Codes ein, die du beim Einrichten gespeichert hast.",
  errors: {
    ...de.errors,
    rateLimited:
      "Zu viele Versuche. Warte ein paar Minuten und versuche es dann nochmals.",
    unavailable:
      "Konten sind gerade nicht verfügbar. Versuche es etwas später nochmals.",
    generic:
      "Das hat nicht geklappt. Versuche es nochmals oder wähle einen anderen Weg.",
    emailFirst: "Gib zuerst deine E-Mail-Adresse ein.",
    INVALID_EMAIL_OR_PASSWORD:
      "E-Mail und Passwort passen nicht zusammen. Prüfe beides oder melde dich mit einem Link an.",
    EMAIL_NOT_VERIFIED:
      "Bestätige zuerst deine E-Mail-Adresse — der Link ist in deinem Posteingang.",
    USER_ALREADY_EXISTS:
      "Mit dieser Adresse gibt es schon ein Konto. Melde dich stattdessen an.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Mit dieser Adresse gibt es schon ein Konto. Melde dich stattdessen an.",
    PASSWORD_TOO_SHORT: "Bitte gib ein Passwort ein.",
    INVALID_CODE:
      "Dieser Code stimmt nicht oder ist abgelaufen. Nimm den neuesten.",
    INVALID_TWO_FACTOR_CODE:
      "Dieser Code stimmt nicht oder ist abgelaufen. Nimm den neuesten.",
    SESSION_EXPIRED:
      "Melde dich zur Sicherheit erneut an, bevor du das änderst.",
    notRegistered:
      "Mit dieser Adresse gibt es noch kein Konto. Erstelle eines oder prüfe die Schreibweise.",
    noPasswordSet:
      "Für dieses Konto ist kein Passwort gesetzt. Melde dich mit einem Link, einem Passkey oder einem verbundenen Anbieter an.",
    wrongPassword:
      "Das Passwort stimmt nicht. Versuche es noch einmal oder melde dich mit einem Link an.",
  },
  account: {
    ...de.account,
    addEmail: "E-Mail-Adresse hinzufügen",
    addEmailHint:
      "Wenn die Adresse verwendet werden kann, senden wir dir einen Bestätigungslink. Öffne ihn und komm hierher zurück.",
    sendEmailVerification: "Bestätigung senden",
    emailVerificationSent:
      "Wenn die Adresse verwendet werden kann, ist ein Bestätigungslink unterwegs. Öffne ihn und komm hierher zurück.",
    addPasswordByEmail: "Passwort per E-Mail hinzufügen",
    passwordEmailSent:
      "Wenn die Adresse E-Mails empfangen kann, ist ein Passwort-Link unterwegs.",
    devicesLede:
      "Noch irgendwo angemeldet, wo du es nicht mehr brauchst? Das beendet jede Sitzung ausser dieser.",
    linkTaken:
      "Nicht hinzugefügt: Damit meldet sich hier schon ein anderes Konto an. Melde dich ab, damit wieder an, und lösche zuerst jenes Konto, wenn du es nicht mehr brauchst.",
    linkFailed:
      "Nicht hinzugefügt. Es wurde nichts geändert; du kannst es noch einmal versuchen.",
    noEmail: "Keine hinzugefügt",
    twoFactorOn:
      "Ein. Bei der Anmeldung wird ein Code aus deiner Authenticator-App verlangt.",
    twoFactorOff:
      "Aus. Schalte sie ein, um bei jeder Anmeldung einen Code zu verlangen.",
    currentPasswordHint:
      "Nötig, wenn dein Konto ein Passwort hat. Ohne Passwort zuerst neu anmelden.",
    scan: "Füge dieses Konto deiner Authenticator-App hinzu und gib dann den angezeigten Code ein.",
    backupCodes:
      "Bewahre diese Backup-Codes sicher auf. Jeder funktioniert einmal, falls du dein Telefon verlierst.",
    deleteConfirm: "Um dein Konto und alles darin zu löschen, tippe {word}",
  },
};

const fr: AuthLabels = {
  passwordVisibility: {
    show: "Afficher le mot de passe",
    hide: "Masquer le mot de passe",
  },
  recovery: {
    forgot: "Mot de passe oublié ?",
    send: "Envoyer un lien de réinitialisation",
    sent: "Si un compte peut être récupéré à cette adresse, un lien arrivera bientôt. Vérifiez aussi les courriers indésirables.",
    reset: "Réinitialiser le mot de passe",
    newPassword: "Nouveau mot de passe",
    invalidToken: "Ce lien est invalide ou a expiré. Demandez un nouveau lien.",
    success:
      "Votre mot de passe a été modifié. Connectez-vous avec le nouveau mot de passe.",
  },
  signIn: "Se connecter",
  createAccount: "Créer un compte",
  withSignin: "Continuer avec Google, GitHub ou Facebook",
  withSigninProviders: "Continuer avec {providers}",
  listOr: "ou",
  withOrangecat: "Continuer avec OrangeCat",
  withGithub: "Continuer avec GitHub",
  withPasskey: "Se connecter avec une clé d'accès",
  withLink: "M'envoyer plutôt un lien de connexion par e-mail",
  sendLink: "M'envoyer un lien de connexion par e-mail",
  signUpWithLink: "M'envoyer plutôt un lien par e-mail",
  orEmail: "ou avec un e-mail",
  email: "E-mail",
  password: "Mot de passe",
  displayName: "Nom affiché",
  displayNameHint:
    "Facultatif. Ce que vous voulez — pas forcément votre vrai nom.",
  checkInbox:
    "Nous avons envoyé un lien à {email}. Ouvrez-le sur cet appareil pour continuer. Il est valable 10 minutes.",
  codePrompt:
    "Sur un autre appareil ? Saisissez ici le code à 6 chiffres du même e-mail.",
  signInWithCode: "Se connecter avec le code",
  lightning: {
    withLightning: "Se connecter avec un portefeuille Lightning",
    name: "Portefeuille Lightning",
    prompt:
      "Scannez ceci avec votre portefeuille Lightning, ou ouvrez-le dans un portefeuille sur cet appareil. Rien n’est payé.",
    qr: "Code QR pour votre portefeuille Lightning",
    open: "Ouvrir dans mon portefeuille",
    expired: "Ce code a expiré.",
    retry: "Afficher un nouveau code",
    taken: "Ce portefeuille se connecte déjà à un autre compte.",
  },
  code: {
    invalid:
      "Ce code n’est pas valable. Vérifiez-le ou connectez-vous avec votre e-mail.",
    needsAnotherMethod:
      "Ce compte a une connexion en deux étapes. Connectez-vous avec votre e-mail et votre mot de passe ou une clé d’accès.",
    useEmail: "Me connecter plutôt avec mon e-mail",
  },
  claim: {
    submit: "Créer mon compte",
    verifyEmail:
      "Nous avons envoyé un lien à {email}. Ouvrez-le pour confirmer votre adresse, puis connectez-vous.",
    signIn:
      "Votre compte est relié. Connectez-vous pour terminer avec votre deuxième étape.",
    invalid: "Ce code ou ce lien n’est pas valable, ou il a expiré.",
    alreadyClaimed:
      "Ce code a déjà un compte. Connectez-vous ou réinitialisez son mot de passe.",
    emailTaken:
      "Cette adresse appartient à un autre compte. Utilisez une autre adresse ou connectez-vous d’abord à ce compte.",
    emailNeedsRecovery:
      "Cette adresse a déjà un compte sans mot de passe. Définissez son mot de passe via « Mot de passe oublié ? », puis revenez.",
    linkPasswordMismatch:
      "Cette adresse a déjà un compte. Saisissez le mot de passe de ce compte pour relier les deux.",
    verifiedEmailMismatch:
      "Cet accès est lié à une autre adresse confirmée. Utilisez cette adresse.",
    emailInvalid: "Indiquez une adresse e-mail qui peut recevoir du courrier.",
  },
  ways: {
    more: "Autres façons de se connecter",
    notYet: "Pas encore relié",
  },
  confirm: {
    title: "Confirmez d’abord que c’est bien vous",
    why: "Votre connexion date un peu. Pour changer la façon de se connecter, nous redemandons, afin que personne d’autre ne le fasse sur un ordinateur laissé ouvert.",
    withPasskey: "Confirmer avec une clé d’accès",
    byEmail: "Envoyer un code à {email}",
    code: "Le code à 6 chiffres envoyé à {email}",
    cancel: "Pas maintenant",
  },
  passkey: {
    elsewhere:
      "Cet ordinateur ne peut pas garder lui-même une clé d'accès. Ouvrez cette page sur votre téléphone et ajoutez-en une là, ou utilisez une clé de sécurité.",
    other: "Utiliser un téléphone ou une clé de sécurité",
    name: "{browser} sur {system}",
    added: "Clé d’accès ajoutée.",
    cancelled:
      "Aucune clé d’accès n’a été ajoutée : la fenêtre a été fermée ou le temps est écoulé. Si cet ordinateur n’a pas de lecteur d’empreintes, choisissez votre téléphone dans cette fenêtre et scannez le code avec lui.",
    exists: "Cet appareil a déjà une clé d’accès pour ce compte.",
    unsupported:
      "Ce navigateur ne peut pas créer de clé d’accès. Un autre le peut.",
  },
  picture: {
    choose: "Choisir une image",
    change: "Changer l’image",
    remove: "Retirer",
    unreadable: "Ce fichier n’est pas une image que ce navigateur sait lire.",
  },
  confirmInbox:
    "Nous avons envoyé un lien à {email}. Ouvrez-le pour confirmer votre adresse et terminer la création du compte.",
  back: "Retour",
  totpPrompt:
    "Saisissez le code à 6 chiffres de votre application d'authentification.",
  backupPrompt:
    "Saisissez l'un des codes de secours enregistrés lors de la configuration.",
  totpCode: "Code",
  backupCode: "Code de secours",
  trustDevice: "Faire confiance à cet appareil pendant 30 jours",
  verify: "Vérifier",
  useTotp: "Utiliser plutôt l'application d'authentification",
  useBackup: "Utiliser plutôt un code de secours",
  resendVerification: "Renvoyer le lien de confirmation",
  noAccount: "Pas encore de compte ?",
  haveAccount: "Vous avez déjà un compte ?",
  errors: {
    rateLimited:
      "Trop de tentatives. Attendez quelques minutes, puis réessayez.",
    unavailable:
      "Les comptes ne sont pas disponibles pour le moment. Réessayez un peu plus tard.",
    generic:
      "Cela n'a pas fonctionné. Réessayez, ou choisissez une autre façon de vous connecter.",
    emailFirst: "Saisissez d'abord votre adresse e-mail.",
    INVALID_EMAIL_OR_PASSWORD:
      "Cet e-mail et ce mot de passe ne correspondent pas. Vérifiez les deux, ou connectez-vous avec un lien.",
    EMAIL_NOT_VERIFIED:
      "Confirmez d'abord votre adresse e-mail — le lien est dans votre boîte de réception.",
    USER_ALREADY_EXISTS:
      "Un compte existe déjà avec cette adresse. Connectez-vous plutôt.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Un compte existe déjà avec cette adresse. Connectez-vous plutôt.",
    PASSWORD_TOO_SHORT: "Saisissez un mot de passe.",
    PASSWORD_TOO_LONG: "Le mot de passe peut compter au plus 128 caractères.",
    INVALID_EMAIL: "Cela ne ressemble pas à une adresse e-mail.",
    INVALID_CODE: "Ce code n'est pas bon ou a expiré. Essayez le plus récent.",
    INVALID_TWO_FACTOR_CODE:
      "Ce code n'est pas bon ou a expiré. Essayez le plus récent.",
    SESSION_EXPIRED: "Par sécurité, reconnectez-vous avant de modifier ceci.",
    INVALID_PASSWORD: "Ce mot de passe n'est pas bon.",
    notRegistered:
      "Aucun compte n'existe encore avec cette adresse. Créez-en un ou vérifiez l'orthographe.",
    noPasswordSet:
      "Ce compte n'a pas de mot de passe. Connectez-vous avec un lien, une clé d'accès ou un service lié.",
    wrongPassword:
      "Ce mot de passe ne correspond pas. Réessayez ou connectez-vous avec un lien.",
  },
  account: {
    addEmail: "Ajouter une adresse e-mail",
    addEmailHint:
      "Si cette adresse peut être utilisée, nous enverrons un lien de confirmation. Ouvrez-le puis revenez ici.",
    sendEmailVerification: "Envoyer la confirmation",
    emailVerificationSent:
      "Si cette adresse peut être utilisée, un lien de confirmation est en route. Ouvrez-le puis revenez ici.",
    addPasswordByEmail: "Ajouter un mot de passe par e-mail",
    passwordEmailSent:
      "Si cette adresse peut recevoir des e-mails, un lien pour le mot de passe est en route.",
    devices: "Autres appareils",
    devicesLede:
      "Encore connecté quelque part où vous n'en avez plus besoin ? Ceci met fin à toutes les sessions sauf celle-ci.",
    signOutOthers: "Se déconnecter partout ailleurs",
    othersSignedOut: "C'est fait. Seul cet appareil est connecté.",
    linkTaken:
      "Rien n'a été ajouté : ce moyen ouvre déjà un autre compte ici. Déconnectez-vous, connectez-vous avec lui, et supprimez d'abord ce compte si vous n'en avez plus besoin.",
    linkFailed: "Rien n'a été ajouté ni changé ; vous pouvez réessayer.",
    profile: "Profil",
    noEmail: "Non ajoutée",
    unverified: "pas encore confirmé",
    role: "Rôle",
    roles: {
      customer: "Client·e",
      helper: "Aide",
      professional: "Professionnel·le",
      staff: "Équipe",
      admin: "Administration",
    },
    save: "Enregistrer",
    saved: "Enregistré.",
    methods: "Façons de se connecter",
    methodPassword: "E-mail et mot de passe",
    link: "Ajouter {method}",
    passkeys: "Clés d'accès",
    passkeysLede:
      "Connectez-vous avec votre empreinte, votre visage ou le code de l'appareil plutôt qu'un mot de passe.",
    passkeyDefaultName: "Clé d'accès",
    remove: "Retirer",
    addPasskey: "Ajouter une clé d'accès",
    twoFactor: "Connexion en deux étapes",
    twoFactorOn:
      "Activée. La connexion demande un code de votre application d'authentification.",
    twoFactorOff:
      "Désactivée. Activez-la pour demander un code à chaque connexion.",
    currentPassword: "Mot de passe actuel",
    currentPasswordHint:
      "Nécessaire si votre compte a un mot de passe. Sans mot de passe, reconnectez-vous d'abord.",
    scan: "Ajoutez ce compte à votre application d'authentification, puis saisissez le code affiché.",
    openAuthenticator: "Ouvrir dans l'application d'authentification",
    scanQr: "Code QR pour votre application d’authentification",
    secret: "Ou saisissez cette clé dans l’application :",
    backupCodes:
      "Conservez ces codes de secours en lieu sûr. Chacun fonctionne une fois si vous perdez votre téléphone.",
    turnOn: "Activer",
    turnOff: "Désactiver",
    setUp: "Configurer",
    leave: "Se déconnecter ou partir",
    signOut: "Se déconnecter",
    deleteConfirm:
      "Pour supprimer votre compte et tout son contenu, tapez {word}",
    deleteWord: "supprimer",
    delete: "Supprimer mon compte",
  },
};

const it: AuthLabels = {
  passwordVisibility: { show: "Mostra password", hide: "Nascondi password" },
  recovery: {
    forgot: "Password dimenticata?",
    send: "Invia un link per reimpostarla",
    sent: "Se un account può essere recuperato a questo indirizzo, riceverai presto un link. Controlla anche la posta indesiderata.",
    reset: "Reimposta password",
    newPassword: "Nuova password",
    invalidToken: "Questo link non è valido o è scaduto. Richiedine uno nuovo.",
    success: "La password è stata cambiata. Accedi con la nuova password.",
  },
  signIn: "Accedi",
  createAccount: "Crea un account",
  withSignin: "Continua con Google, GitHub o Facebook",
  withSigninProviders: "Continua con {providers}",
  listOr: "o",
  withOrangecat: "Continua con OrangeCat",
  withGithub: "Continua con GitHub",
  withPasskey: "Accedi con una passkey",
  withLink: "Inviami invece un link di accesso via e-mail",
  sendLink: "Inviami un link di accesso via e-mail",
  signUpWithLink: "Inviami invece un link via e-mail",
  orEmail: "oppure con l'e-mail",
  email: "E-mail",
  password: "Password",
  displayName: "Nome visualizzato",
  displayNameHint:
    "Facoltativo. Quello che vuoi — non deve essere il tuo vero nome.",
  checkInbox:
    "Abbiamo inviato un link a {email}. Aprilo su questo dispositivo per continuare. Vale 10 minuti.",
  codePrompt:
    "Su un altro dispositivo? Inserisci qui il codice di 6 cifre della stessa e-mail.",
  signInWithCode: "Accedi con il codice",
  lightning: {
    withLightning: "Accedi con un portafoglio Lightning",
    name: "Portafoglio Lightning",
    prompt:
      "Scansiona questo con il tuo portafoglio Lightning, oppure aprilo in un portafoglio su questo dispositivo. Non si paga nulla.",
    qr: "Codice QR per il tuo portafoglio Lightning",
    open: "Apri nel mio portafoglio",
    expired: "Questo codice è scaduto.",
    retry: "Mostra un nuovo codice",
    taken: "Questo portafoglio accede già a un altro account.",
  },
  code: {
    invalid:
      "Questo codice non è valido. Controllalo o accedi con la tua e-mail.",
    needsAnotherMethod:
      "Questo account ha l’accesso in due passaggi. Accedi con e-mail e password o con una passkey.",
    useEmail: "Accedi invece con l’e-mail",
  },
  claim: {
    submit: "Crea il mio account",
    verifyEmail:
      "Abbiamo inviato un link a {email}. Aprilo per confermare il tuo indirizzo, poi accedi.",
    signIn:
      "Il tuo account è collegato. Accedi per completare con il secondo passaggio.",
    invalid: "Questo codice o link non è valido o è scaduto.",
    alreadyClaimed:
      "Questo codice ha già un account. Accedi o reimposta la password.",
    emailTaken:
      "Questo indirizzo appartiene a un altro account. Usa un altro indirizzo o accedi prima a quell’account.",
    emailNeedsRecovery:
      "Questo indirizzo ha già un account senza password. Imposta la password con «Password dimenticata?», poi torna qui.",
    linkPasswordMismatch:
      "Questo indirizzo ha già un account. Inserisci la password di quell’account per collegarli.",
    verifiedEmailMismatch:
      "Questo accesso è legato a un altro indirizzo confermato. Usa quell’indirizzo.",
    emailInvalid: "Indica un indirizzo e-mail che possa ricevere posta.",
  },
  ways: {
    more: "Altri modi per accedere",
    notYet: "Non ancora collegato",
  },
  confirm: {
    title: "Prima conferma che sei tu",
    why: "Hai effettuato l’accesso un po’ di tempo fa. Per cambiare il modo di accedere lo chiediamo di nuovo, così nessun altro può farlo su un computer lasciato aperto.",
    withPasskey: "Conferma con una passkey",
    byEmail: "Invia un codice a {email}",
    code: "Il codice di 6 cifre inviato a {email}",
    cancel: "Non ora",
  },
  passkey: {
    elsewhere:
      "Questo computer non può conservare una passkey. Apra questa pagina sul telefono e la aggiunga lì, oppure usi una chiave di sicurezza.",
    other: "Usa un telefono o una chiave di sicurezza",
    name: "{browser} su {system}",
    added: "Passkey aggiunta.",
    cancelled:
      "Nessuna passkey aggiunta: la finestra è stata chiusa o il tempo è scaduto. Se questo computer non ha un lettore di impronte, scegli il telefono in quella finestra e scansiona il codice.",
    exists: "Questo dispositivo ha già una passkey per questo account.",
    unsupported: "Questo browser non può creare passkey. Un altro sì.",
  },
  picture: {
    choose: "Scegli un’immagine",
    change: "Cambia l’immagine",
    remove: "Rimuovi",
    unreadable: "Questo file non è un’immagine che il browser può leggere.",
  },
  confirmInbox:
    "Abbiamo inviato un link a {email}. Aprilo per confermare l'indirizzo e completare la creazione dell'account.",
  back: "Indietro",
  totpPrompt: "Inserisci il codice di 6 cifre della tua app di autenticazione.",
  backupPrompt:
    "Inserisci uno dei codici di riserva salvati durante la configurazione.",
  totpCode: "Codice",
  backupCode: "Codice di riserva",
  trustDevice: "Considera affidabile questo dispositivo per 30 giorni",
  verify: "Verifica",
  useTotp: "Usa invece l'app di autenticazione",
  useBackup: "Usa invece un codice di riserva",
  resendVerification: "Invia di nuovo il link di conferma",
  noAccount: "Non hai ancora un account?",
  haveAccount: "Hai già un account?",
  errors: {
    rateLimited: "Troppi tentativi. Aspetta qualche minuto, poi riprova.",
    unavailable:
      "Gli account non sono disponibili al momento. Riprova tra poco.",
    generic:
      "Non ha funzionato. Riprova, oppure scegli un altro modo per accedere.",
    emailFirst: "Inserisci prima il tuo indirizzo e-mail.",
    INVALID_EMAIL_OR_PASSWORD:
      "E-mail e password non corrispondono. Controlla entrambe, oppure accedi con un link.",
    EMAIL_NOT_VERIFIED:
      "Conferma prima il tuo indirizzo e-mail — il link è nella tua casella di posta.",
    USER_ALREADY_EXISTS:
      "Esiste già un account con questo indirizzo. Accedi invece.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Esiste già un account con questo indirizzo. Accedi invece.",
    PASSWORD_TOO_SHORT: "Inserisci una password.",
    PASSWORD_TOO_LONG: "La password può avere al massimo 128 caratteri.",
    INVALID_EMAIL: "Non sembra un indirizzo e-mail.",
    INVALID_CODE:
      "Questo codice non è corretto o è scaduto. Prova il più recente.",
    INVALID_TWO_FACTOR_CODE:
      "Questo codice non è corretto o è scaduto. Prova il più recente.",
    SESSION_EXPIRED:
      "Per sicurezza, accedi di nuovo prima di modificare questo.",
    INVALID_PASSWORD: "Questa password non è corretta.",
    notRegistered:
      "Non esiste ancora un account con questo indirizzo. Creane uno o controlla come è scritto.",
    noPasswordSet:
      "Questo account non ha una password impostata. Accedi con un link, una passkey o un servizio collegato.",
    wrongPassword: "La password non corrisponde. Riprova o accedi con un link.",
  },
  account: {
    addEmail: "Aggiungi un indirizzo e-mail",
    addEmailHint:
      "Se questo indirizzo può essere usato, invieremo un link di conferma. Aprilo e torna qui.",
    sendEmailVerification: "Invia conferma",
    emailVerificationSent:
      "Se questo indirizzo può essere usato, un link di conferma è in arrivo. Aprilo e torna qui.",
    addPasswordByEmail: "Aggiungi una password via e-mail",
    passwordEmailSent:
      "Se questo indirizzo può ricevere e-mail, un link per la password è in arrivo.",
    devices: "Altri dispositivi",
    devicesLede:
      "Ancora connesso dove non serve più? Questo chiude ogni sessione tranne questa.",
    signOutOthers: "Esci da tutti gli altri",
    othersSignedOut: "Fatto. Solo questo dispositivo è connesso.",
    linkTaken:
      "Non è stato aggiunto: apre già un altro account qui. Esca, acceda con quello ed elimini prima quell'account se non serve più.",
    linkFailed: "Non è stato aggiunto. Nulla è cambiato; può riprovare.",
    profile: "Profilo",
    noEmail: "Non aggiunta",
    unverified: "non ancora confermato",
    role: "Ruolo",
    roles: {
      customer: "Cliente",
      helper: "Aiuto",
      professional: "Professionista",
      staff: "Team",
      admin: "Amministrazione",
    },
    save: "Salva",
    saved: "Salvato.",
    methods: "Modi per accedere",
    methodPassword: "E-mail e password",
    link: "Aggiungi {method}",
    passkeys: "Passkey",
    passkeysLede:
      "Accedi con impronta, volto o PIN del dispositivo invece che con una password.",
    passkeyDefaultName: "Passkey",
    remove: "Rimuovi",
    addPasskey: "Aggiungi una passkey",
    twoFactor: "Accesso in due passaggi",
    twoFactorOn:
      "Attivo. L'accesso chiede un codice dalla tua app di autenticazione.",
    twoFactorOff:
      "Disattivato. Attivalo per chiedere un codice a ogni accesso.",
    currentPassword: "Password attuale",
    currentPasswordHint:
      "Necessaria se il tuo account ha una password. Senza, accedi prima di nuovo.",
    scan: "Aggiungi questo account alla tua app di autenticazione, poi inserisci il codice che mostra.",
    openAuthenticator: "Apri nell'app di autenticazione",
    scanQr: "Codice QR per l’app di autenticazione",
    secret: "Oppure inserisci questa chiave nell’app:",
    backupCodes:
      "Conserva questi codici di riserva in un posto sicuro. Ognuno funziona una volta se perdi il telefono.",
    turnOn: "Attiva",
    turnOff: "Disattiva",
    setUp: "Configura",
    leave: "Esci o lascia",
    signOut: "Esci",
    deleteConfirm:
      "Per eliminare il tuo account e tutto il suo contenuto, scrivi {word}",
    deleteWord: "elimina",
    delete: "Elimina il mio account",
  },
};

const rm: AuthLabels = {
  passwordVisibility: {
    show: "Mussar il pled-clav",
    hide: "Zuppentar il pled-clav",
  },
  recovery: {
    forgot: "Emblidà il pled-clav?",
    send: "Trametter in link per redefinir",
    sent: "Sche in conto po vegnir restabilì cun questa adressa, arriva prest in link. Controllai era il dossier da spam.",
    reset: "Redefinir il pled-clav",
    newPassword: "Nov pled-clav",
    invalidToken:
      "Quest link n’è betg valaivel u è scadì. Dumandai in nov link.",
    success: "Voss pled-clav è vegnì midà. S’annunziai cun il nov pled-clav.",
  },
  signIn: "S'annunziar",
  createAccount: "Crear in conto",
  withSignin: "Cuntinuar cun Google, GitHub u Facebook",
  withSigninProviders: "Cuntinuar cun {providers}",
  listOr: "u",
  withOrangecat: "Cuntinuar cun OrangeCat",
  withGithub: "Cuntinuar cun GitHub",
  withPasskey: "S'annunziar cun ina passkey",
  withLink: "Ma tramettai empè ina colliaziun d'annunzia per e-mail",
  sendLink: "Ma tramettai ina colliaziun d'annunzia per e-mail",
  signUpWithLink: "S'registrar empè cun ina colliaziun per e-mail",
  orEmail: "u cun e-mail",
  email: "E-mail",
  password: "Pled-clav",
  displayName: "Num mussà",
  displayNameHint:
    "Facultativ. Tge che vus vulais — i na sto betg esser voss num vair.",
  checkInbox:
    "Nus avain tramess ina colliaziun a {email}. L'avri sin quest apparat per cuntinuar. Ella vala 10 minutas.",
  codePrompt:
    "Sin in auter apparat? Endatai qua il code da 6 cifras da la medema e-mail.",
  signInWithCode: "S'annunziar cun il code",
  lightning: {
    withLightning: "S'annunziar cun in portafegl Lightning",
    name: "Portafegl Lightning",
    prompt:
      "Scannai quai cun Voss portafegl Lightning, u l’avri en in portafegl sin quest apparat. I na vegn pajà nagut.",
    qr: "Code QR per Voss portafegl Lightning",
    open: "Avrir en mes portafegl",
    expired: "Quest code è scadì.",
    retry: "Mussar in nov code",
    taken: "Cun quest portafegl s’annunzia gia in auter conto.",
  },
  code: {
    invalid:
      "Quest code n’è betg valid. Controllai el u s’annunziai cun Voss e-mail.",
    needsAnotherMethod:
      "Quest conto ha in’annunzia en dus pass. S’annunziai cun e-mail e pled-clav u cun ina passkey.",
    useEmail: "Plitost s’annunziar cun l’e-mail",
  },
  claim: {
    submit: "Endrizzar mes conto",
    verifyEmail:
      "Nus avain tramess ina colliaziun a {email}. L’avri per confermar Vossa adressa e s’annunziai lura.",
    signIn:
      "Voss conto è collià. S’annunziai per terminar cun Voss segund pass.",
    invalid: "Quest code u questa colliaziun n’è betg valid(a) u è scadì(da).",
    alreadyClaimed:
      "Per quest code datti gia in conto. S’annunziai u reinizialisai ses pled-clav.",
    emailTaken:
      "Questa adressa appartegna ad in auter conto. Utilisai in’autra adressa u s’annunziai l’emprim là.",
    emailNeedsRecovery:
      "Per questa adressa datti gia in conto senza pled-clav. Fixai ses pled-clav cun «Emblidà il pled-clav?» e turnai lura.",
    linkPasswordMismatch:
      "Per questa adressa datti gia in conto. Endatai ses pled-clav per colliar ils dus.",
    verifiedEmailMismatch:
      "Quest access è collià cun in’autra adressa confermada. Utilisai quella adressa.",
    emailInvalid: "Indicai in’adressa dad e-mail che po retschaiver posta.",
  },
  ways: {
    more: "Autras modas da s’annunziar",
    notYet: "Anc betg collià",
  },
  confirm: {
    title: "Confermai l’emprim che Vus essas quai",
    why: "Vossa annunzia è gia in pau veglia. Per midar co che Vus As annunziais dumandain nus anc ina giada, uschia che nagin auter na po far quai vid in computer avert.",
    withPasskey: "Confermar cun ina passkey",
    byEmail: "Trametter in code a {email}",
    code: "Il code da 6 cifras che nus avain tramess a {email}",
    cancel: "Betg ussa",
  },
  passkey: {
    elsewhere:
      "Quest computer na po betg tegnair sez ina passkey. Avri questa pagina sin il telefonin ed agiuntai là ina, u duvrai ina clav da segirezza.",
    other: "Duvrar in telefonin u ina clav da segirezza",
    name: "{browser} sin {system}",
    added: "Passkey agiuntada.",
    cancelled:
      "Nagina passkey è vegnida agiuntada: la fanestra è vegnida serrada u il temp è scadì. Sche quest computer n’ha nagin lectur da l’impronta dal det, tschernì Voss telefonin en quella fanestra e scannai il code.",
    exists: "Quest apparat ha gia ina passkey per quest conto.",
    unsupported: "Quest navigatur na po betg crear passkeys. In auter po.",
  },
  picture: {
    choose: "Tscherner in maletg",
    change: "Midar il maletg",
    remove: "Allontanar",
    unreadable:
      "Questa datoteca n’è betg in maletg che quest navigatur po leger.",
  },
  confirmInbox:
    "Nus avain tramess ina colliaziun a {email}. L'avri per confermar l'adressa e terminar il conto.",
  back: "Enavos",
  totpPrompt: "Endatai il code da 6 cifras da voss app d'autentificaziun.",
  backupPrompt: "Endatai in dals codes da reserva che vus avais memorisà.",
  totpCode: "Code",
  backupCode: "Code da reserva",
  trustDevice: "Fidar da quest apparat durant 30 dis",
  verify: "Confermar",
  useTotp: "Utilisar empè l'app d'autentificaziun",
  useBackup: "Utilisar empè in code da reserva",
  resendVerification: "Trametter anc ina giada la colliaziun da conferma",
  noAccount: "Anc nagin conto?",
  haveAccount: "Gia in conto?",
  errors: {
    rateLimited:
      "Memia blers empruvs. Spetgai in pèr minutas e empruvai alura danovamain.",
    unavailable:
      "Ils contos n'èn actualmain betg disponibels. Empruvai pli tard.",
    generic:
      "Quai n'ha betg funcziunà. Empruvai danovamain u tscherni in'autra via.",
    emailFirst: "Endatai l'emprim vossa adressa d'e-mail.",
    INVALID_EMAIL_OR_PASSWORD:
      "L'e-mail ed il pled-clav na correspundan betg. Controllai omadus u s'annunziai cun ina colliaziun.",
    EMAIL_NOT_VERIFIED:
      "Confermai l'emprim vossa adressa d'e-mail — la colliaziun è en voss inbox.",
    USER_ALREADY_EXISTS:
      "I dat gia in conto cun questa adressa. S'annunziai empè.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "I dat gia in conto cun questa adressa. S'annunziai empè.",
    PASSWORD_TOO_SHORT: "Endatescha in pled-clav.",
    PASSWORD_TOO_LONG: "Il pled-clav po avair maximalmain 128 caracters.",
    INVALID_EMAIL: "Quai na para betg dad esser ina adressa d'e-mail.",
    INVALID_CODE: "Quest code n'è betg correct u è scadì. Empruvai il pli nov.",
    INVALID_TWO_FACTOR_CODE:
      "Quest code n'è betg correct u è scadì. Empruvai il pli nov.",
    SESSION_EXPIRED:
      "Per segirezza, s'annunziai danovamain avant che midar quai.",
    INVALID_PASSWORD: "Quest pled-clav n'è betg correct.",
    notRegistered:
      "I na dat anc nagin conto cun questa adressa. Creai in u controllai la scrittira.",
    noPasswordSet:
      "Quest conto n'ha nagin pled-clav. S'annunziai cun ina colliaziun, ina passkey u in purschider collià.",
    wrongPassword:
      "Il pled-clav na correspunda betg. Empruvai danovamain u s'annunziai cun ina colliaziun.",
  },
  account: {
    addEmail: "Agiuntar ina adressa dad e-mail",
    addEmailHint:
      "Sche questa adressa po vegnir duvrada, tramettain nus ina colliaziun da conferma. Avra ella e returna qua.",
    sendEmailVerification: "Trametter conferma",
    emailVerificationSent:
      "Sche questa adressa po vegnir duvrada, è ina colliaziun da conferma sin via. Avra ella e returna qua.",
    addPasswordByEmail: "Agiuntar in pled-clav per e-mail",
    passwordEmailSent:
      "Sche questa adressa po retschaiver e-mails, è ina colliaziun per il pled-clav sin via.",
    devices: "Auters apparats",
    devicesLede:
      "Anc annunzià insanua nua che Vus na duvrais betg pli? Quai finescha mintga sesida danor questa.",
    signOutOthers: "Sortir dapertut auter",
    othersSignedOut: "Fatg. Mo quest apparat è annunzià.",
    linkTaken:
      "Betg agiuntà: quai avra gia in auter conto qua. Sortì, s'annunziai cun quel e stizzai l'emprim quel conto, sch'i na dovra betg pli.",
    linkFailed:
      "Betg agiuntà. Nagut è midà; Vus pudais empruvar anc ina giada.",
    profile: "Profil",
    noEmail: "Betg agiuntada",
    unverified: "anc betg confermà",
    role: "Rolla",
    roles: {
      customer: "Cliant",
      helper: "Agid",
      professional: "Persuna spezialisada",
      staff: "Team",
      admin: "Administraziun",
    },
    save: "Memorisar",
    saved: "Memorisà.",
    methods: "Vias d'annunzia",
    methodPassword: "E-mail e pled-clav",
    link: "Agiuntar {method}",
    passkeys: "Passkeys",
    passkeysLede:
      "S'annunziar cun l'impronta, la fatscha u il PIN da l'apparat empè d'in pled-clav.",
    passkeyDefaultName: "Passkey",
    remove: "Allontanar",
    addPasskey: "Agiuntar ina passkey",
    twoFactor: "Annunzia en dus pass",
    twoFactorOn:
      "Activà. L'annunzia dumonda in code da voss app d'autentificaziun.",
    twoFactorOff:
      "Deactivà. L'activai per dumandar in code tar mintga annunzia.",
    currentPassword: "Pled-clav actual",
    currentPasswordHint:
      "Necessari sche voss conto ha in pled-clav. Senza, s'annunziai l'emprim danovamain.",
    scan: "Agiuntai quest conto a voss app d'autentificaziun ed endatai lura il code mussà.",
    openAuthenticator: "Avrir en l'app d'autentificaziun",
    scanQr: "Code QR per l’app d’autentificaziun",
    secret: "U endatai questa clav en l’app:",
    backupCodes:
      "Conservai quests codes da reserva en in lieu segir. Mintgin funcziuna ina giada, sche vus perdais voss telefon.",
    turnOn: "Activar",
    turnOff: "Deactivar",
    setUp: "Installar",
    leave: "Sortir u bandunar",
    signOut: "Sortir",
    deleteConfirm: "Per stizzar voss conto e tut ses cuntegn, scrivai {word}",
    deleteWord: "stizzar",
    delete: "Stizzar mes conto",
  },
};

const ru: AuthLabels = {
  passwordVisibility: { show: "Показать пароль", hide: "Скрыть пароль" },
  recovery: {
    forgot: "Забыли пароль?",
    send: "Отправить ссылку для сброса",
    sent: "Если учётную запись можно восстановить по этому адресу, ссылка скоро придёт. Проверьте также папку «Спам».",
    reset: "Сбросить пароль",
    newPassword: "Новый пароль",
    invalidToken:
      "Эта ссылка недействительна или срок её действия истёк. Запросите новую.",
    success: "Пароль изменён. Войдите с новым паролем.",
  },
  signIn: "Войти",
  createAccount: "Создать аккаунт",
  withSignin: "Продолжить с Google, GitHub или Facebook",
  withSigninProviders: "Продолжить с {providers}",
  listOr: "или",
  withOrangecat: "Продолжить с OrangeCat",
  withGithub: "Продолжить с GitHub",
  withPasskey: "Войти с ключом доступа",
  withLink: "Прислать ссылку для входа на e-mail",
  sendLink: "Прислать ссылку для входа на e-mail",
  signUpWithLink: "Прислать ссылку на e-mail",
  orEmail: "или по e-mail",
  email: "E-mail",
  password: "Пароль",
  displayName: "Отображаемое имя",
  displayNameHint:
    "Необязательно. Что угодно — не обязательно ваше настоящее имя.",
  checkInbox:
    "Мы отправили ссылку на {email}. Откройте её на этом устройстве. Она действует 10 минут.",
  codePrompt:
    "На другом устройстве? Введите здесь 6-значный код из того же письма.",
  signInWithCode: "Войти по коду",
  lightning: {
    withLightning: "Войти через Lightning-кошелёк",
    name: "Lightning-кошелёк",
    prompt:
      "Отсканируйте это Lightning-кошельком или откройте в кошельке на этом устройстве. Платить ничего не нужно.",
    qr: "QR-код для вашего Lightning-кошелька",
    open: "Открыть в моём кошельке",
    expired: "Срок действия кода истёк.",
    retry: "Показать новый код",
    taken: "Этот кошелёк уже используется для входа в другой аккаунт.",
  },
  code: {
    invalid:
      "Этот код недействителен. Проверьте его или войдите по электронной почте.",
    needsAnotherMethod:
      "У этого аккаунта двухэтапный вход. Войдите с почтой и паролем или с ключом доступа.",
    useEmail: "Войти по электронной почте",
  },
  claim: {
    submit: "Создать аккаунт",
    verifyEmail:
      "Мы отправили ссылку на {email}. Откройте её, чтобы подтвердить адрес, затем войдите.",
    signIn: "Ваш аккаунт связан. Войдите, чтобы завершить вторым шагом.",
    invalid: "Этот код или ссылка недействительны или устарели.",
    alreadyClaimed:
      "Для этого кода уже есть аккаунт. Войдите или сбросьте пароль.",
    emailTaken:
      "Этот адрес принадлежит другому аккаунту. Укажите другой адрес или сначала войдите в тот аккаунт.",
    emailNeedsRecovery:
      "Для этого адреса уже есть аккаунт без пароля. Задайте пароль через «Забыли пароль?», затем вернитесь.",
    linkPasswordMismatch:
      "Для этого адреса уже есть аккаунт. Введите его пароль, чтобы связать их.",
    verifiedEmailMismatch:
      "Этот доступ связан с другим подтверждённым адресом. Используйте его.",
    emailInvalid:
      "Укажите адрес электронной почты, на который приходят письма.",
  },
  ways: {
    more: "Другие способы входа",
    notYet: "Пока не подключено",
  },
  confirm: {
    title: "Сначала подтвердите, что это вы",
    why: "Вы вошли уже давно. Чтобы изменить способ входа, мы спрашиваем ещё раз: так никто другой не сделает этого на открытом компьютере.",
    withPasskey: "Подтвердить ключом доступа",
    byEmail: "Отправить код на {email}",
    code: "Код из 6 цифр, отправленный на {email}",
    cancel: "Не сейчас",
  },
  passkey: {
    elsewhere:
      "Этот компьютер сам не может хранить ключ доступа. Откройте эту страницу на телефоне и добавьте ключ там или используйте аппаратный ключ безопасности.",
    other: "Телефон или ключ безопасности",
    name: "{browser} на {system}",
    added: "Ключ доступа добавлен.",
    cancelled:
      "Ключ доступа не добавлен: окно закрыли или время вышло. Если у этого компьютера нет сканера отпечатков, выберите в том окне телефон и отсканируйте им код.",
    exists: "На этом устройстве уже есть ключ доступа для этого аккаунта.",
    unsupported:
      "Этот браузер не умеет создавать ключи доступа. Другой сможет.",
  },
  picture: {
    choose: "Выбрать картинку",
    change: "Сменить картинку",
    remove: "Убрать",
    unreadable: "Этот браузер не может прочитать такой файл как картинку.",
  },
  confirmInbox:
    "Мы отправили ссылку на {email}. Откройте её, чтобы подтвердить адрес и завершить создание аккаунта.",
  back: "Назад",
  totpPrompt: "Введите 6-значный код из приложения-аутентификатора.",
  backupPrompt: "Введите один из резервных кодов, сохранённых при настройке.",
  totpCode: "Код",
  backupCode: "Резервный код",
  trustDevice: "Доверять этому устройству 30 дней",
  verify: "Подтвердить",
  useTotp: "Использовать приложение-аутентификатор",
  useBackup: "Использовать резервный код",
  resendVerification: "Отправить ссылку для подтверждения ещё раз",
  noAccount: "Ещё нет аккаунта?",
  haveAccount: "Уже есть аккаунт?",
  errors: {
    rateLimited:
      "Слишком много попыток. Подождите несколько минут и попробуйте снова.",
    unavailable: "Аккаунты сейчас недоступны. Попробуйте чуть позже.",
    generic:
      "Не получилось. Попробуйте ещё раз или выберите другой способ входа.",
    emailFirst: "Сначала введите адрес e-mail.",
    INVALID_EMAIL_OR_PASSWORD:
      "E-mail и пароль не совпадают. Проверьте оба или войдите по ссылке.",
    EMAIL_NOT_VERIFIED:
      "Сначала подтвердите адрес e-mail — ссылка в вашем почтовом ящике.",
    USER_ALREADY_EXISTS:
      "Аккаунт с этим адресом уже существует. Войдите вместо этого.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Аккаунт с этим адресом уже существует. Войдите вместо этого.",
    PASSWORD_TOO_SHORT: "Введите пароль.",
    PASSWORD_TOO_LONG: "Пароль может содержать не больше 128 символов.",
    INVALID_EMAIL: "Это не похоже на адрес e-mail.",
    INVALID_CODE: "Код неверный или устарел. Попробуйте самый новый.",
    INVALID_TWO_FACTOR_CODE:
      "Код неверный или устарел. Попробуйте самый новый.",
    SESSION_EXPIRED: "Для безопасности войдите снова, прежде чем это менять.",
    INVALID_PASSWORD: "Пароль неверный.",
    notRegistered:
      "Аккаунта с таким адресом пока нет. Создайте новый или проверьте адрес.",
    noPasswordSet:
      "Для этого аккаунта пароль не задан. Войдите по ссылке, с помощью ключа доступа или связанного сервиса.",
    wrongPassword:
      "Пароль не подошёл. Попробуйте ещё раз или войдите по ссылке.",
  },
  account: {
    addEmail: "Добавить адрес электронной почты",
    addEmailHint:
      "Если этот адрес можно использовать, мы отправим ссылку для подтверждения. Откройте её и вернитесь сюда.",
    sendEmailVerification: "Отправить подтверждение",
    emailVerificationSent:
      "Если этот адрес можно использовать, ссылка для подтверждения уже в пути. Откройте её и вернитесь сюда.",
    addPasswordByEmail: "Добавить пароль по электронной почте",
    passwordEmailSent:
      "Если этот адрес может получать письма, ссылка для создания пароля уже в пути.",
    devices: "Другие устройства",
    devicesLede:
      "Вход остался там, где он больше не нужен? Здесь можно завершить все сеансы, кроме этого.",
    signOutOthers: "Выйти на всех остальных",
    othersSignedOut: "Готово. Вход выполнен только на этом устройстве.",
    linkTaken:
      "Не добавлено: этим способом здесь уже входят в другой аккаунт. Выйдите, войдите с ним и сначала удалите тот аккаунт, если он больше не нужен.",
    linkFailed:
      "Не добавлено. Ничего не изменилось; можно попробовать ещё раз.",
    profile: "Профиль",
    noEmail: "Не добавлен",
    unverified: "ещё не подтверждён",
    role: "Роль",
    roles: {
      customer: "Клиент",
      helper: "Помощник",
      professional: "Специалист",
      staff: "Команда",
      admin: "Администратор",
    },
    save: "Сохранить",
    saved: "Сохранено.",
    methods: "Способы входа",
    methodPassword: "E-mail и пароль",
    link: "Добавить: {method}",
    passkeys: "Ключи доступа",
    passkeysLede:
      "Входите по отпечатку, лицу или PIN-коду устройства вместо пароля.",
    passkeyDefaultName: "Ключ доступа",
    remove: "Удалить",
    addPasskey: "Добавить ключ доступа",
    twoFactor: "Вход в два шага",
    twoFactorOn: "Включён. При входе нужен код из приложения-аутентификатора.",
    twoFactorOff:
      "Выключен. Включите, чтобы при каждом входе запрашивался код.",
    currentPassword: "Текущий пароль",
    currentPasswordHint:
      "Нужен, если у аккаунта есть пароль. Без пароля сначала войдите заново.",
    scan: "Добавьте этот аккаунт в приложение-аутентификатор и введите показанный код.",
    openAuthenticator: "Открыть в приложении-аутентификаторе",
    scanQr: "QR-код для приложения-аутентификатора",
    secret: "Или введите этот ключ в приложении:",
    backupCodes:
      "Храните эти резервные коды в надёжном месте. Каждый сработает один раз, если вы потеряете телефон.",
    turnOn: "Включить",
    turnOff: "Выключить",
    setUp: "Настроить",
    leave: "Выйти или уйти",
    signOut: "Выйти",
    deleteConfirm: "Чтобы удалить аккаунт и всё в нём, введите {word}",
    deleteWord: "удалить",
    delete: "Удалить мой аккаунт",
  },
};

// Spanish account vocabulary previously maintained by Diplodoctor.
const es: AuthLabels = {
  passwordVisibility: {
    show: "Mostrar contraseña",
    hide: "Ocultar contraseña",
  },
  signIn: "Iniciar sesión",
  createAccount: "Crear una cuenta",
  withSignin: "Continuar con Google, GitHub o Facebook",
  withSigninProviders: "Continuar con {providers}",
  listOr: "o",
  withOrangecat: "Continuar con OrangeCat",
  withGithub: "Continuar con GitHub",
  withPasskey: "Iniciar sesión con una passkey",
  withLink: "Enviarme mejor un enlace de acceso por correo",
  sendLink: "Enviarme un enlace de acceso por correo",
  signUpWithLink: "Registrarme mejor con un enlace por correo",
  orEmail: "o con correo electrónico",
  email: "Correo electrónico",
  password: "Contraseña",
  displayName: "Nombre visible",
  displayNameHint: "Opcional. Lo que quiera: no tiene que ser su nombre real.",
  checkInbox:
    "Hemos enviado un enlace a {email}. Ábralo en este dispositivo para continuar. Vale 10 minutos.",
  codePrompt:
    "¿En otro dispositivo? Escriba aquí el código de 6 dígitos del mismo correo.",
  signInWithCode: "Iniciar sesión con el código",
  lightning: {
    withLightning: "Iniciar sesión con una billetera Lightning",
    name: "Billetera Lightning",
    prompt:
      "Escanee esto con su billetera Lightning, o ábralo en una billetera de este dispositivo. No se paga nada.",
    qr: "Código QR para su billetera Lightning",
    open: "Abrir en mi billetera",
    expired: "Este código ha caducado.",
    retry: "Mostrar un código nuevo",
    taken: "Esta billetera ya inicia sesión en otra cuenta.",
  },
  code: {
    invalid:
      "Este código no es válido. Compruébalo o inicia sesión con tu correo.",
    needsAnotherMethod:
      "Esta cuenta tiene inicio de sesión en dos pasos. Inicia sesión con correo y contraseña o con una llave de acceso.",
    useEmail: "Iniciar sesión con correo",
  },
  claim: {
    submit: "Crear mi cuenta",
    verifyEmail:
      "Enviamos un enlace a {email}. Ábrelo para confirmar tu dirección y luego inicia sesión.",
    signIn:
      "Tu cuenta está vinculada. Inicia sesión para terminar con tu segundo paso.",
    invalid: "Este código o enlace no es válido o ha caducado.",
    alreadyClaimed:
      "Este código ya tiene una cuenta. Inicia sesión o restablece su contraseña.",
    emailTaken:
      "Esta dirección pertenece a otra cuenta. Usa otra dirección o inicia sesión primero en esa cuenta.",
    emailNeedsRecovery:
      "Esta dirección ya tiene una cuenta sin contraseña. Define su contraseña con «¿Olvidaste tu contraseña?» y vuelve.",
    linkPasswordMismatch:
      "Esta dirección ya tiene una cuenta. Escribe la contraseña de esa cuenta para vincular ambas.",
    verifiedEmailMismatch:
      "Este acceso está vinculado a otra dirección confirmada. Usa esa dirección.",
    emailInvalid: "Indica una dirección de correo que pueda recibir mensajes.",
  },
  ways: {
    more: "Más formas de iniciar sesión",
    notYet: "Aún sin conectar",
  },
  confirm: {
    title: "Primero, confirma que eres tú",
    why: "Iniciaste sesión hace un rato. Para cambiar cómo entras volvemos a preguntar, así nadie más puede hacerlo en un ordenador abierto.",
    withPasskey: "Confirmar con una passkey",
    byEmail: "Enviar un código a {email}",
    code: "El código de 6 cifras que enviamos a {email}",
    cancel: "Ahora no",
  },
  passkey: {
    elsewhere:
      "Este ordenador no puede guardar una passkey. Abra esta página en su teléfono y añádala allí, o use una llave de seguridad.",
    other: "Usar un teléfono o una llave de seguridad",
    name: "{browser} en {system}",
    added: "Passkey añadida.",
    cancelled:
      "No se añadió ninguna passkey: la ventana se cerró o se acabó el tiempo. Si este ordenador no tiene lector de huellas, elige tu teléfono en esa ventana y escanea el código con él.",
    exists: "Este dispositivo ya tiene una passkey para esta cuenta.",
    unsupported: "Este navegador no puede crear passkeys. Otro sí.",
  },
  picture: {
    choose: "Elegir una imagen",
    change: "Cambiar la imagen",
    remove: "Quitar",
    unreadable: "Ese archivo no es una imagen que este navegador pueda leer.",
  },
  confirmInbox:
    "Hemos enviado un enlace a {email}. Ábralo para confirmar su dirección y terminar de crear la cuenta.",
  back: "Atrás",
  totpPrompt:
    "Introduzca el código de 6 dígitos de su aplicación de autenticación.",
  backupPrompt:
    "Introduzca uno de los códigos de respaldo que guardó al activar el acceso en dos pasos.",
  totpCode: "Código",
  backupCode: "Código de respaldo",
  trustDevice: "Confiar en este dispositivo durante 30 días",
  verify: "Verificar",
  useTotp: "Usar mejor la aplicación de autenticación",
  useBackup: "Usar mejor un código de respaldo",
  resendVerification: "Enviar de nuevo el enlace de confirmación",
  noAccount: "¿Aún no tiene cuenta?",
  haveAccount: "¿Ya tiene una cuenta?",
  errors: {
    rateLimited:
      "Demasiados intentos. Espere unos minutos e inténtelo de nuevo.",
    unavailable:
      "Las cuentas no están disponibles ahora. Inténtelo de nuevo en un rato.",
    generic:
      "No ha funcionado. Inténtelo de nuevo o elija otra forma de iniciar sesión.",
    emailFirst: "Introduzca primero su correo electrónico.",
    INVALID_EMAIL_OR_PASSWORD:
      "El correo y la contraseña no coinciden. Revise ambos o inicie sesión con un enlace.",
    EMAIL_NOT_VERIFIED:
      "Confirme primero su correo: el enlace está en su bandeja de entrada.",
    USER_ALREADY_EXISTS:
      "Ya existe una cuenta con esta dirección. Inicie sesión.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Ya existe una cuenta con esta dirección. Inicie sesión.",
    PASSWORD_TOO_SHORT: "Introduce una contraseña.",
    PASSWORD_TOO_LONG: "La contraseña puede tener como máximo 128 caracteres.",
    INVALID_EMAIL: "Eso no parece una dirección de correo.",
    INVALID_CODE:
      "Ese código no es correcto o ha caducado. Pruebe con el más reciente.",
    INVALID_TWO_FACTOR_CODE:
      "Ese código no es correcto o ha caducado. Pruebe con el más reciente.",
    SESSION_EXPIRED:
      "Por su seguridad, inicie sesión de nuevo antes de cambiar esto.",
    INVALID_PASSWORD: "Esa contraseña no es correcta.",
    notRegistered:
      "Todavía no hay ninguna cuenta con esa dirección. Cree una o revise cómo está escrita.",
    noPasswordSet:
      "Esta cuenta no tiene contraseña. Inicie sesión con un enlace, una llave de acceso o un servicio vinculado.",
    wrongPassword:
      "Esa contraseña no coincide. Inténtelo de nuevo o inicie sesión con un enlace.",
  },
  recovery: {
    forgot: "¿Ha olvidado su contraseña?",
    send: "Enviarme un enlace para restablecerla",
    sent: "Si esta dirección permite recuperar una cuenta, recibirá un enlace en breve. Revise su bandeja de entrada y la carpeta de correo no deseado.",
    reset: "Restablecer contraseña",
    newPassword: "Nueva contraseña",
    invalidToken: "Este enlace no es válido o ha caducado. Solicite uno nuevo.",
    success:
      "Su contraseña se ha cambiado. Inicie sesión con la nueva contraseña.",
  },
  account: {
    addEmail: "Añadir una dirección de correo",
    addEmailHint:
      "Si se puede usar esta dirección, enviaremos un enlace de confirmación. Ábralo y vuelva aquí.",
    sendEmailVerification: "Enviar confirmación",
    emailVerificationSent:
      "Si se puede usar esta dirección, el enlace de confirmación está en camino. Ábralo y vuelva aquí.",
    addPasswordByEmail: "Añadir una contraseña por correo",
    passwordEmailSent:
      "Si esta dirección puede recibir correo, el enlace para la contraseña está en camino.",
    devices: "Otros dispositivos",
    devicesLede:
      "¿Sigue con la sesión abierta donde ya no la necesita? Esto cierra todas las sesiones menos esta.",
    signOutOthers: "Cerrar sesión en los demás",
    othersSignedOut: "Hecho. Solo este dispositivo tiene la sesión abierta.",
    linkTaken:
      "No se ha añadido: ya abre otra cuenta aquí. Cierre la sesión, entre con ese acceso y elimine antes esa cuenta si ya no la necesita.",
    linkFailed:
      "No se ha añadido. No ha cambiado nada; puede intentarlo de nuevo.",
    profile: "Perfil",
    noEmail: "No añadido",
    unverified: "aún sin confirmar",
    role: "Función",
    roles: {
      customer: "Cliente",
      helper: "Asistente",
      professional: "Profesional",
      staff: "Equipo",
      admin: "Administrador",
    },
    save: "Guardar",
    saved: "Guardado.",
    methods: "Formas de iniciar sesión",
    methodPassword: "Correo y contraseña",
    link: "Añadir {method}",
    passkeys: "Passkeys",
    passkeysLede:
      "Inicie sesión con su huella, su rostro o el PIN del dispositivo en lugar de una contraseña.",
    passkeyDefaultName: "Passkey",
    remove: "Quitar",
    addPasskey: "Añadir una passkey",
    twoFactor: "Acceso en dos pasos",
    twoFactorOn:
      "Activado. Al iniciar sesión se pide un código de su aplicación de autenticación.",
    twoFactorOff:
      "Desactivado. Actívelo para pedir un código de una aplicación de autenticación en cada inicio de sesión.",
    currentPassword: "Contraseña actual",
    currentPasswordHint:
      "Hace falta si su cuenta tiene contraseña. Si no, inicie sesión de nuevo antes.",
    scan: "Añada esta cuenta a su aplicación de autenticación y luego introduzca el código que muestra.",
    openAuthenticator: "Abrir en su aplicación de autenticación",
    scanQr: "Código QR para tu aplicación de autenticación",
    secret: "O escribe esta clave en la aplicación:",
    backupCodes:
      "Guarde estos códigos de respaldo en un lugar seguro. Cada uno sirve una vez si pierde el teléfono.",
    turnOn: "Activar",
    turnOff: "Desactivar",
    setUp: "Configurar",
    leave: "Cerrar sesión o salir",
    signOut: "Cerrar sesión",
    deleteConfirm:
      "Para eliminar su cuenta y todo lo que contiene, escriba {word}",
    deleteWord: "eliminar",
    delete: "Eliminar mi cuenta",
  },
};

const pt: AuthLabels = {
  passwordVisibility: { show: "Mostrar senha", hide: "Ocultar senha" },
  recovery: {
    forgot: "Esqueceu a senha?",
    send: "Enviar um link para redefinir a senha",
    sent: "Se houver uma conta que possa ser recuperada neste endereço, um link chegará em breve. Verifique também a caixa de spam.",
    reset: "Redefinir a senha",
    newPassword: "Nova senha",
    invalidToken: "Este link não é válido ou expirou. Peça um novo.",
    success: "Sua senha foi alterada. Entre com a nova senha.",
  },
  signIn: "Entrar",
  createAccount: "Criar uma conta",
  withSignin: "Continuar com Google, GitHub ou Facebook",
  withSigninProviders: "Continuar com {providers}",
  listOr: "ou",
  withOrangecat: "Continuar com OrangeCat",
  withGithub: "Continuar com GitHub",
  withPasskey: "Entrar com uma chave de acesso",
  withLink: "Prefiro receber um link por e-mail",
  sendLink: "Enviar um link de acesso por e-mail",
  signUpWithLink: "Prefiro receber um link por e-mail",
  orEmail: "ou com e-mail",
  email: "E-mail",
  password: "Senha",
  displayName: "Nome de exibição",
  displayNameHint:
    "Opcional. O que você quiser: não precisa ser seu nome real.",
  checkInbox:
    "Enviamos um link para {email}. Abra-o neste dispositivo para continuar. Ele vale por 10 minutos.",
  codePrompt:
    "Em outro dispositivo? Digite aqui o código de 6 dígitos do mesmo e-mail.",
  signInWithCode: "Entrar com o código",
  lightning: {
    withLightning: "Entrar com uma carteira Lightning",
    name: "Carteira Lightning",
    prompt:
      "Escaneie isto com sua carteira Lightning ou abra em uma carteira neste dispositivo. Nada é pago.",
    qr: "Código QR para sua carteira Lightning",
    open: "Abrir na minha carteira",
    expired: "Este código expirou.",
    retry: "Mostrar um novo código",
    taken: "Esta carteira já entra em outra conta.",
  },
  code: {
    invalid: "Este código não é válido. Confira-o ou entre com seu e-mail.",
    needsAnotherMethod:
      "Esta conta tem acesso em duas etapas. Entre com e-mail e senha ou com uma chave de acesso.",
    useEmail: "Entrar com meu e-mail",
  },
  claim: {
    submit: "Criar minha conta",
    verifyEmail:
      "Enviamos um link para {email}. Abra-o para confirmar seu endereço e depois entre.",
    signIn:
      "Sua conta está vinculada. Entre para concluir com a segunda etapa.",
    invalid: "Este código ou link não é válido ou expirou.",
    alreadyClaimed:
      "Este código já tem uma conta. Entre ou redefina a senha dela.",
    emailTaken:
      "Este endereço pertence a outra conta. Use outro endereço ou entre primeiro nessa conta.",
    emailNeedsRecovery:
      "Este endereço já tem uma conta sem senha. Defina a senha em “Esqueceu a senha?” e volte aqui.",
    linkPasswordMismatch:
      "Este endereço já tem uma conta. Digite a senha dessa conta para vincular as duas.",
    verifiedEmailMismatch:
      "Este acesso está ligado a outro endereço confirmado. Use esse endereço.",
    emailInvalid: "Informe um endereço de e-mail que possa receber mensagens.",
  },
  ways: {
    more: "Mais formas de entrar",
    notYet: "Ainda não conectado",
  },
  confirm: {
    title: "Primeiro, confirme que é você",
    why: "Você entrou há algum tempo. Para mudar a forma de entrar, perguntamos de novo, para que ninguém mais faça isso em um computador aberto.",
    withPasskey: "Confirmar com uma chave de acesso",
    byEmail: "Enviar um código para {email}",
    code: "O código de 6 dígitos que enviamos para {email}",
    cancel: "Agora não",
  },
  passkey: {
    elsewhere:
      "Este computador não consegue guardar uma chave de acesso. Abra esta página no celular e adicione uma lá, ou use uma chave de segurança.",
    other: "Usar um celular ou uma chave de segurança",
    name: "{browser} no {system}",
    added: "Chave de acesso adicionada.",
    cancelled:
      "Nenhuma chave de acesso foi adicionada: a janela foi fechada ou o tempo acabou. Se este computador não tem leitor de digitais, escolha seu celular nessa janela e escaneie o código com ele.",
    exists: "Este aparelho já tem uma chave de acesso para esta conta.",
    unsupported: "Este navegador não cria chaves de acesso. Outro cria.",
  },
  picture: {
    choose: "Escolher uma imagem",
    change: "Trocar a imagem",
    remove: "Remover",
    unreadable: "Este arquivo não é uma imagem que este navegador consiga ler.",
  },
  confirmInbox:
    "Enviamos um link para {email}. Abra-o para confirmar seu endereço e terminar de criar a conta.",
  back: "Voltar",
  totpPrompt: "Digite o código de 6 dígitos do seu aplicativo autenticador.",
  backupPrompt:
    "Digite um dos códigos de reserva que você guardou ao ativar o acesso em duas etapas.",
  totpCode: "Código",
  backupCode: "Código de reserva",
  trustDevice: "Confiar neste dispositivo por 30 dias",
  verify: "Verificar",
  useTotp: "Usar o aplicativo autenticador",
  useBackup: "Usar um código de reserva",
  resendVerification: "Enviar de novo o link de confirmação",
  noAccount: "Ainda não tem conta?",
  haveAccount: "Já tem uma conta?",
  errors: {
    rateLimited: "Tentativas demais. Espere alguns minutos e tente de novo.",
    unavailable:
      "As contas não estão disponíveis agora. Tente de novo daqui a pouco.",
    generic: "Não funcionou. Tente de novo ou escolha outra forma de entrar.",
    emailFirst: "Digite primeiro seu e-mail.",
    INVALID_EMAIL_OR_PASSWORD:
      "O e-mail e a senha não combinam. Confira os dois ou entre com um link.",
    EMAIL_NOT_VERIFIED:
      "Confirme primeiro seu e-mail: o link está na sua caixa de entrada.",
    USER_ALREADY_EXISTS: "Já existe uma conta com este endereço. Entre nela.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
      "Já existe uma conta com este endereço. Entre nela.",
    PASSWORD_TOO_SHORT: "Digite uma senha.",
    PASSWORD_TOO_LONG: "A senha pode ter no máximo 128 caracteres.",
    INVALID_EMAIL: "Isso não parece um endereço de e-mail.",
    INVALID_CODE:
      "Esse código não está certo ou expirou. Tente o mais recente.",
    INVALID_TWO_FACTOR_CODE:
      "Esse código não está certo ou expirou. Tente o mais recente.",
    SESSION_EXPIRED: "Por segurança, entre de novo antes de mudar isto.",
    INVALID_PASSWORD: "Essa senha não está certa.",
    notRegistered:
      "Ainda não existe uma conta com este endereço. Crie uma ou confira a escrita.",
    noPasswordSet:
      "Esta conta não tem senha definida. Entre com um link, uma chave de acesso ou um serviço conectado.",
    wrongPassword:
      "Essa senha não combinou. Tente de novo ou entre com um link.",
  },
  account: {
    addEmail: "Adicionar um endereço de e-mail",
    addEmailHint:
      "Se este endereço puder ser usado, enviaremos um link de confirmação. Abra-o e volte aqui.",
    sendEmailVerification: "Enviar confirmação",
    emailVerificationSent:
      "Se este endereço puder ser usado, um link de confirmação está a caminho. Abra-o e volte aqui.",
    addPasswordByEmail: "Adicionar uma senha por e-mail",
    passwordEmailSent:
      "Se este endereço puder receber mensagens, um link para a senha está a caminho.",
    devices: "Outros dispositivos",
    devicesLede:
      "Ainda conectado onde não precisa mais? Isto encerra todas as sessões, menos esta.",
    signOutOthers: "Sair em todos os outros",
    othersSignedOut: "Pronto. Só este dispositivo está conectado.",
    linkTaken:
      "Não foi adicionado: já abre outra conta aqui. Saia, entre com ele e exclua antes aquela conta, se não precisar mais dela.",
    linkFailed: "Não foi adicionado. Nada mudou; você pode tentar de novo.",
    profile: "Perfil",
    noEmail: "Não adicionado",
    unverified: "ainda não confirmado",
    role: "Função",
    roles: {
      customer: "Cliente",
      helper: "Ajudante",
      professional: "Profissional",
      staff: "Equipe",
      admin: "Administração",
    },
    save: "Salvar",
    saved: "Salvo.",
    methods: "Formas de entrar",
    methodPassword: "E-mail e senha",
    link: "Adicionar {method}",
    passkeys: "Chaves de acesso",
    passkeysLede:
      "Entre com sua digital, seu rosto ou o PIN do dispositivo em vez de uma senha.",
    passkeyDefaultName: "Chave de acesso",
    remove: "Remover",
    addPasskey: "Adicionar uma chave de acesso",
    twoFactor: "Acesso em duas etapas",
    twoFactorOn:
      "Ativado. Ao entrar, é pedido um código do seu aplicativo autenticador.",
    twoFactorOff:
      "Desativado. Ative para pedir um código a cada vez que você entrar.",
    currentPassword: "Senha atual",
    currentPasswordHint:
      "Necessária se sua conta tem uma senha. Sem senha, entre de novo antes.",
    scan: "Adicione esta conta ao seu aplicativo autenticador e depois digite o código que ele mostra.",
    openAuthenticator: "Abrir no aplicativo autenticador",
    scanQr: "Código QR para o aplicativo autenticador",
    secret: "Ou digite esta chave no aplicativo:",
    backupCodes:
      "Guarde estes códigos de reserva em um lugar seguro. Cada um funciona uma vez se você perder o celular.",
    turnOn: "Ativar",
    turnOff: "Desativar",
    setUp: "Configurar",
    leave: "Sair ou excluir a conta",
    signOut: "Sair",
    deleteConfirm: "Para excluir sua conta e tudo o que há nela, digite {word}",
    deleteWord: "excluir",
    delete: "Excluir minha conta",
  },
};

const BY_LANGUAGE: Record<string, AuthLabels> = {
  en: DEFAULT_AUTH_LABELS,
  es,
  de,
  // Swiss German is spoken, not written: its forms are in Standard German.
  gsw: de,
  fr,
  it,
  rm,
  ru,
  // Written as in Brazil, and read by everybody who asks for Portuguese.
  pt,
};

/** The languages with a full set of labels. */
export const AUTH_LABEL_LOCALES = Object.keys(BY_LANGUAGE);

/** Where a language has two ways to address somebody and the package has both. */
const INFORMAL: Record<string, AuthLabels> = {
  de: deInformal,
  gsw: deInformal,
};

/**
 * The labels for a locale such as `de`, `de-CH` or `fr`. Unknown languages
 * get English, which is the package's own default. With `informal`, German says
 * "du"; a language with one set of labels gives that one.
 */
export function authLabelsFor(
  locale: string | null | undefined,
  options: { informal?: boolean } = {},
): AuthLabels {
  const language = (locale ?? "").toLowerCase().split(/[-_]/)[0] ?? "";
  return (
    (options.informal ? INFORMAL[language] : undefined) ??
    BY_LANGUAGE[language] ??
    DEFAULT_AUTH_LABELS
  );
}
