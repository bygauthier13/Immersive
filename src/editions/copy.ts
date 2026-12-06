/**
 * The interface's own words (buttons, hints, waits, the reveal, messages
 * and what screen readers hear), separate from an edition's brand and
 * questions so each edition can speak its own language.
 *
 * `{handle}` is replaced by the brand's social handle.
 */
export interface Copy {
  /** The page's language (the `lang` attribute). */
  lang: string;
  noscript: string;

  // ── Intro
  begin: string;
  beginSub: string;
  tuning: string;
  beginSilent: string;
  headphones: string;
  noSoundHere: string;
  credits: { key: string; tempo: string; genre: string; track: string; yours: string; yoursValue: string };
  /** The key's name as shown (the manifest's name if null). */
  keyName: string | null;
  genre: string;

  // ── Masthead controls
  sound: string;
  on: string;
  off: string;
  play: string;
  pause: string;
  playMusic: string;
  pauseMusic: string;
  startOver: string;
  startOverShort: string;
  sure: string;
  sureShort: string;
  sureSay: string;

  // ── Questions
  required: string;
  optional: string;
  chooseOne: string;
  chooseToContinue: string;
  back: string;
  next: string;
  skip: string;
  finish: string;
  of: (n: number) => string;
  questionOf: (i: number, n: number) => string;
  keys: string;
  then: string;
  enterKey: string;
  enterToContinue: string;
  enterNewLine: string;
  rangeValue: (word: string, v: number) => string;
  /** Under a palette of several colours. */
  tones: (n: number) => string;
  /** A written answer read back. */
  quote: (text: string) => string;
  leftUnsaid: string;

  // ── Waiting for the next part
  waitLast: string;
  waitBuild: (n: number) => string;
  waitNext: (n: number) => string;
  orbNext: string;
  orbTrack: string;
  part: string;
  partComing: (nn: string) => string;
  partSay: (part: number, q: number) => string;

  // ── Reveal
  fromTheTop: string;
  download: string;
  preparing: (pct: number) => string;
  saving: string;
  saved: string;
  downloadFailed: string;
  downloadedSay: string;
  playerTerms: string;
  howToUse: string;
  listen: string;
  post: string;
  notIncluded: string;
  yourAnswers: string;
  care: (key: string, bpm: number) => string;
  neverSent: string;
  beginAgain: string;
  buildUp: string;
  partN: (n: number) => string;
  loading: (pct: number) => string;
  playTrack: string;
  pauseTrack: string;
  playAgain: string;
  readySay: (name: string) => string;
  readyPressSay: (name: string) => string;
  endedSay: string;
  fileFallback: string;

  // ── Sound state and messages
  soundOffSay: string;
  soundOnSay: string;
  pausedSay: string;
  playingSay: string;
  toastLoadFailed: string;
  toastBrowserOff: string;
  toastNoSound: string;
  toastNoSoundShort: string;
  toastBrowserOffRetry: string;
  toastResumeFailed: string;
  toastInterrupted: string;
  toastPlayFailed: string;
  toastNoSoundDownload: string;
  toastNoSoundNow: string;
}

