import type { LegalLocaleBundle, LegalSection } from '../types';

function makeSections(prefix: 'privacy' | 'terms'): LegalSection[] {
  if (prefix === 'privacy') {
    return [
      { id: 'section-1', title: '1. Geltungsbereich & Verantwortlicher', paragraphs: ['BLACK BOX Technology betreibt das eigenständige Identitäts- und Sitzungsportal ausschließlich unter accounts.bbtech.cloud.'] },
      { id: 'section-2', title: '2. Gründungsstatus', paragraphs: ['BLACK BOX Technology befindet sich derzeit in der formellen Gründung (ESTABLISHMENT IN PROCESS).'] },
      { id: 'section-3', title: '3. Über OAuth erhobene Daten', paragraphs: ['Passwortlose Anmeldung erfolgt ausschließlich über Google, Facebook und GitHub unter Erfassung der verifizierten E-Mail-Adresse, Anbieter-ID, des Anzeigenamens und der öffentlichen Avatar-URL.'], bullets: ['Es werden keine Passwörter erhoben oder gespeichert.', 'Unverifizierte E-Mails werden abgewiesen.'] },
      { id: 'section-4', title: '4. Kanonische E-Mail-Zusammenführung', paragraphs: ['Identische verifizierte E-Mails (inkl. googlemail.com -> gmail.com) werden automatisch zu einem einheitlichen Konto verknüpft.'] },
      { id: 'section-5', title: '5. Sitzungs- & Gerätetelemetrie', paragraphs: ['Jede Sitzung erfasst IP-Adresse, Betriebssystem, Browser, Gerätetyp, Laufzeiten sowie Client-Signaturen für Sicherheitskontrollen.'] },
      { id: 'section-6', title: '6. Öffentliches Profil ohne PII', paragraphs: ['/{username} zeigt ausschließlich Anzeigenamen, @username und Aktualisierungsdatum ohne E-Mail oder Sicherheitsdaten.'] },
      { id: 'section-7', title: '7. Eigenständiger Kontozugriff', paragraphs: ['BLACK BOX Accounts wird ausschließlich als eigenständiges Konto-Portal unter accounts.bbtech.cloud betrieben.'] },
      { id: 'section-8', title: '8. Authentifizierung & Browserspeicher', paragraphs: ['Anmeldestatus und Token-Lebenszyklus werden ausschließlich über das offizielle Firebase Authentication SDK verwaltet; lokal werden nur Sprache, Design und lokale Client-Kennungen gespeichert.'] },
      { id: 'section-9', title: '9. Sperren & Audit-Protokolle', paragraphs: ['Browser- und Gerätesperren speichern Client-Signaturen bis zur Aufhebung; Audit-Logs schwärzen vertrauliche Token.'] },
      { id: 'section-10', title: '10. Handle-Reservierung', paragraphs: ['Frühere @username-Handles bleiben exklusiv für Ihr Konto reserviert.'] },
      { id: 'section-11', title: '11. Kontolöschung', paragraphs: ['Nach aktueller Re-Authentifizierung (<15 Min.) und Eingabe von "DELETE" wird das Konto dauerhaft gelöscht.'] },
      { id: 'section-12', title: '12. Aktualisierungen', paragraphs: ['Wesentliche Änderungen gelten ab Veröffentlichung auf dieser Seite.'] },
      { id: 'section-13', title: '13. Kontakt', paragraphs: ['Kontaktieren Sie support@bbtech.cloud oder +20 01275685610.'] },
    ];
  }
  return [
    { id: 'section-1', title: '1. Annahme der Bedingungen', paragraphs: ['Mit der Nutzung von BLACK BOX Accounts akzeptieren Sie diese Nutzungsbedingungen und die Datenschutzerklärung.'] },
    { id: 'section-2', title: '2. Betreiberhinweis', paragraphs: ['BLACK BOX Technology betreibt diese Plattform während der Gründungsphase (ESTABLISHMENT IN PROCESS).'] },
    { id: 'section-3', title: '3. Teilnahmebedingungen', paragraphs: ['Erforderlich ist ein Google-, Facebook- oder GitHub-Konto mit verifizierter E-Mail.'] },
    { id: 'section-4', title: '4. Einheitliche Kontoinhaberschaft', paragraphs: ['Alle Anbieter mit derselben verifizierten kanonischen E-Mail werden einem Konto zugeordnet.'] },
    { id: 'section-5', title: '5. Öffentliche Benutzernamen', paragraphs: ['Benutzernamen (3–30 Zeichen) dürfen keine Systemnamen belegen oder Dritte nachahmen.'] },
    { id: 'section-6', title: '6. Kontosteuerung', paragraphs: ['Sie verwalten Anzeigenamen, öffentliches Handle, verknüpfte OAuth-Identitäten und Sicherheitseinstellungen direkt in BLACK BOX Accounts.'] },
    { id: 'section-7', title: '7. Sitzungskontrolle', paragraphs: ['Sie können Sitzungen jederzeit beenden sowie Browser oder Geräte sperren.'] },
    { id: 'section-8', title: '8. Zulässige Nutzung', paragraphs: ['Das Umgehen von Herkunfts- oder Authentifizierungsschutz, Token-Replay oder Scraping ist untersagt.'] },
    { id: 'section-9', title: '9. Sperrung & Kündigung', paragraphs: ['Bei Missbrauch, Betrug oder Sicherheitsmanipulation kann der Zugriff gesperrt werden.'] },
    { id: 'section-10', title: '10. Freiwillige Löschung', paragraphs: ['Die Kontolöschung in den Sicherheitseinstellungen ist sofort und endgültig wirksam.'] },
    { id: 'section-11', title: '11. Verfügbarkeit', paragraphs: ['Der Dienst wird wie besehen und nach Verfügbarkeit bereitgestellt.'] },
    { id: 'section-12', title: '12. Haftungsbeschränkung', paragraphs: ['BLACK BOX Technology haftet nicht für Ausfälle externer OAuth-Anbieter.'] },
    { id: 'section-13', title: '13. Support', paragraphs: ['Erreichbar unter support@bbtech.cloud oder +20 01275685610.'] },
  ];
}

export const deLegal: LegalLocaleBundle = {
  privacyPolicy: {
    title: 'Datenschutzerklärung',
    subtitle: 'Wie BLACK BOX Technology Identitätsdaten in BLACK BOX Accounts schützt und isoliert.',
    effectiveDateLabel: 'Gültig ab',
    effectiveDate: '2. Dezember 2026',
    lastUpdatedLabel: 'Zuletzt aktualisiert',
    lastUpdated: '2. Dezember 2026',
    tocTitle: 'Inhaltsverzeichnis',
    sections: makeSections('privacy'),
  },
  termsOfUse: {
    title: 'Nutzungsbedingungen',
    subtitle: 'Regeln für einheitlichen Zugriff, Sitzungssteuerung und Kontosicherheit.',
    effectiveDateLabel: 'Gültig ab',
    effectiveDate: '2. Dezember 2026',
    lastUpdatedLabel: 'Zuletzt aktualisiert',
    lastUpdated: '2. Dezember 2026',
    tocTitle: 'Inhaltsverzeichnis',
    sections: makeSections('terms'),
  },
};
