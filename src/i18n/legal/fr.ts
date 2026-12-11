import type { LegalLocaleBundle, LegalSection } from '../types';

function makeSections(prefix: 'privacy' | 'terms'): LegalSection[] {
  if (prefix === 'privacy') {
    return [
      { id: 'section-1', title: '1. Portée et responsable du traitement', paragraphs: ['BLACK BOX Technology exploite le portail autonome d’identité et de gestion des sessions exclusivement sur accounts.bbtech.cloud.'] },
      { id: 'section-2', title: '2. Statut d’établissement', paragraphs: ['BLACK BOX Technology est en cours d’établissement officiel (ESTABLISHMENT IN PROCESS). L’infrastructure technique et les garanties de confidentialité sont exploitées activement par nos équipes.'] },
      { id: 'section-3', title: '3. Données collectées via OAuth', paragraphs: ['Nous utilisons uniquement Google, Facebook et GitHub sans mot de passe. Seuls l’e-mail vérifié, l’identifiant fournisseur, le nom affiché et l’URL d’avatar publique sont collectés.'], bullets: ['Aucun mot de passe n’est collecté ou stocké.', 'Les connexions sans e-mail vérifié sont refusées.'] },
      { id: 'section-4', title: '4. Unification canonique des e-mails', paragraphs: ['Les adresses e-mail vérifiées identiques (y compris googlemail.com -> gmail.com) lient automatiquement vos connexions Google, Facebook et GitHub vers un compte unifié.'] },
      { id: 'section-5', title: '5. Télémétrie de session et d’appareil', paragraphs: ['Chaque session enregistre l’adresse IP, le système d’exploitation, le navigateur, le type d’appareil, les dates d’expiration et les signatures client nécessaires au contrôle de sécurité.'] },
      { id: 'section-6', title: '6. Profil public sans données personnelles', paragraphs: ['Votre page /{username} expose uniquement le nom affiché, le @username actif et la date de mise à jour, sans e-mail ni métadonnées de sécurité.'] },
      { id: 'section-7', title: '7. Accès autonome au compte', paragraphs: ['BLACK BOX Accounts fonctionne exclusivement comme portail autonome sur accounts.bbtech.cloud. L’état d’authentification et les sessions restent strictement limités à ce domaine.'] },
      { id: 'section-8', title: '8. Persistance de session et stockage local', paragraphs: ['L’état d’authentification et le cycle de vie des jetons sont gérés exclusivement par le SDK officiel Firebase Authentication. Le stockage local conserve uniquement la langue, le thème et les identifiants locaux de restriction.'] },
      { id: 'section-9', title: '9. Restrictions et journaux d’audit', paragraphs: ['Le blocage d’un navigateur ou appareil conserve les signatures client jusqu’au déblocage. Les journaux d’audit masquent tout jeton sensible.'] },
      { id: 'section-10', title: '10. Réservation des noms d’utilisateur', paragraphs: ['Tout ancien @username reste réservé exclusivement à votre compte pour éviter toute usurpation.'] },
      { id: 'section-11', title: '11. Suppression de compte', paragraphs: ['Vous pouvez supprimer définitivement votre compte après ré-authentification récente (<15 min) et saisie de "DELETE".'] },
      { id: 'section-12', title: '12. Mises à jour de la politique', paragraphs: ['Les modifications importantes prennent effet dès leur publication sur cette page.'] },
      { id: 'section-13', title: '13. Contact', paragraphs: ['Contactez BLACK BOX Technology via support@bbtech.cloud ou +20 01275685610.'] },
    ];
  }
  return [
    { id: 'section-1', title: '1. Acceptation des conditions', paragraphs: ['En utilisant BLACK BOX Accounts (accounts.bbtech.cloud), vous acceptez ces Conditions d’utilisation et notre Politique de confidentialité.'] },
    { id: 'section-2', title: '2. Avis sur l’opérateur', paragraphs: ['BLACK BOX Technology exploite ce service durant le processus d’immatriculation (ESTABLISHMENT IN PROCESS).'] },
    { id: 'section-3', title: '3. Éligibilité', paragraphs: ['Un compte Google, Facebook ou GitHub doté d’une adresse e-mail vérifiée est requis.'] },
    { id: 'section-4', title: '4. Propriété du compte unifié', paragraphs: ['Toutes les identités partageant le même e-mail vérifié sont regroupées sous un seul compte dont vous assurez la sécurité amont.'] },
    { id: 'section-5', title: '5. Noms d’utilisateur publics', paragraphs: ['Les handles (3–30 caractères) ne doivent ni usurper une identité ni utiliser des noms système réservés.'] },
    { id: 'section-6', title: '6. Contrôles du compte', paragraphs: ['Vous gérez votre identifiant public, votre nom affiché, vos fournisseurs liés et vos paramètres de sécurité directement dans BLACK BOX Accounts.'] },
    { id: 'section-7', title: '7. Contrôle des sessions', paragraphs: ['Vous pouvez fermer des sessions ou bloquer des navigateurs et appareils à tout moment.'] },
    { id: 'section-8', title: '8. Utilisation acceptable', paragraphs: ['Il est interdit de contourner les protections d’origine ou d’authentification, rejouer des jetons révoqués ou extraire des données sans autorisation.'] },
    { id: 'section-9', title: '9. Suspension ou résiliation', paragraphs: ['L’accès peut être suspendu en cas d’abus automatisé, fraude ou atteinte à la sécurité.'] },
    { id: 'section-10', title: '10. Suppression volontaire', paragraphs: ['La suppression du compte depuis les paramètres de sécurité est immédiate et définitive.'] },
    { id: 'section-11', title: '11. Disponibilité du service', paragraphs: ['Le service est fourni tel quel et selon disponibilité.'] },
    { id: 'section-12', title: '12. Limitation de responsabilité', paragraphs: ['BLACK BOX Technology décline toute responsabilité pour les pannes de fournisseurs OAuth tiers.'] },
    { id: 'section-13', title: '13. Support et contact', paragraphs: ['Écrivez à support@bbtech.cloud ou appelez le +20 01275685610.'] },
  ];
}

export const frLegal: LegalLocaleBundle = {
  privacyPolicy: {
    title: 'Politique de confidentialité',
    subtitle: 'Collecte, unification et protection des données d’identité sur BLACK BOX Accounts.',
    effectiveDateLabel: 'Date d’effet',
    effectiveDate: '2 décembre 2026',
    lastUpdatedLabel: 'Dernière mise à jour',
    lastUpdated: '2 décembre 2026',
    tocTitle: 'Sommaire',
    sections: makeSections('privacy'),
  },
  termsOfUse: {
    title: 'Conditions d’utilisation',
    subtitle: 'Règles régissant l’accès unifié, le contrôle des sessions et la sécurité sur BLACK BOX Accounts.',
    effectiveDateLabel: 'Date d’effet',
    effectiveDate: '2 décembre 2026',
    lastUpdatedLabel: 'Dernière mise à jour',
    lastUpdated: '2 décembre 2026',
    tocTitle: 'Sommaire',
    sections: makeSections('terms'),
  },
};