export const EN: Copy = {
  lang: 'en',
  noscript: '{name} needs JavaScript to play its music and show the questions.',

  begin: 'Begin',
  beginSub: 'with sound',
  tuning: 'tuning in…',
  beginSilent: 'Begin without sound',
  headphones: 'Headphones recommended. Start with your volume low — it builds. You can mute or pause at any time.',
  noSoundHere: 'Sound isn’t available here, but the questions still work.',
  credits: { key: 'Key', tempo: 'Tempo', genre: 'Genre', track: 'Track', yours: 'Yours', yoursValue: 'After question 15' },
  keyName: null,
  genre: 'Bass house',

  sound: 'Sound',
  on: 'on',
  off: 'off',
  play: 'Play',
  pause: 'Pause',
  playMusic: 'Play music',
  pauseMusic: 'Pause music',
  startOver: 'Start over',
  startOverShort: 'Restart',
  sure: 'Sure? Start over',
  sureShort: 'Sure?',
  sureSay: 'Press again to start over. Your answers will be cleared.',

  required: 'Required',
  optional: 'Optional',
  chooseOne: 'Choose one. Change your mind as often as you like.',
  chooseToContinue: 'Choose one to continue.',
  back: 'Back',
  next: 'Continue',
  skip: 'Skip',
  finish: 'Finish my track',
  of: (n) => `of ${n}`,
  questionOf: (i, n) => `Question ${i} of ${n}`,
  keys: 'Keys',
  then: 'then',
  enterKey: 'Enter',
  enterToContinue: 'Enter to continue',
  enterNewLine: 'Enter to continue · Shift + Enter for a new line',
  rangeValue: (word, v) => `${word} (${v} of 100)`,
  tones: (n) => `${n} tones`,
  quote: (text) => `“${text}”`,
  leftUnsaid: 'Left unsaid',

  waitLast: 'Your track is ready at the end of this phrase.',
  waitBuild: (n) => `Question ${n} comes after the build-up.`,
  waitNext: (n) => `Question ${n} starts with the next phrase.`,
  orbNext: 'Next',
  orbTrack: 'Your track',
  part: 'Part',
  partComing: (nn) => `Question ${nn} is coming`,
  partSay: (part, q) => `Part ${part}. Building up to question ${q}.`,

  fromTheTop: 'From the top',
  download: 'Download .mp3',
  preparing: (pct) => `Preparing… ${pct}%`,
  saving: 'Saving…',
  saved: 'Saved — download again',
  downloadFailed: 'Couldn’t download — try again',
  downloadedSay: 'Your track has been downloaded as an MP3 file.',
  playerTerms: 'Yours to play every day. On social media, tag {handle}.',
  howToUse: 'How you can use it',
  listen: 'Listen',
  post: 'Post',
  notIncluded: 'Not included',
  yourAnswers: 'Your answers',
  care: (key, bpm) => `${key} at ${bpm} BPM. Care: play loud, wear often.`,
  neverSent: 'Your answers were never sent anywhere, and they’re gone when you close the page.',
  beginAgain: 'Begin again',
  buildUp: 'Build-up',
  partN: (n) => `Part ${n}`,
  loading: (pct) => `Loading ${pct}%`,
  playTrack: 'Play your track',
  pauseTrack: 'Pause your track',
  playAgain: 'Play your track again',
  readySay: (name) => `Your track is ready: ${name}. It starts in a moment.`,
  readyPressSay: (name) => `Your track is ready: ${name}. Press play to hear it from the top.`,
  endedSay: 'Your track has finished. Press play to hear it again.',
  fileFallback: 'Your track',

  soundOffSay: 'Sound off',
  soundOnSay: 'Sound on',
  pausedSay: 'Paused',
  playingSay: 'Playing',
  toastLoadFailed: 'The track couldn’t load. Carrying on without sound — press “Sound” to try again.',
  toastBrowserOff: 'Your browser kept the sound off. Press “Sound” at the top to try again.',
  toastNoSound: 'Sound isn’t available here. Everything else works.',
  toastNoSoundShort: 'Sound isn’t available here.',
  toastBrowserOffRetry: 'Your browser kept the sound off. Try once more, or check the tab isn’t muted.',
  toastResumeFailed: 'Couldn’t resume the sound. Tap again.',
  toastInterrupted: 'Your device paused the sound. Press play to carry on.',
  toastPlayFailed: 'The track couldn’t play. Try again, or download it.',
  toastNoSoundDownload: 'Sound isn’t available here. You can still download the track.',
  toastNoSoundNow: 'Sound isn’t available right now. You can still download the track.',
};

