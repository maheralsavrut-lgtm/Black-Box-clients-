import type { LegalLocaleBundle, LegalSection } from '../types';

function makeSections(prefix: 'privacy' | 'terms'): LegalSection[] {
  if (prefix === 'privacy') {
    return [
      { id: 'section-1', title: '1. Ambito e titolare del trattamento', paragraphs: ['BLACK BOX Technology gestisce il portale autonomo di identità e gestione delle sessioni esclusivamente su accounts.bbtech.cloud.'] },
      { id: 'section-2', title: '2. Stato di costituzione', paragraphs: ['BLACK BOX Technology è attualmente in fase di costituzione formale (ESTABLISHMENT IN PROCESS).'] },
      { id: 'section-3', title: '3. Dati raccolti tramite OAuth', paragraphs: ['Supportiamo esclusivamente l’accesso senza password via Google, Facebook e GitHub, raccogliendo e-mail verificata, ID provider, nome visualizzato e avatar pubblico.'], bullets: ['Nessuna password viene raccolta o archiviata.', 'Gli accessi con e-mail non verificata vengono respinti.'] },
      { id: 'section-4', title: '4. Unificazione canonica delle e-mail', paragraphs: ['Le e-mail verificate identiche (incluso googlemail.com -> gmail.com) collegano automaticamente gli accessi compatibili a un unico account.'] },
      { id: 'section-5', title: '5. Telemetria di sessione e dispositivo', paragraphs: ['Ogni sessione registra indirizzo IP, sistema operativo, browser, dispositivo, scadenza e firme client per i controlli di sicurezza.'] },
      { id: 'section-6', title: '6. Profilo pubblico Zero-PII', paragraphs: ['La pagina /{username} espone solo nome visualizzato, @username e data di aggiornamento.'] },
      { id: 'section-7', title: '7. Accesso autonomo all’account', paragraphs: ['BLACK BOX Accounts opera esclusivamente come portale autonomo su accounts.bbtech.cloud.'] },
      { id: 'section-8', title: '8. Persistenza autenticazione e archiviazione', paragraphs: ['Lo stato di autenticazione e il ciclo di vita dei token sono gestiti esclusivamente dall’SDK ufficiale di Firebase Authentication; l’archiviazione locale salva lingua, tema e identificatori client per le restrizioni.'] },
      { id: 'section-9', title: '9. Restrizioni e audit log', paragraphs: ['I blocchi di browser o dispositivi conservano firme client fino allo sblocco esplicito.'] },
      { id: 'section-10', title: '10. Riserva dei nomi utente', paragraphs: ['I vecchi handle restano riservati esclusivamente al tuo account.'] },
      { id: 'section-11', title: '11. Eliminazione account', paragraphs: ['Puoi eliminare definitivamente l’account dopo ri-autenticazione recente (<15 min) digitando "DELETE".'] },
      { id: 'section-12', title: '12. Aggiornamenti', paragraphs: ['Gli aggiornamenti entrano in vigore alla pubblicazione su questa pagina.'] },
      { id: 'section-13', title: '13. Contatti', paragraphs: ['Scrivi a support@bbtech.cloud o chiama +20 01275685610.'] },
    ];
  }
  return [
    { id: 'section-1', title: '1. Accettazione dei termini', paragraphs: ['Usando BLACK BOX Accounts accetti questi Termini di utilizzo e l’Informativa sulla privacy.'] },
    { id: 'section-2', title: '2. Avviso operativo', paragraphs: ['BLACK BOX Technology gestisce la piattaforma durante la fase di costituzione (ESTABLISHMENT IN PROCESS).'] },
    { id: 'section-3', title: '3. Idoneità', paragraphs: ['È necessario un account Google, Facebook o GitHub con e-mail verificata.'] },
    { id: 'section-4', title: '4. Titolarità account unificato', paragraphs: ['Tutte le identità con la stessa e-mail verificata convergono in un unico account.'] },
    { id: 'section-5', title: '5. Nomi utente pubblici', paragraphs: ['Gli handle (3–30 caratteri) devono rispettare le regole di formato e non usare nomi riservati.'] },
    { id: 'section-6', title: '6. Controlli account', paragraphs: ['Gestisci nome visualizzato, handle pubblico, identità OAuth collegate e impostazioni di sicurezza direttamente in BLACK BOX Accounts.'] },
    { id: 'section-7', title: '7. Controllo sessioni', paragraphs: ['Puoi disconnettere sessioni o bloccare browser e dispositivi in qualsiasi momento.'] },
    { id: 'section-8', title: '8. Uso accettabile', paragraphs: ['È vietato aggirare protezioni di origine o autenticazione, riutilizzare token revocati o effettuare scraping.'] },
    { id: 'section-9', title: '9. Sospensione o chiusura', paragraphs: ['Possiamo sospendere gli account in caso di abusi o manomissioni di sicurezza.'] },
    { id: 'section-10', title: '10. Eliminazione volontaria', paragraphs: ['L’eliminazione dell’account dalle impostazioni di sicurezza è immediata e irreversibile.'] },
    { id: 'section-11', title: '11. Disponibilità', paragraphs: ['Il servizio è fornito così com’è e secondo disponibilità.'] },
    { id: 'section-12', title: '12. Limitazione di responsabilità', paragraphs: ['BLACK BOX Technology non è responsabile per disservizi di provider OAuth esterni.'] },
    { id: 'section-13', title: '13. Supporto', paragraphs: ['Contatta support@bbtech.cloud o +20 01275685610.'] },
  ];
}

export const itLegal: LegalLocaleBundle = {
  privacyPolicy: {
    title: 'Informativa sulla privacy',
    subtitle: 'Come BLACK BOX Technology raccoglie, unifica e protegge i dati di identità.',
    effectiveDateLabel: 'Data di efficacia',
    effectiveDate: '2 dicembre 2026',
    lastUpdatedLabel: 'Ultimo aggiornamento',
    lastUpdated: '2 dicembre 2026',
    tocTitle: 'Indice',
    sections: makeSections('privacy'),
  },
  termsOfUse: {
    title: 'Termini di utilizzo',
    subtitle: 'Regole per l’accesso unificato, il controllo delle sessioni e la sicurezza su BLACK BOX Accounts.',
    effectiveDateLabel: 'Data di efficacia',
    effectiveDate: '2 dicembre 2026',
    lastUpdatedLabel: 'Ultimo aggiornamento',
    lastUpdated: '2 dicembre 2026',
    tocTitle: 'Indice',
    sections: makeSections('terms'),
  },
};
