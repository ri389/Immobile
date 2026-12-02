import type { Locale } from "@immobile/shared";
import type { LegalDocumentContent } from "./types";

/** Conditions générales d'utilisation (version LEGAL_DOCUMENTS_VERSION de @immobile/shared). */
export const TERMS: Record<Locale, LegalDocumentContent> = {
  fr: {
    title: "Conditions générales d’utilisation",
    intro:
      "Ces conditions encadrent l’utilisation d’ImmoBile, plateforme de mise en relation pour louer, acheter ou vendre un bien immobilier au Bénin. En créant un compte, vous les acceptez, ainsi que la politique de confidentialité.",
    sections: [
      {
        id: "editeur",
        title: "1. Qui édite ImmoBile",
        paragraphs: [
          "ImmoBile est édité par [À compléter : raison sociale et forme juridique], immatriculée sous le numéro [À compléter : RCCM et IFU], dont le siège est situé [À compléter : adresse], Bénin.",
          "Contact : [À compléter : adresse e-mail de contact]. Directeur de la publication : [À compléter : nom].",
        ],
      },
      {
        id: "service",
        title: "2. Ce que fait ImmoBile, et ce qu’il ne fait pas",
        paragraphs: [
          "ImmoBile publie des annonces de biens à louer ou à vendre (maisons, appartements, terrains…) et met en relation les personnes qui cherchent un bien avec les vendeurs et bailleurs, dont l’identité et les droits sur le bien sont vérifiés avant publication.",
          "ImmoBile n’est ni agent immobilier, ni notaire, ni partie aux contrats conclus entre utilisateurs. Aucun paiement ne transite par la plateforme : ImmoBile ne perçoit ni loyer, ni caution, ni avance, ni frais de visite.",
        ],
        list: [
          "Ne versez jamais d’argent avant d’avoir visité le bien et vérifié les documents.",
          "Les coordonnées d’un vendeur ne sont communiquées qu’après l’acceptation d’une demande de visite.",
          "ImmoBile ne vous demandera jamais votre mot de passe ni un paiement par téléphone, SMS ou WhatsApp.",
        ],
      },
      {
        id: "compte",
        title: "3. Votre compte",
        list: [
          "Le service est réservé aux personnes majeures.",
          "L’inscription demande une adresse e-mail, un mot de passe d’au moins 10 caractères et un nom d’affichage. Le compte n’est actif qu’après confirmation de l’adresse, par un lien valable 24 heures.",
          "Une adresse e-mail ne peut correspondre qu’à un seul compte. Les informations fournies doivent être exactes.",
          "Vous êtes responsable de la confidentialité de votre mot de passe. Après 5 tentatives de connexion échouées, la connexion est bloquée pendant une durée croissante et le titulaire du compte est prévenu par e-mail.",
          "Vous pouvez demander la suppression de votre compte à tout moment. Vous disposez alors de 30 jours pour changer d’avis ; vos données personnelles sont ensuite anonymisées.",
        ],
      },
      {
        id: "vendeurs",
        title: "4. Publier des annonces",
        paragraphs: [
          "Pour publier, vous activez le mode vendeur depuis votre compte. Avant toute publication, ImmoBile vérifie votre identité et un justificatif de votre droit de proposer le bien (titre de propriété ou autre document accepté).",
        ],
        list: [
          "L’annonce doit décrire un bien réel et disponible, avec des informations, des photos et un prix exacts.",
          "Aucune coordonnée (téléphone, e-mail, adresse exacte) ne doit figurer dans le texte ou les photos : la mise en contact passe par la plateforme.",
          "Un bien ne peut avoir qu’une annonce active par type de transaction. Une annonce expire au bout de 60 jours, sauf renouvellement.",
          "Toute annonce peut être soumise à modération avant ou après publication.",
        ],
      },
      {
        id: "conduite",
        title: "5. Règles de conduite",
        paragraphs: ["Sont notamment interdits :"],
        list: [
          "les annonces fausses, trompeuses ou portant sur un bien dont vous n’avez pas le droit de disposer ;",
          "toute demande de paiement avant une visite, et toute tentative d’escroquerie ;",
          "les propos injurieux, discriminatoires ou menaçants, ainsi que le harcèlement d’autres utilisateurs ;",
          "la collecte des données d’autres utilisateurs ou l’usage automatisé de la plateforme sans autorisation ;",
          "tout contenu contraire aux lois en vigueur au Bénin.",
        ],
      },
      {
        id: "moderation",
        title: "6. Signalements, modération et recours",
        list: [
          "Chacun peut signaler une annonce, un message ou un utilisateur. L’équipe examine les signalements et peut retirer un contenu, masquer une annonce ou suspendre un compte.",
          "Plusieurs signalements distincts peuvent entraîner une suspension temporaire, le temps de l’examen.",
          "Un compte suspendu ne peut plus se connecter. Vous pouvez contester une décision en écrivant à [À compléter : adresse e-mail de contact] ; le recours est examiné, lorsque c’est possible, par une autre personne que celle qui a pris la décision.",
        ],
      },
      {
        id: "contenus",
        title: "7. Vos contenus",
        paragraphs: [
          "Vous restez titulaire des textes et photos que vous publiez. Vous autorisez ImmoBile à les afficher, les adapter (recadrage, compression, floutage de la localisation exacte) et les diffuser sur la plateforme pendant la durée de publication.",
          "Vous garantissez disposer des droits sur ces contenus.",
        ],
      },
      {
        id: "responsabilite",
        title: "8. Responsabilité",
        paragraphs: [
          "ImmoBile met tout en œuvre pour vérifier les vendeurs et les annonces, sans pouvoir garantir l’absence totale d’erreur ou de fraude. Les engagements pris entre utilisateurs (bail, vente, réservation) les concernent seuls.",
          "ImmoBile s’efforce d’assurer la disponibilité du service, qui peut être interrompu pour maintenance ou en cas d’incident.",
        ],
      },
      {
        id: "donnees",
        title: "9. Données personnelles et cookies",
        paragraphs: [
          "Le traitement de vos données et l’usage des cookies sont décrits dans la politique de confidentialité, que vous acceptez séparément lors de l’inscription.",
        ],
      },
      {
        id: "modifications",
        title: "10. Évolution des conditions",
        paragraphs: [
          "Ces conditions sont datées et versionnées. En cas de modification importante, vous en serez informé et votre accord pourra vous être redemandé.",
        ],
      },
      {
        id: "droit",
        title: "11. Droit applicable",
        paragraphs: [
          "Ces conditions sont soumises au droit béninois. En cas de litige, une solution amiable sera recherchée avant toute action ; à défaut, les tribunaux compétents sont [À compléter : juridiction compétente].",
        ],
      },
    ],
  },
  en: {
    title: "Terms of use",
    intro:
      "These terms govern the use of ImmoBile, a platform that connects people looking to rent, buy or sell property in Benin. By creating an account, you accept them, as well as the privacy policy.",
    sections: [
      {
        id: "editeur",
        title: "1. Who publishes ImmoBile",
        paragraphs: [
          "ImmoBile is published by [To be completed: company name and legal form], registered under number [To be completed: RCCM and IFU], with its registered office at [To be completed: address], Benin.",
          "Contact: [To be completed: contact email address]. Publication director: [To be completed: name].",
        ],
      },
      {
        id: "service",
        title: "2. What ImmoBile does, and what it doesn’t",
        paragraphs: [
          "ImmoBile publishes listings of properties for rent or sale (houses, apartments, plots…) and connects people looking for a property with sellers and landlords, whose identity and rights over the property are checked before publication.",
          "ImmoBile is not an estate agent, a notary or a party to the contracts signed between users. No payment goes through the platform: ImmoBile collects no rent, deposit, advance or viewing fee.",
        ],
        list: [
          "Never pay any money before visiting the property and checking the documents.",
          "A seller’s contact details are only shared once a visit request has been accepted.",
          "ImmoBile will never ask for your password or for a payment by phone, SMS or WhatsApp.",
        ],
      },
      {
        id: "compte",
        title: "3. Your account",
        list: [
          "The service is for adults only.",
          "Sign-up requires an email address, a password of at least 10 characters and a display name. The account only becomes active once the address is confirmed, through a link valid for 24 hours.",
          "One email address can only be linked to one account. The information you provide must be accurate.",
          "You are responsible for keeping your password confidential. After 5 failed sign-in attempts, sign-in is blocked for an increasing period and the account holder is notified by email.",
          "You can ask for your account to be deleted at any time. You then have 30 days to change your mind; your personal data is then anonymised.",
        ],
      },
      {
        id: "vendeurs",
        title: "4. Publishing listings",
        paragraphs: [
          "To publish, you switch on seller mode from your account. Before anything is published, ImmoBile checks your identity and a document proving your right to offer the property (title deed or another accepted document).",
        ],
        list: [
          "A listing must describe a real, available property, with accurate information, photos and price.",
          "No contact details (phone, email, exact address) may appear in the text or photos: contact goes through the platform.",
          "A property can only have one active listing per type of transaction. A listing expires after 60 days unless renewed.",
          "Any listing may be moderated before or after publication.",
        ],
      },
      {
        id: "conduite",
        title: "5. Code of conduct",
        paragraphs: ["The following are prohibited in particular:"],
        list: [
          "false or misleading listings, or listings for a property you have no right to offer;",
          "any request for payment before a visit, and any attempted fraud;",
          "insulting, discriminatory or threatening content, and harassment of other users;",
          "collecting other users’ data or using the platform in an automated way without permission;",
          "any content that breaks the laws in force in Benin.",
        ],
      },
      {
        id: "moderation",
        title: "6. Reports, moderation and appeals",
        list: [
          "Anyone can report a listing, a message or a user. The team reviews reports and may remove content, hide a listing or suspend an account.",
          "Several separate reports may lead to a temporary suspension while the case is reviewed.",
          "A suspended account can no longer sign in. You can appeal a decision by writing to [To be completed: contact email address]; whenever possible, the appeal is reviewed by someone other than the person who took the decision.",
        ],
      },
      {
        id: "contenus",
        title: "7. Your content",
        paragraphs: [
          "You keep ownership of the texts and photos you publish. You allow ImmoBile to display, adapt (cropping, compression, blurring of the exact location) and distribute them on the platform for as long as they are published.",
          "You confirm that you hold the rights to this content.",
        ],
      },
      {
        id: "responsabilite",
        title: "8. Liability",
        paragraphs: [
          "ImmoBile does its best to check sellers and listings, but cannot guarantee that there will never be any error or fraud. Commitments made between users (lease, sale, booking) concern them alone.",
          "ImmoBile strives to keep the service available; it may be interrupted for maintenance or in the event of an incident.",
        ],
      },
      {
        id: "donnees",
        title: "9. Personal data and cookies",
        paragraphs: [
          "How your data is processed and how cookies are used is described in the privacy policy, which you accept separately when you sign up.",
        ],
      },
      {
        id: "modifications",
        title: "10. Changes to these terms",
        paragraphs: [
          "These terms are dated and versioned. If they change significantly, you will be informed and may be asked to accept them again.",
        ],
      },
      {
        id: "droit",
        title: "11. Governing law",
        paragraphs: [
          "These terms are governed by Beninese law. In the event of a dispute, an amicable solution will be sought first; failing that, the competent courts are [To be completed: competent jurisdiction].",
        ],
      },
    ],
  },
};