export const FR: Copy = {
  lang: 'fr',
  noscript: '{name} a besoin de JavaScript pour jouer sa musique et afficher les questions.',

  begin: 'Commencer',
  beginSub: 'avec le son',
  tuning: 'connexion…',
  beginSilent: 'Commencer sans le son',
  headphones: 'Casque conseillé. Commencez avec le volume bas : la musique monte. Vous pouvez couper le son ou mettre en pause à tout moment.',
  noSoundHere: 'Le son n’est pas disponible ici, mais les questions fonctionnent.',
  credits: { key: 'Tonalité', tempo: 'Tempo', genre: 'Genre', track: 'Morceau', yours: 'À vous', yoursValue: 'Après la question 15' },
  keyName: 'Fa mineur',
  genre: 'Bass house',

  sound: 'Son',
  on: 'activé',
  off: 'coupé',
  play: 'Lecture',
  pause: 'Pause',
  playMusic: 'Lire la musique',
  pauseMusic: 'Mettre la musique en pause',
  startOver: 'Recommencer',
  startOverShort: 'Reprendre',
  sure: 'Sûr ? Recommencer',
  sureShort: 'Sûr ?',
  sureSay: 'Appuyez à nouveau pour recommencer. Vos réponses seront effacées.',

  required: 'Obligatoire',
  optional: 'Facultatif',
  chooseOne: 'Choisissez une réponse. Vous pouvez changer d’avis autant de fois que vous voulez.',
  chooseToContinue: 'Choisissez une réponse pour continuer.',
  back: 'Retour',
  next: 'Continuer',
  skip: 'Passer',
  finish: 'Terminer mon morceau',
  of: (n) => `sur ${n}`,
  questionOf: (i, n) => `Question ${i} sur ${n}`,
  keys: 'Touches',
  then: 'puis',
  enterKey: 'Entrée',
  enterToContinue: 'Entrée pour continuer',
  enterNewLine: 'Entrée pour continuer · Maj + Entrée pour aller à la ligne',
  rangeValue: (word, v) => `${word} (${v} sur 100)`,
  tones: (n) => `${n} tons`,
  quote: (text) => `« ${text} »`,
  leftUnsaid: 'Sans réponse',

  waitLast: 'Votre morceau sera prêt à la fin de cette phrase musicale.',
  waitBuild: (n) => `La question ${n} arrive après l’interlude.`,
  waitNext: (n) => `La question ${n} commence avec la prochaine phrase musicale.`,
  orbNext: 'Suivante',
  orbTrack: 'Votre morceau',
  part: 'Partie',
  partComing: (nn) => `La question ${nn} arrive`,
  partSay: (part, q) => `Partie ${part}. La musique monte jusqu’à la question ${q}.`,

  fromTheTop: 'Depuis le début',
  download: 'Télécharger le MP3',
  preparing: (pct) => `Préparation… ${pct} %`,
  saving: 'Enregistrement…',
  saved: 'Enregistré · télécharger à nouveau',
  downloadFailed: 'Échec du téléchargement · réessayer',
  downloadedSay: 'Votre morceau a été téléchargé en MP3.',
  playerTerms: 'À écouter tous les jours. Sur les réseaux sociaux, identifiez {handle}.',
  howToUse: 'Ce que vous pouvez en faire',
  listen: 'Écouter',
  post: 'Publier',
  notIncluded: 'Non inclus',
  yourAnswers: 'Vos réponses',
  care: (key, bpm) => `${key}, ${bpm} BPM. À écouter fort, à porter souvent.`,
  neverSent: 'Vos réponses n’ont été envoyées nulle part, et elles disparaissent quand vous fermez la page.',
  beginAgain: 'Recommencer',
  buildUp: 'Interlude',
  partN: (n) => `Partie ${n}`,
  loading: (pct) => `Chargement ${pct} %`,
  playTrack: 'Lire votre morceau',
  pauseTrack: 'Mettre votre morceau en pause',
  playAgain: 'Réécouter votre morceau',
  readySay: (name) => `Votre morceau est prêt : ${name}. Il commence dans un instant.`,
  readyPressSay: (name) => `Votre morceau est prêt : ${name}. Appuyez sur lecture pour l’écouter depuis le début.`,
  endedSay: 'Votre morceau est terminé. Appuyez sur lecture pour le réécouter.',
  fileFallback: 'Votre morceau',

  soundOffSay: 'Son coupé',
  soundOnSay: 'Son activé',
  pausedSay: 'En pause',
  playingSay: 'Lecture',
  toastLoadFailed: 'Le morceau n’a pas pu se charger. On continue sans le son : appuyez sur « Son » pour réessayer.',
  toastBrowserOff: 'Votre navigateur a bloqué le son. Appuyez sur « Son » en haut pour réessayer.',
  toastNoSound: 'Le son n’est pas disponible ici. Tout le reste fonctionne.',
  toastNoSoundShort: 'Le son n’est pas disponible ici.',
  toastBrowserOffRetry: 'Votre navigateur a bloqué le son. Réessayez, ou vérifiez que l’onglet n’est pas en sourdine.',
  toastResumeFailed: 'Impossible de relancer le son. Touchez à nouveau.',
  toastInterrupted: 'Votre appareil a mis le son en pause. Appuyez sur lecture pour continuer.',
  toastPlayFailed: 'Le morceau n’a pas pu être lu. Réessayez, ou téléchargez-le.',
  toastNoSoundDownload: 'Le son n’est pas disponible ici. Vous pouvez quand même télécharger le morceau.',
  toastNoSoundNow: 'Le son n’est pas disponible pour le moment. Vous pouvez quand même télécharger le morceau.',
};
