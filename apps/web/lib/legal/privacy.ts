import type { Locale } from "@immobile/shared";
import type { LegalDocumentContent } from "./types";

/**
 * Politique de confidentialité (section 17.3 du cahier des charges).
 * Le tableau des cookies doit rester aligné sur les cookies réellement posés :
 * apps/api/src/auth/cookies.ts, next-intl (NEXT_LOCALE) et lib/cookie-consent.ts.
 */
export const PRIVACY: Record<Locale, LegalDocumentContent> = {
  fr: {
    title: "Politique de confidentialité",
    intro:
      "Cette politique explique quelles données Immobile collecte, pourquoi, combien de temps elles sont conservées et comment exercer vos droits. Nous ne collectons que ce qui sert une fonction précise du service.",
    sections: [
      {
        id: "responsable",
        title: "1. Responsable du traitement",
        paragraphs: [
          "Le responsable du traitement est [À compléter : raison sociale], [À compléter : adresse], Bénin. Pour toute question sur vos données : [À compléter : adresse e-mail dédiée aux données personnelles].",
        ],
      },
      {
        id: "donnees",
        title: "2. Données collectées",
        parts: [
          {
            title: "Votre compte",
            list: [
              "adresse e-mail, nom d’affichage, langue préférée ;",
              "mot de passe, stocké uniquement sous forme d’empreinte irréversible (Argon2id) : personne, pas même l’équipe, ne peut le lire ;",
              "dates de création, de confirmation de l’adresse et de dernière connexion ;",
              "acceptation des conditions et de la présente politique, avec la date et la version acceptées.",
            ],
          },
          {
            title: "Votre profil et vos échanges",
            list: [
              "numéro de téléphone (s’il est ajouté et vérifié), photo, présentation, quartier ;",
              "favoris, demandes de visite, messages échangés avec d’autres utilisateurs, signalements.",
            ],
          },
          {
            title: "Si vous publiez des annonces",
            list: [
              "annonces, photos et informations sur les biens ;",
              "pièce d’identité, photo de contrôle et justificatifs fonciers : ce sont des données sensibles, conservées dans un espace privé chiffré et consultées uniquement par les vérificateurs habilités.",
            ],
          },
          {
            title: "Données techniques",
            list: [
              "adresse IP et type de navigateur des appareils connectés, pour la liste de vos sessions et la sécurité du compte ;",
              "journaux de sécurité (tentatives de connexion échouées, blocages, actions de modération).",
            ],
          },
        ],
      },
      {
        id: "finalites",
        title: "3. Pourquoi nous utilisons vos données",
        table: {
          head: ["Usage", "Fondement"],
          rows: [
            ["Créer et gérer votre compte, vous connecter", "Exécution des conditions d’utilisation"],
            ["Publier les annonces et organiser les visites", "Exécution des conditions d’utilisation"],
            ["Vérifier l’identité des vendeurs et leurs droits sur les biens", "Lutte contre la fraude (intérêt légitime)"],
            ["Sécuriser les comptes : blocage après échecs, alertes, journaux", "Sécurité du service (intérêt légitime)"],
            ["Modérer les contenus et traiter les signalements et recours", "Exécution des conditions et obligations légales"],
            ["Envoyer les e-mails liés au compte (confirmation, alertes)", "Exécution des conditions d’utilisation"],
            ["Mesurer l’audience du site, si vous l’acceptez", "Votre consentement, retirable à tout moment"],
          ],
        },
        paragraphs: ["Vos données ne sont jamais vendues ni utilisées pour de la publicité ciblée."],
      },
      {
        id: "destinataires",
        title: "4. Qui peut voir vos données",
        list: [
          "Les autres utilisateurs voient votre nom d’affichage et vos annonces. Vos coordonnées ne sont communiquées à un vendeur ou à un visiteur qu’après l’acceptation d’une demande de visite.",
          "L’équipe Immobile n’accède aux données que selon son rôle : seuls les vérificateurs voient les pièces d’identité, et chaque consultation est enregistrée.",
          "Nos prestataires techniques, qui agissent sur nos instructions : hébergement [À compléter : hébergeur et pays], envoi des e-mails Brevo (France), stockage des fichiers [À compléter : prestataire et pays].",
          "Les autorités, uniquement sur demande légale.",
        ],
      },
      {
        id: "transferts",
        title: "5. Transferts hors du Bénin",
        paragraphs: [
          "Certains prestataires sont situés hors du Bénin, notamment dans l’Union européenne. Ces transferts sont encadrés par [À compléter : garanties et formalités accomplies auprès de l’APDP].",
        ],
      },
      {
        id: "conservation",
        title: "6. Durées de conservation",
        table: {
          head: ["Données", "Durée"],
          rows: [
            ["Compte et profil", "Tant que le compte est actif"],
            ["Compte supprimé", "30 jours pour changer d’avis, puis anonymisation"],
            ["Messages", "24 mois après le dernier message, puis anonymisation"],
            ["Pièces d’identité et justificatifs", "12 mois au plus après la décision de vérification"],
            ["Lien de confirmation d’adresse", "24 heures, usage unique"],
            ["Lien de réinitialisation du mot de passe", "1 heure, usage unique"],
            ["Sessions de connexion", "12 heures, ou 30 jours avec « Rester connecté »"],
            ["Journaux de sécurité", "[À compléter : durée]"],
            ["Choix concernant les cookies", "6 mois"],
          ],
        },
        paragraphs: [
          "Les annonces et messages d’un compte supprimé sont anonymisés plutôt qu’effacés, pour préserver l’historique des échanges et permettre les enquêtes en cas de fraude.",
        ],
      },
      {
        id: "securite",
        title: "7. Sécurité",
        list: [
          "Échanges chiffrés (HTTPS) ; mots de passe stockés sous forme d’empreinte Argon2id.",
          "Sessions dans des cookies inaccessibles aux scripts (HttpOnly), jetons de connexion de courte durée et renouvelés à chaque usage.",
          "Pièces d’identité chiffrées au repos, accès limité et journalisé ; sauvegardes chiffrées.",
        ],
      },
      {
        id: "droits",
        title: "8. Vos droits",
        paragraphs: [
          "Vous pouvez accéder à vos données, les rectifier, vous opposer à certains traitements, demander leur effacement et retirer votre consentement à tout moment. Ces droits s’exercent depuis votre profil ou en écrivant à [À compléter : adresse e-mail dédiée]. Nous répondons dans un délai de [À compléter : délai, par exemple un mois].",
          "Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l’Autorité de protection des données à caractère personnel (APDP) du Bénin.",
        ],
      },
      {
        id: "mineurs",
        title: "9. Mineurs",
        paragraphs: ["Immobile est réservé aux personnes majeures. Nous ne collectons pas sciemment de données concernant des mineurs."],
      },
      {
        id: "cookies",
        title: "10. Cookies",
        paragraphs: [
          "Les cookies strictement nécessaires au fonctionnement du site sont toujours actifs : sans eux, la connexion et le choix de la langue ne fonctionnent pas. Les autres, comme la mesure d’audience, ne sont déposés qu’avec votre accord. Refuser n’a aucune conséquence sur l’accès au service.",
          "Vous pouvez changer d’avis à tout moment avec le lien « Gérer les cookies » en bas de chaque page.",
        ],
        table: {
          head: ["Cookie", "Rôle", "Durée", "Catégorie"],
          rows: [
            ["immobile_access", "Prouve que vous êtes connecté", "15 minutes", "Nécessaire"],
            ["immobile_refresh", "Maintient votre session ouverte", "Session du navigateur, ou 30 jours avec « Rester connecté »", "Nécessaire"],
            ["immobile_session", "Indique au site qu’une session existe (sans aucune donnée personnelle)", "Comme immobile_refresh", "Nécessaire"],
            ["NEXT_LOCALE", "Retient la langue choisie", "Session du navigateur", "Nécessaire"],
            ["immobile_consent", "Retient votre choix sur les cookies", "6 mois", "Nécessaire"],
            ["Mesure d’audience", "Statistiques de fréquentation anonymes", "[À compléter selon l’outil retenu]", "Avec votre accord"],
          ],
        },
      },
      {
        id: "modifications",
        title: "11. Évolution de cette politique",
        paragraphs: [
          "Cette politique est datée et versionnée. En cas de changement important, vous en serez informé et votre accord pourra vous être redemandé.",
        ],
      },
    ],
  },
  en: {
    title: "Privacy policy",
    intro:
      "This policy explains what data Immobile collects, why, how long it is kept and how to exercise your rights. We only collect what a specific feature of the service needs.",
    sections: [
      {
        id: "responsable",
        title: "1. Data controller",
        paragraphs: [
          "The data controller is [To be completed: company name], [To be completed: address], Benin. For any question about your data: [To be completed: dedicated personal-data email address].",
        ],
      },
      {
        id: "donnees",
        title: "2. Data we collect",
        parts: [
          {
            title: "Your account",
            list: [
              "email address, display name, preferred language;",
              "password, stored only as an irreversible hash (Argon2id): nobody, not even the team, can read it;",
              "dates of creation, address confirmation and last sign-in;",
              "acceptance of the terms and of this policy, with the date and version accepted.",
            ],
          },
          {
            title: "Your profile and exchanges",
            list: [
              "phone number (if added and verified), photo, bio, neighbourhood;",
              "favourites, visit requests, messages exchanged with other users, reports.",
            ],
          },
          {
            title: "If you publish listings",
            list: [
              "listings, photos and property details;",
              "ID document, verification photo and land documents: this is sensitive data, kept in an encrypted private space and only viewed by authorised verifiers.",
            ],
          },
          {
            title: "Technical data",
            list: [
              "IP address and browser type of signed-in devices, for your session list and account security;",
              "security logs (failed sign-in attempts, blocks, moderation actions).",
            ],
          },
        ],
      },
      {
        id: "finalites",
        title: "3. Why we use your data",
        table: {
          head: ["Purpose", "Legal basis"],
          rows: [
            ["Creating and managing your account, signing you in", "Performance of the terms of use"],
            ["Publishing listings and arranging visits", "Performance of the terms of use"],
            ["Checking sellers’ identity and rights over properties", "Fraud prevention (legitimate interest)"],
            ["Securing accounts: blocking after failures, alerts, logs", "Security of the service (legitimate interest)"],
            ["Moderating content, handling reports and appeals", "Performance of the terms and legal obligations"],
            ["Sending account emails (confirmation, alerts)", "Performance of the terms of use"],
            ["Measuring site traffic, if you agree", "Your consent, which you can withdraw at any time"],
          ],
        },
        paragraphs: ["Your data is never sold or used for targeted advertising."],
      },
      {
        id: "destinataires",
        title: "4. Who can see your data",
        list: [
          "Other users see your display name and your listings. Your contact details are only shared with a seller or a visitor once a visit request has been accepted.",
          "The Immobile team only accesses data according to its role: only verifiers see ID documents, and every access is logged.",
          "Our technical providers, acting on our instructions: hosting [To be completed: host and country], email delivery Brevo (France), file storage [To be completed: provider and country].",
          "Authorities, only upon a legal request.",
        ],
      },
      {
        id: "transferts",
        title: "5. Transfers outside Benin",
        paragraphs: [
          "Some providers are located outside Benin, particularly in the European Union. These transfers are covered by [To be completed: safeguards and formalities completed with the APDP].",
        ],
      },
      {
        id: "conservation",
        title: "6. Retention periods",
        table: {
          head: ["Data", "Period"],
          rows: [
            ["Account and profile", "As long as the account is active"],
            ["Deleted account", "30 days to change your mind, then anonymised"],
            ["Messages", "24 months after the last message, then anonymised"],
            ["ID and land documents", "At most 12 months after the verification decision"],
            ["Address confirmation link", "24 hours, single use"],
            ["Password reset link", "1 hour, single use"],
            ["Sign-in sessions", "12 hours, or 30 days with “Stay signed in”"],
            ["Security logs", "[To be completed: period]"],
            ["Your cookie choice", "6 months"],
          ],
        },
        paragraphs: [
          "Listings and messages from a deleted account are anonymised rather than erased, to preserve the history of exchanges and allow investigations in case of fraud.",
        ],
      },
      {
        id: "securite",
        title: "7. Security",
        list: [
          "Encrypted connections (HTTPS); passwords stored as Argon2id hashes.",
          "Sessions kept in cookies that scripts cannot read (HttpOnly), with short-lived sign-in tokens renewed on every use.",
          "ID documents encrypted at rest, with restricted and logged access; encrypted backups.",
        ],
      },
      {
        id: "droits",
        title: "8. Your rights",
        paragraphs: [
          "You can access your data, correct it, object to some processing, ask for it to be erased and withdraw your consent at any time. You can exercise these rights from your profile or by writing to [To be completed: dedicated email address]. We reply within [To be completed: period, for example one month].",
          "If you believe your rights are not respected, you can contact Benin’s personal data protection authority (APDP).",
        ],
      },
      {
        id: "mineurs",
        title: "9. Minors",
        paragraphs: ["Immobile is for adults only. We do not knowingly collect data about minors."],
      },
      {
        id: "cookies",
        title: "10. Cookies",
        paragraphs: [
          "Cookies that are strictly necessary for the site to work are always on: without them, signing in and choosing a language don’t work. Others, such as traffic measurement, are only set with your consent. Refusing has no effect on your access to the service.",
          "You can change your mind at any time with the “Manage cookies” link at the bottom of every page.",
        ],
        table: {
          head: ["Cookie", "Purpose", "Duration", "Category"],
          rows: [
            ["immobile_access", "Proves that you are signed in", "15 minutes", "Necessary"],
            ["immobile_refresh", "Keeps your session open", "Browser session, or 30 days with “Stay signed in”", "Necessary"],
            ["immobile_session", "Tells the site a session exists (no personal data)", "Same as immobile_refresh", "Necessary"],
            ["NEXT_LOCALE", "Remembers your chosen language", "Browser session", "Necessary"],
            ["immobile_consent", "Remembers your cookie choice", "6 months", "Necessary"],
            ["Traffic measurement", "Anonymous visit statistics", "[To be completed depending on the tool chosen]", "With your consent"],
          ],
        },
      },
      {
        id: "modifications",
        title: "11. Changes to this policy",
        paragraphs: [
          "This policy is dated and versioned. If it changes significantly, you will be informed and may be asked to accept it again.",
        ],
      },
    ],
  },
};
