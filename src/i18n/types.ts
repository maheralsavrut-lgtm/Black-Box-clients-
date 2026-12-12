export type SupportedLocale =
  | 'ar-EG'
  | 'en-US'
  | 'fr-FR'
  | 'it-IT'
  | 'ru-RU'
  | 'zh-CN'
  | 'de-DE';

export type TextDirection = 'rtl' | 'ltr';

export interface LocaleMeta {
  code: SupportedLocale;
  label: string;
  nativeLabel: string;
  dir: TextDirection;
}

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  subtitle: string;
  effectiveDateLabel: string;
  effectiveDate: string;
  lastUpdatedLabel: string;
  lastUpdated: string;
  tocTitle: string;
  sections: LegalSection[];
}

export interface LegalLocaleBundle {
  privacyPolicy: LegalDocument;
  termsOfUse: LegalDocument;
}

export interface TranslationDictionary {
  brand: {
    parentName: string;
    productName: string;
    tagline: string;
    logoAlt: string;
  };
  nav: {
    signIn: string;
    dashboard: string;
    settings: string;
    support: string;
    privacy: string;
    terms: string;
    signOut: string;
    menu: string;
    closeMenu: string;
    language: string;
    themeDark: string;
    themeLight: string;
  };
  footer: {
    builtBy: string;
    poweredBy: string;
    legalStatusTitle: string;
    legalStatusBody: string;
    contactLabel: string;
    copyright: string;
  };
  auth: {
    heroTitle: string;
    heroSubtitle: string;
    unifiedBadge: string;
    continueGoogle: string;
    continueFacebook: string;
    continueGitHub: string;
    verifiedEmailRule: string;
    facebookEmailWarning: string;
    agreePrefix: string;
    and: string;
    agreeSuffix: string;
    signingInWith: string;
    popupBlocked: string;
    authCancelled: string;
    reauthPrompt: string;
  };
  dashboard: {
    welcomeTitle: string;
    welcomeSubtitle: string;
    viewPublicProfile: string;
    overviewTitle: string;
    accountStatusLabel: string;
    accountStatusActive: string;
    verificationLabel: string;
    verificationVerified: string;
    verificationUnverified: string;
    lastSignInLabel: string;
    controlCenterTitle: string;
    profileCardTitle: string;
    profileCardDesc: string;
    securityCardTitle: string;
    securityCardDesc: string;
    sessionsCardTitle: string;
    sessionsCardDesc: string;
    preferencesCardTitle: string;
    preferencesCardDesc: string;
    helpTitle: string;
    helpDesc: string;
    openHelpCenter: string;
  };
  username: {
    title: string;
    subtitle: string;
    activeLabel: string;
    copyPublicUrl: string;
    copied: string;
    inputLabel: string;
    inputPlaceholder: string;
    suggestionsLabel: string;
    checking: string;
    unchanged: string;
    available: string;
    reclaimable: string;
    taken: string;
    invalidEmpty: string;
    invalidTooShort: string;
    invalidTooLong: string;
    invalidChars: string;
    invalidEdgeSeparator: string;
    invalidConsecutive: string;
    invalidReserved: string;
    reservationPolicyTitle: string;
    reservationPolicyBody: string;
    updateButton: string;
    confirmModalTitle: string;
    confirmModalBody: string;
    confirmButton: string;
    cancelButton: string;
    updateSuccess: string;
  };
  settings: {
    pageTitle: string;
    pageSubtitle: string;
    tabs: {
      profile: string;
      security: string;
      sessions: string;
      preferences: string;
    };
    profile: {
      title: string;
      subtitle: string;
      displayNameLabel: string;
      displayNamePlaceholder: string;
      emailLabel: string;
      emailHelp: string;
      saveButton: string;
      saving: string;
      saveSuccess: string;
      usernameShortcutTitle: string;
      usernameShortcutDesc: string;
      manageUsername: string;
      viewPublicProfile: string;
    };
    security: {
      title: string;
      subtitle: string;
      originalProviderLabel: string;
      connectedProvidersLabel: string;
      emailStatusLabel: string;
      emailVerifiedBadge: string;
      identitiesTitle: string;
      identitiesSubtitle: string;
      linkedOn: string;
      sessionsShortcutTitle: string;
      sessionsShortcutDesc: string;
      manageSessions: string;
      signOutAllTrigger: string;
      dangerTitle: string;
      dangerSubtitle: string;
      deleteAccountButton: string;
      deleteModalTitle: string;
      deleteModalWarning: string;
      deleteModalInstruction: string;
      deleteConfirmWord: string;
      deleteInputPlaceholder: string;
      deleteConfirmButton: string;
      deleting: string;
    };
    preferences: {
      title: string;
      subtitle: string;
      languageLabel: string;
      languageHelp: string;
      themeLabel: string;
      themeHelp: string;
      darkOption: string;
      lightOption: string;
      saveButton: string;
      saving: string;
      saveSuccess: string;
    };
  };
  sessions: {
    title: string;
    subtitle: string;
    activeCountPill: string;
    logoutEverywhere: string;
    filterAll: string;
    filterActive: string;
    filterExpired: string;
    filterClosed: string;
    accountSessionsTitle: string;
    noSessions: string;
    currentBadge: string;
    statusActive: string;
    statusExpired: string;
    statusRevoked: string;
    statusLoggedOut: string;
    createdAt: string;
    lastActiveAt: string;
    expiresAt: string;
    endedAt: string;
    inspectDetails: string;
    logOutSession: string;
    revokeSession: string;
    blockBrowser: string;
    blockDevice: string;
    sessionIdLabel: string;
    restrictionsTitle: string;
    noRestrictions: string;
    browserBlockType: string;
    deviceBlockType: string;
    unblock: string;
    auditTitle: string;
    noAuditLogs: string;
    detailsModalTitle: string;
    closeModal: string;
    ipAddressLabel: string;
    userAgentLabel: string;
    providerLabel: string;
    osLabel: string;
    browserLabel: string;
    deviceLabel: string;
    endReasonLabel: string;
  };
  publicProfile: {
    badge: string;
    ecosystemNote: string;
    shareProfile: string;
    copied: string;
    notFoundTitle: string;
    notFoundDescription: string;
    returnHome: string;
  };
  support: {
    title: string;
    subtitle: string;
    directContactTitle: string;
    directContactBody: string;
    emailLabel: string;
    topic1Title: string;
    topic1Desc: string;
    topic2Title: string;
    topic2Desc: string;
    topic3Title: string;
    topic3Desc: string;
    topic4Title: string;
    topic4Desc: string;
  };
  logoutModal: {
    title: string;
    description: string;
    currentDeviceButton: string;
    currentDeviceDesc: string;
    allDevicesButton: string;
    allDevicesDesc: string;
    cancelButton: string;
  };
  errors: {
    generic: string;
    unauthenticated: string;
    unverifiedEmail: string;
    deviceBlocked: string;
    browserBlocked: string;
    usernameTaken: string;
    invalidDisplayName: string;
    reauthRequired: string;
    networkError: string;
    notFoundTitle: string;
    notFoundDescription: string;
  };
  captcha: {
    badge: string;
    title: string;
    subtitle: string;
    instructions3d: string;
    instructionsAccessible: string;
    targetLabel: string;
    interactiveLabel: string;
    resetPose: string;
    refreshChallenge: string;
    verifyButton: string;
    verifying: string;
    verifiedTitle: string;
    verifiedSubtitle: string;
    switchToAccessible: string;
    switchTo3d: string;
    remainingAttempts: string;
    timeRemaining: string;
    expiredError: string;
    attemptsExceededError: string;
    incorrectError: string;
    bypassBlockedError: string;
    requiredError: string;
    oauthAttemptExpiredError: string;
    providerMismatchError: string;
    rateLimitedError: string;
    fallback2dLabel: string;
    moveControlsHint: string;
    rotateLeft: string;
    rotateRight: string;
    tiltUp: string;
    tiltDown: string;
    startOrientationLabel: string;
    sequenceLabel: string;
    selectOutcomeLabel: string;
    directions: {
      north: string;
      east: string;
      south: string;
      west: string;
    };
    tilts: {
      up: string;
      level: string;
      down: string;
    };
    moves: {
      turn_cw_90: string;
      turn_ccw_90: string;
      turn_180: string;
      tilt_invert: string;
    };
  };
  errorPages: {
    backButton: string;
    homeButton: string;
    retryButton: string;
    dragHint: string;
    staticFallbackBadge: string;
    offlineBadge: string;
    connectionRestored: string;
    codes: {
      '400': { title: string; description: string };
      '401': { title: string; description: string };
      '403': { title: string; description: string };
      '404': { title: string; description: string };
      '408': { title: string; description: string };
      '409': { title: string; description: string };
      '422': { title: string; description: string };
      '429': { title: string; description: string };
      '500': { title: string; description: string };
      '502': { title: string; description: string };
      '503': { title: string; description: string };
      '504': { title: string; description: string };
      unexpected: { title: string; description: string };
      offline: { title: string; description: string };
    };
  };
}
