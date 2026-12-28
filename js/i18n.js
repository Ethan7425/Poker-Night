// Languages. Texts are written in English in the code and wrapped in t();
// other languages are looked up here by that English text.
// t('Call {n}', { n: 40 }) fills in the braces. Values are not escaped.
(function (PN) {

const LANG_KEY = 'pokerNight.lang.v1';
const LANGS = { en: 'English', fr: 'Français' };

const FR = {
  // home, profile
  'Create your player': 'Crée ton joueur',
  'Edit name and avatar': 'Modifier le nom et l’avatar',
  'Everyone on their phone': 'Chacun sur son téléphone',
  CODE: 'CODE',
  'Table code': 'Code de la table',
  Join: 'Rejoindre',
  'Not connected yet. Add the Firebase address in js/config.js (steps in FIREBASE.md).': 'Pas encore connecté. Ajoute l’adresse Firebase dans js/config.js (étapes dans FIREBASE.md).',
  'Resume the game in progress': 'Reprendre la partie en cours',
  'Poker hands': 'Les mains au poker',
  'This replaces the one-phone game in progress. Continue?': 'Cela remplace la partie en cours sur ce téléphone. Continuer ?',
  Language: 'Langue',
  'Joining table {code}': 'Table {code}',
  'Your player': 'Ton joueur',
  'Your name': 'Ton nom',
  'You need a name': 'Il te faut un nom',
  'Take a seat': 'S’asseoir',
  Save: 'Enregistrer',
  Back: 'Retour',
  Cancel: 'Annuler',
  Close: 'Fermer',

  'New game': 'Nouvelle partie', 'A friend already opened a table?': 'Un ami a déjà ouvert une table ?', Menu: 'Menu',

  // avatar editor
  Who: 'Qui', Hair: 'Cheveux', Eyes: 'Yeux', Mouth: 'Bouche', Beard: 'Barbe', Glasses: 'Lunettes', Hat: 'Chapeau', Outfit: 'Tenue', Color: 'Couleur',
  'Color {n}': 'Couleur {n}', 'Custom color': 'Couleur perso', Custom: 'Perso', 'Surprise me': 'Au hasard', 'Looks good': 'C’est tout bon',
  Person: 'Humain', Fox: 'Renard', Cat: 'Chat', Bear: 'Ours', Panda: 'Panda', Lion: 'Lion', Frog: 'Grenouille', Shark: 'Requin', Robot: 'Robot', Alien: 'Alien', Ghost: 'Fantôme',
  Hoodie: 'Sweat', 'T-shirt': 'T-shirt', Suit: 'Costume', Tuxedo: 'Smoking', Dealer: 'Croupier', Leather: 'Cuir', Holiday: 'Vacances', Turtleneck: 'Col roulé', 'Gold chain': 'Chaîne en or',
  Bald: 'Chauve', Short: 'Courts', 'Side part': 'Raie', Quiff: 'Banane', Curly: 'Bouclés', Afro: 'Afro', Bob: 'Carré', Long: 'Longs', Bun: 'Chignon', Mohawk: 'Crête',
  Bright: 'Vifs', Unimpressed: 'Blasé', Ruthless: 'Sans pitié', Shocked: 'Choqué', Bluffing: 'Bluff', Happy: 'Heureux', Glamour: 'Glamour', 'Bad beat': 'Bad beat',
  Friendly: 'Sympa', Smirk: 'En coin', 'Poker face': 'Poker face', Grumpy: 'Ronchon', 'The nuts': 'Les nuts', Cheeky: 'Tire-langue', Gasp: 'Oh !', Vampire: 'Vampire', Toothpick: 'Cure-dent', 'High roller': 'Flambeur',
  None: 'Aucun', Moustache: 'Moustache', Handlebar: 'Guidon', Goatee: 'Bouc', Stubble: '3 jours', 'Full beard': 'Fournie',
  Round: 'Rondes', Incognito: 'Incognito', Aviator: 'Aviateur', Hearts: 'Cœurs', Monocle: 'Monocle', Pirate: 'Pirate', Masquerade: 'Mascarade',
  Cap: 'Casquette', Beanie: 'Bonnet', 'Dealer visor': 'Visière', Fedora: 'Fedora', Cowboy: 'Cowboy', 'Top hat': 'Haut-de-forme', Crown: 'Couronne', Headphones: 'Casque', Birthday: 'Anniversaire', Angel: 'Ange', Devil: 'Diable',

  // setup
  Players: 'Joueurs', Chips: 'Jetons', Rules: 'Règles', Cards: 'Cartes',
  'Who’s playing?': 'Qui joue ?',
  'Tap a face to change it. Seat players in table order: the first one deals.': 'Touche une tête pour la changer. Mets les joueurs dans l’ordre de la table : le premier distribue.',
  Name: 'Nom', '+ Add player': '+ Ajouter un joueur', 'Player {n}': 'Joueur {n}', Player: 'Joueur',
  'Change avatar': 'Changer l’avatar', 'Starting chips': 'Jetons de départ', 'Remove player': 'Retirer le joueur', Remove: 'Retirer',
  'Real cards': 'Vraies cartes',
  'Cards in the app': 'Cartes dans l’appli',
  Game: 'Partie', 'How do you want to play?': 'Comment voulez-vous jouer ?', 'Chip colors and values': 'Couleurs et valeurs des jetons',
  'Everyone on their phone, near or far. The app deals and finds the winner.': 'Chacun sur son téléphone, même à distance. L’appli donne les cartes et trouve le gagnant.',
  'Real cards, one phone each': 'Vraies cartes, un téléphone chacun', 'Around a table with a real deck. The phones handle the chips and bets.': 'Autour d’une table avec un vrai jeu. Les téléphones gèrent les jetons et les mises.',
  'Real cards, a single phone': 'Vraies cartes, un seul téléphone', 'One phone is passed around the table. Works without internet.': 'Un téléphone fait le tour de la table. Marche sans internet.',
  'Needs the https address of the site.': 'Il faut l’adresse https du site.',
  'Match the colors and values to your real chips.': 'Reprends les couleurs et les valeurs de tes vrais jetons.',
  'Pick the colors and values you like.': 'Choisis les couleurs et les valeurs que tu veux.',
  '+ Add denomination': '+ Ajouter une valeur', 'A starting stack looks like this': 'Un tapis de départ ressemble à ça',
  'House rules': 'Règles de la maison', 'Cash game': 'Cash game', Tournament: 'Tournoi',
  'Chips each player starts with': 'Jetons de départ par joueur',
  'Buy-in amount ($ per starting stack)': 'Mise de départ ($ par tapis)',
  'Small blind': 'Petite blind', 'Big blind': 'Grosse blind', Ante: 'Ante', Small: 'Petite', Big: 'Grosse',
  'Blind level duration (minutes)': 'Durée d’un niveau (minutes)', 'Blind schedule': 'Niveaux de blinds',
  'Double each level': 'Doubler à chaque niveau', '+ Level': '+ Niveau',
  Next: 'Suivant', 'Open the table': 'Ouvrir la table', 'Deal the first hand': 'Distribuer la première main',

  // lobby
  'Leave the table': 'Quitter la table', 'Waiting for players': 'En attente des joueurs',
  'Scan, or enter this code': 'Scanne, ou entre ce code', 'Send the link': 'Envoyer le lien', 'Join table {code}': 'Rejoins la table {code}', 'Link copied': 'Lien copié',
  'Player without a phone': 'Joueur sans téléphone', 'You will play their turns from your phone.': 'Tu joueras ses tours depuis ton téléphone.', Add: 'Ajouter',
  '{n} at the table': '{n} à la table',
  'Drag to match who sits where, clockwise. The first one deals.': 'Fais glisser pour suivre les places, dans le sens horaire. Le premier distribue.',
  'The host puts everyone in table order.': 'L’hôte met tout le monde dans l’ordre de la table.',
  Host: 'Hôte', You: 'Toi', 'No phone': 'Sans téléphone', Offline: 'Hors ligne',
  // feedback, breaks, end of a hand
  Feedback: 'Ton avis', 'Send feedback': 'Donner ton avis', 'Sent with your name to the person who makes this app': 'Envoyé avec ton nom à la personne qui fait l’app',
  'Next hand in {n}': 'Prochaine main dans {n}', 'What should change? What went wrong?': 'Que changer ? Qu’est-ce qui a coincé ?', 'Your message': 'Ton message',
  'Sent, thank you!': 'Envoyé, merci !', 'Not sent. Try again': 'Pas envoyé. Réessaie', 'How was the app? Send feedback': 'L’app t’a plu ? Donne ton avis',
  Break: 'Pause', Skipped: 'Passe', 'Back later': 'Je reviens', 'On a break': 'En pause', 'Skips this hand': 'Passe cette main', 'Come back later': 'Faire une pause, revenir plus tard', 'I’m back': 'Me revoilà',
  'You’re on a break': 'Tu es en pause', 'You skip this hand, you’re in the next one': 'Tu passes cette main, tu joues la prochaine',
  'Fold this hand and skip the next ones until you’re back?': 'Te coucher et passer les prochaines mains jusqu’à ton retour ?',
  '{name} will be back later': '{name} fait une pause', '{name} is back': '{name} est de retour',
  'Who is on a break': 'Qui est en pause', 'No cards and no blinds until they’re back': 'Ni cartes ni blinds jusqu’au retour', 'Is back': 'De retour', 'Someone still in this hand folds it.': 'Qui est encore dans la main se couche.',
  'And the winner is…': 'Le gagnant est…', 'Split pot': 'Pot partagé', 'See the table': 'Voir la table', Continue: 'Continuer',
  Virtual: 'Virtuel', 'Add a virtual player': 'Ajouter un joueur virtuel', 'Debug on': 'Debug activé', 'Debug off': 'Debug désactivé', 'Deals first': 'Donneur',
  'Move {name}': 'Déplacer {name}', 'Move {name} up': 'Monter {name}', 'Move {name} down': 'Descendre {name}', 'Remove {name}': 'Retirer {name}',
  'Shuffle seats': 'Mélanger les places', 'Add someone without a phone': 'Ajouter quelqu’un sans téléphone',
  'Blinds {blinds}': 'Blinds {blinds}', '{blinds}, going up': '{blinds}, qui montent',
  'Cards dealt in the app': 'Cartes dans l’appli',
  'Waiting for one more player': 'Il manque un joueur', 'Getting the cards ready': 'Préparation des cartes',
  'Waiting for {name} to deal': 'On attend que {name} distribue', 'the host': 'l’hôte',

  // statuses
  'Pre-flop': 'Préflop', Flop: 'Flop', Turn: 'Turn', River: 'River',
  'Small blind {n}': 'Petite blind {n}', 'Big blind {n}': 'Grosse blind {n}', Checked: 'Check', 'Called {n}': 'Suivi {n}', 'Bet {n}': 'Mise {n}', 'Raised to {n}': 'Relance à {n}', 'All-in {n}': 'Tapis {n}', Folded: 'Couché', 'All-in': 'Tapis',
  Check: 'Check', Fold: 'Se coucher', 'fold (short)': 'Couché',
  Out: 'Éliminé', 'In next hand': 'Main suivante', Ready: 'Prêt', Deciding: 'Réfléchit', 'Still in': 'En jeu', Waiting: 'Attend',
  'Show what everyone did': 'Voir ce que chacun a fait', 'Who did what': 'Qui a fait quoi', 'Hand {n}': 'Main {n}', 'Between hands': 'Entre deux mains', 'Pot {n}': 'Pot {n}',
  '{n} left': 'reste {n}', '{n} in pot': '{n} dans le pot', '{n} to call': '{n} pour suivre',

  // toasts
  '{name} checks': '{name} checke', '{name} calls {n}': '{name} suit à {n}', '{name} bets {n}': '{name} mise {n}', '{name} raises to {n}': '{name} relance à {n}', '{name} folds': '{name} se couche', '{name} is all-in: {n}': '{name} fait tapis : {n}',
  '{name} wins {n}': '{name} gagne {n}', 'Last action undone': 'Dernière action annulée', '{name} sat down': '{name} s’assoit', '{name} buys {n} more chips': '{name} rachète {n} jetons',
  '{name} runs the table now': '{name} gère la table maintenant', 'You run the table now': 'Tu gères la table maintenant', 'Your turn!': 'À toi de jouer !',
  'New host: hand cancelled, chips returned': 'Nouvel hôte : main annulée, jetons rendus',

  // handoff and turn
  'Act natural.': 'Reste naturel.', 'Your left eye is twitching.': 'Ton œil gauche tremble.', 'Grandma would call.': 'Mamie suivrait.', 'It’s only chips. Breathe.': 'C’est que des jetons. Respire.', 'They can smell fear.': 'Ils sentent la peur.', 'Confidence is free. Raises aren’t.': 'La confiance est gratuite. Pas les relances.', 'Do the face. The poker one.': 'Fais la tête. Celle du poker.', 'Nobody saw your cards. Probably.': 'Personne n’a vu tes cartes. Enfin, je crois.', 'Two seven is a lifestyle.': 'Deux-sept, c’est un mode de vie.',
  'No active player': 'Aucun joueur actif', 'Pass the phone to': 'Passe le téléphone à', '{n} in chips': '{n} en jetons', 'It’s me, let’s go': 'C’est moi, on y va',
  'Betting is done': 'Les mises sont finies', 'Go to the table': 'Aller à la table', 'Table overview': 'Vue de la table', 'Undo last action': 'Annuler la dernière action',
  Pot: 'Pot', 'Your stack': 'Ton tapis', 'In the pot': 'Dans le pot', 'To call': 'Pour suivre',
  'Your turn · {n} to call': 'À toi · {n} pour suivre', 'Your turn · free to check': 'À toi · check gratuit',
  'Call {n}': 'Suivre {n}', Raise: 'Relancer', Bet: 'Miser', 'Done, pass the phone': 'Fini, passe le téléphone',
  Betting: 'Mise', 'Raising to': 'Relance à', '{n} already in +': '{n} déjà mis +', Min: 'Min', 'Remove last': 'Retirer le dernier', Reset: 'Effacer', 'Confirm bet': 'Valider la mise', 'Confirm raise': 'Valider la relance', '+{n} more': '+{n} autres', 'Minimum bet is {n}': 'Mise minimum : {n}', 'Minimum raise is {n}': 'Relance minimum : {n}', 'Add {n}': 'Ajouter {n}',

  // dealing
  'You’re the dealer': 'C’est toi qui donnes', '{name} is the dealer': '{name} distribue',
  'Shuffle and deal': 'Mélange et distribue', '2 cards each': '2 cartes chacun', 'Start with {name}, then go clockwise.': 'Commence par {name}, puis sens horaire.',
  'Deal the flop': 'Donne le flop', '3 cards face up': '3 cartes face visible', 'Deal the turn': 'Donne la turn', 'Deal the river': 'Donne la river', '1 card face up': '1 carte face visible', 'Burn one card first.': 'Brûle d’abord une carte.',
  'All-in! Deal the rest': 'Tapis ! Donne le reste', '{n} cards face up': '{n} cartes face visible', 'Nobody can bet any more. Time to see who wins.': 'Plus personne ne peut miser. On va voir qui gagne.',
  'Cards are out': 'C’est distribué', '{name} deals': '{name} distribue',

  // live table
  'Your turn': 'À toi', 'Your chips': 'Tes jetons', 'Playing for {name}': 'Tu joues pour {name}', 'Leave the table? Your seat stays, and you can come back with the code.': 'Quitter la table ? Ta place reste, tu peux revenir avec le code.',
  Reconnecting: 'Reconnexion', 'You win': 'Tu gagnes', '{name} wins': '{name} gagne',
  '{n} more to call': 'Encore {n} pour suivre', 'Minimum {n}': 'Minimum {n}', 'Raise to {n}': 'Relancer à {n}', 'Take back': 'Reprendre',
  'You’re out of chips.': 'Tu n’as plus de jetons.', 'You can add a rebuy from the table view.': 'Tu peux ajouter un rachat depuis la vue de la table.', 'Ask {name} for a rebuy.': 'Demande un rachat à {name}.',
  'Shuffle, then deal': 'Mélange, puis distribue', 'Ready for the next hand': 'Prêt pour la main suivante', 'Waiting for {name} to award the pot': 'On attend que {name} donne le pot', 'You’re in next hand': 'Tu joues la main suivante', '{name} is deciding': '{name} réfléchit',
  'Revealing the cards': 'On retourne les cartes', 'Dealing': 'Distribution',
  'Deal next hand': 'Distribuer la main suivante', 'Not enough players': 'Pas assez de joueurs', 'Award the pot': 'Donner le pot', 'Play for {name}': 'Jouer pour {name}', 'Back to my seat': 'Revenir à ma place',
  'You’re watching this table': 'Tu regardes cette table', 'Sit down with {n}': 'S’asseoir avec {n}',
  Shuffle: 'Riffle', Spiral: 'Spirale', 'Blow up': 'Exploser', 'Tidy up': 'Ranger',
  Call: 'Suivre', 'Add chips to raise': 'Ajoute des jetons pour relancer', '+ chips = raise': '+ jetons = relance', 'Tap to look': 'Touche pour voir',
  'Hide your cards': 'Cacher tes cartes', 'Show your cards': 'Voir tes cartes',

  'Table, rebuys, end the game': 'Table, rachats, fin de partie', 'Players: kick, skip, change host': 'Joueurs : exclure, passer, changer d’hôte',
  '{names} share the pot': '{names} partagent le pot', 'Skip hand': 'Passer sa main',

  // chat
  Chat: 'Discussion', 'Chat, {n} new': 'Discussion, {n} non lus', 'Say something': 'Écris un message', Send: 'Envoyer', 'Nobody said anything yet.': 'Personne n’a encore rien dit.', 'Message not sent': 'Message non envoyé',

  // the host's tools for players
  Online: 'En ligne', Removed: 'Exclu', 'Skips a hand': 'Passe une main', Waits: 'Attend', 'Removed from the game': 'Exclu de la partie',
  'Kick, skip, or pick another host': 'Exclure, passer une main ou changer d’hôte', 'Play this turn for them': 'Jouer ce tour à sa place',
  'Skip this hand': 'Exclure de cette main', 'Skip the next hand': 'Exclure de la prochaine main', 'Deal them in after all': 'Le remettre dans la main', 'Let back in': 'Laisser revenir', 'Make host': 'Nommer hôte', Kick: 'Exclure', 'Kick from the game': 'Exclure de la partie',
  'Kick {name} from the game? You can let them back in later.': 'Exclure {name} de la partie ? Tu pourras le laisser revenir plus tard.', 'The host can change between hands.': 'L’hôte peut changer entre deux mains.',
  'The host removed you from the game.': 'L’hôte t’a exclu de la partie.', 'The host skipped you this hand': 'L’hôte a passé ta main', '{name} is skipped this hand': '{name} passe cette main', '{name} was removed from the game': '{name} est exclu de la partie',

  // host role
  'The host is offline. You can ask to take over in {n} s.': 'L’hôte est hors ligne. Tu pourras demander sa place dans {n} s.',
  'Ask to take over as host': 'Demander à devenir l’hôte',
  'Waiting for the others to agree ({n} of {m})': 'On attend l’accord des autres ({n} sur {m})',
  '{name} wants to run the table': '{name} veut gérer la table', Agree: 'D’accord', 'You agreed ({n} of {m})': 'Tu es d’accord ({n} sur {m})',
  'The host is offline.': 'L’hôte est hors ligne.', Decline: 'Refuser', 'You declined {name}': 'Tu as refusé {name}', 'The others said no for now': 'Les autres ont refusé pour l’instant', 'The others said no. You can ask again in {n} s.': 'Les autres ont refusé. Tu pourras redemander dans {n} s.',
  'Take the host role back': 'Reprendre le rôle d’hôte', 'You can take it back between hands.': 'Tu pourras le reprendre entre deux mains.',

  // overview, award
  'Shuffle up and deal': 'Mélangez et distribuez', '{name} takes it': '{name} rafle tout', 'Showdown! Who won?': 'Abattage ! Qui gagne ?', Showdown: 'Abattage',
  'Who won?': 'Qui a gagné ?', 'Hand {h} · {n} in the pot': 'Main {h} · {n} dans le pot', 'Hand over the chips': 'Donner les jetons', 'Main pot': 'Pot principal', 'Side pot {n}': 'Pot secondaire {n}', Main: 'Principal', 'Side {n}': 'Second. {n}',
  'Back to turn': 'Revenir au jeu', 'Skip to {street}': 'Passer à : {street}', Rebuy: 'Rachat', History: 'Historique', 'End session': 'Finir la soirée',
  'End the session and save final results? This cannot be undone.': 'Finir la soirée et enregistrer les résultats ? C’est définitif.',
  out: 'éliminé', 'Add chips': 'Ajouter les jetons',

  // summary, history
  'Final standings': 'Classement final', 'Session summary': 'Bilan de la soirée', '{name} wins the night': '{name} gagne la soirée', 'Saved to the all-time leaderboard': 'Enregistré dans le classement général',
  'All-time leaderboard': 'Classement général', 'Back to the start': 'Retour au début', 'No archived sessions yet.': 'Aucune soirée enregistrée.', '{n} session(s) · {w} win(s)': '{n} soirée(s) · {w} victoire(s)',
  'Hand history': 'Historique des mains', 'Chips over time': 'Les jetons au fil du jeu', 'everyone else folded': 'tous les autres couchés', 'Only you see these': 'Visibles par toi seul',
  'Say GG to {name}': 'Dire GG à {name}', 'Say GG to the winners': 'Dire GG aux gagnants', 'GG sent': 'GG envoyé', 'GG from {names}': 'GG de {names}', 'No hands recorded yet.': 'Aucune main enregistrée.', 'Level {n}': 'Niveau {n}', 'ante {n}': 'ante {n}',

  // hands
  'Best to worst': 'De la meilleure à la moins bonne', 'Best five cards out of seven win.': 'Les cinq meilleures cartes sur sept gagnent.', 'You have': 'Tu as',
  'Royal flush': 'Quinte flush royale', 'Straight flush': 'Quinte flush', 'Four of a kind': 'Carré', 'Full house': 'Full', Flush: 'Couleur', Straight: 'Quinte', 'Three of a kind': 'Brelan', 'Two pair': 'Double paire', Pair: 'Paire', 'High card': 'Carte haute',
  'Ten to ace, all the same suit': 'Du dix à l’as, même couleur', 'Five in a row, all the same suit': 'Cinq à la suite, même couleur', 'All four of one rank': 'Quatre cartes identiques', 'Three of a kind plus a pair': 'Un brelan et une paire', 'Five of the same suit, any order': 'Cinq de la même couleur, dans le désordre', 'Five in a row, any suits. The ace can be low.': 'Cinq à la suite, couleurs mélangées. L’as peut valoir un.', 'Three of one rank': 'Trois cartes identiques', 'Two different pairs': 'Deux paires différentes', 'Two of one rank': 'Deux cartes identiques', 'Nothing else? Your highest card plays.': 'Rien d’autre ? Ta plus haute carte joue.',
  'Good to know': 'Bon à savoir', 'Same hand? The higher cards win. If all five are equal, the pot is split.': 'Même main ? Les cartes les plus hautes gagnent. Si les cinq sont égales, on partage le pot.', 'Suits are all worth the same.': 'Toutes les couleurs se valent.',

  // network
  'Joining {code}': 'Connexion à {code}', 'Opening the table': 'Ouverture de la table', 'This table was closed.': 'Cette table a été fermée.', 'The host removed you from the table.': 'L’hôte t’a retiré de la table.',
  'Can’t reach the table. Check your internet.': 'Table injoignable. Vérifie ta connexion.', 'No free table code found. Try again.': 'Aucun code de table libre. Réessaie.', 'A table code is 4 letters.': 'Un code de table fait 4 lettres.', 'There is no table {code}.': 'Il n’y a pas de table {code}.', 'This table is full.': 'Cette table est complète.',
};

const DICT = { fr: FR };

let lang = localStorage.getItem(LANG_KEY);
if (!LANGS[lang]) lang = /^fr/i.test(navigator.language || '') ? 'fr' : 'en';
document.documentElement.lang = lang;

function t(text, vars) {
  const found = DICT[lang]?.[text] ?? text.replace(/ \(short\)$/, '');
  return vars ? found.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : found;
}

function setLang(next) {
  lang = next;
  localStorage.setItem(LANG_KEY, next);
  document.documentElement.lang = next;
}

// A small switch; `onChange` should redraw the screen.
function langSwitch(onChange) {
  const el = document.createElement('div');
  el.className = 'lang';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', t('Language'));
  Object.keys(LANGS).forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = k.toUpperCase();
    b.setAttribute('aria-label', LANGS[k]);
    b.setAttribute('aria-pressed', String(k === lang));
    b.addEventListener('click', () => { if (k !== lang) { setLang(k); onChange(); } });
    el.appendChild(b);
  });
  return el;
}

PN.t = t;
PN.getLang = () => lang;
PN.langSwitch = langSwitch;
PN.FR = FR;

})(window.PN = window.PN || {});
