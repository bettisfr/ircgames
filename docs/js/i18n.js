// Interface language: English or Italian. The choice is stored in the browser,
// like the theme; the default follows the browser's language. A text is a string
// with {placeholders} or a function of its parameters (for plurals and agreement).

const storageKey = "ircgames-language";
export const languages = { en: "English", it: "Italiano" };

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
// Italian writes "ad" before a word that starts with a: "tocca ad anna".
const to = name => `${/^a/i.test(name) ? "ad" : "a"} ${name}`;

const en = {
  "language.label": "Language",
  "theme.light": "Light theme",
  "theme.dark": "Dark theme",

  "catalog.title": "Game library",
  "catalog.experimental": "(experimental)",
  "catalog.intro": "Pick a game and invite a friend to the table.",
  "catalog.board": "Board games",
  "catalog.cards": "Card games",
  "catalog.play": "Play",
  "profile.nickname": "Nickname",
  "profile.placeholder": "Choose a name",
  "profile.save": "Save",
  "profile.invalid": "Use 3–16 letters, numbers or hyphens, starting with a letter.",
  "profile.saved": "Nickname saved for this tab.",

  "game.tris": "Tic-tac-toe",
  "game.connect-four": "Connect Four",
  "game.othello": "Othello",
  "game.checkers": "Italian checkers",
  "game.chess": "Chess",
  "game.go": "Go",
  "game.briscola": "Briscola",
  "game.tressette": "Tressette",
  "game.scopa": "Scopa",
  "game.scopone": "Scopone scientifico",

  "connection.connecting": "Connecting…",
  "connection.connected": "Connected",
  "connection.disconnected": "Disconnected",
  "connection.waiting": "Waiting to reconnect",
  "connection.invalid": "Invalid IRC address",
  "notice.throttled": "The IRC server is limiting new connections. Retrying in two minutes.",
  "notice.nicknameInUse": "This nickname is already in use.",
  "notice.nicknameUnavailable": "This nickname is unavailable.",
  "notice.hostDisconnected": "The host has disconnected.",
  "notice.tableExpired": "The table has expired.",

  "table.team": ({ team }) => `Team ${"AB"[team]}`,
  "table.joinTeam": "Join {team}",
  "table.joinTeamAt": "Join {team} at {host}’s table",
  "table.seatsOpen": ({ count }) => plural(count, "seat open", "seats open"),
  "table.noPlayersYet": "No players yet",
  "table.full": "Full",
  "table.create": "Create",
  "table.createMode": "Create {mode}",
  "table.join": "Join",
  "table.chooseNickname": "Choose another nickname",
  "table.enter": "Enter",
  "table.enterHostedBy": "Enter table hosted by {host}",
  "table.openTables": "Open tables",
  "table.finding": "Finding tables…",
  "table.noTables": "No open tables.",
  "table.refresh": "Refresh",
  "table.back": "Back",
  "table.players": "{mode} · {count}/{seats} players",
  "table.waitingRoom": "Waiting room",
  "table.seat": "Seat {number}",
  "table.startsAs": "Starts as {mark}",
  "table.starts": "Starts",
  "table.you": "{name} (you)",
  "table.openSeat": "Open seat",
  "table.readyToStart": "Ready to start.",
  "table.waitingForPlayers": "Waiting for players to join.",
  "table.waitingForHost": "Waiting for the host to start the game.",
  "table.tableFull": "The table is full.",
  "table.teamFull": "{team} is full. Choose another team.",
  "table.chooseTeam": "Choose a team.",
  "table.claimingSeat": "Claiming a seat…",
  "table.start": "Start",
  "table.switchTeam": "Switch to {team}",
  "table.teamIsFull": "{team} is full",
  "table.waitingForOpponent": "Waiting for opponent",
  "table.playAgain": "Play again",
  "table.rematchRequested": "Your opponent wants a rematch.",
  "table.joining": "Joining table…",
  "table.recovering": "Recovering the game…",
  "table.leave": "Leave table",
  "leave.title": "Leave this game?",
  "leave.description": "The match is still in progress.",
  "leave.stay": "Stay",

  "chat.title": "Table chat",
  "chat.message": "Message",
  "chat.messages": "Messages",
  "chat.placeholder": "Write a message",
  "chat.send": "Send",
  "chat.you": "You",
  "chat.tooLong": "This message is too long. Try a shorter message.",

  "color.white": "White",
  "color.black": "Black",
  "color.red": "Red",
  "color.yellow": "Yellow",
  "play.yourTurn": "Your turn ({mark})",
  "play.theirTurn": "{name}’s turn ({mark})",
  "play.youStart": "You start ({mark})",
  "play.theyStart": "{name} starts ({mark})",
  "play.wins": "{name} wins ({mark})",
  "play.draw": "Draw",
  "play.tie": "Draw",
  "play.lastMove": "Last move",
  "play.square": "Square {square}",
  "play.legalCapture": "Legal capture",
  "play.legalDestination": "Legal destination",

  "tris.wins": "{mark} wins",
  "tris.board": "Tic-tac-toe board",

  "connectFour.board": "Connect Four board",
  "connectFour.drop": "Drop in column {column}",
  "connectFour.column": "Top to bottom: {cells}",
  "connectFour.empty": "Empty",

  "othello.board": "Othello board",
  "othello.score": "Current score",
  "othello.youPassed": "You had no legal moves. Your turn was skipped.",
  "othello.theyPassed": "{name} ({mark}) had no legal moves and had to pass.",
  "othello.noMoves": "Neither player has a legal move.",

  "go.board": "Go board, {size} by {size}",
  "go.point": "Point {point}",
  "go.result": "{winner} wins · Black {black} – White {white}",
  "go.pass": "Pass",
  "go.onePass": "One pass. Another pass ends the game.",
  "go.territoryOf": "{color}’s territory",
  "go.breakdown": ({ color, stones, territory, komi, total }) =>
    `${color}: ${stones} stones + ${territory} territory${komi ? ` + ${komi} komi` : ""} = ${total}`,

  "chess.board": "Chessboard",
  "chess.youStart": "You start as White",
  "chess.theyStart": "{name} starts as White",
  "chess.check": "Check",
  "chess.promotion": "Pawn promotion",
  "chess.promote": "Promote pawn",
  "chess.promoteTo": "Promote to {piece}",
  "chess.claimDraw": "Claim draw",
  "chess.claimWithMove": "Claim draw with a move",
  "chess.cancelClaim": "Cancel draw claim",
  "chess.chooseClaimMove": "Choose a highlighted move to claim the draw.",
  "chess.cancel": "Cancel",
  "chess.piece.k": "king",
  "chess.piece.q": "queen",
  "chess.piece.r": "rook",
  "chess.piece.b": "bishop",
  "chess.piece.n": "knight",
  "chess.piece.p": "pawn",
  "chess.square": ({ square, color, piece }) => `${square}, ${color.toLowerCase()} ${piece}`,
  "chess.outcome.checkmate": "{winner} wins by checkmate",
  "chess.outcome.stalemate": "Draw by stalemate",
  "chess.outcome.insufficient": "Draw by insufficient material",
  "chess.outcome.threefold": "Draw by threefold repetition",
  "chess.outcome.fifty": "Draw by fifty-move rule",
  "chess.outcome.fivefold": "Draw by fivefold repetition",
  "chess.outcome.seventyFive": "Draw by the seventy-five-move rule",

  "checkers.board": "Italian checkers board",
  "checkers.captured": "Captured pieces",
  "checkers.capturedBy": "{color} captured",
  "checkers.piece": ({ color, king }) => `${color} ${king ? "king" : "man"}`,
  "checkers.continue": "Continue the capture.",
  "checkers.destination": "Choose a destination.",
  "checkers.captureRequired": "Capture required.",
  "checkers.moveCount": "Move count: {count}/40",
  "checkers.requestCount": "Request move count",
  "checkers.offerDraw": "Offer draw",
  "checkers.acceptDraw": "Accept draw",

  "cards.rank": ({ rank }) => ["Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Fante", "Cavallo", "Re"][rank - 1],
  "cards.card": "{rank} of {suit}",
  "cards.trickLeader": "Trick leader",
  "cards.youTakeTrick": "You take the trick",
  "cards.theyTakeTrick": "{name} takes the trick",
  "cards.youTakeCards": "You take the cards",
  "cards.theyTakeCards": "{name} takes the cards",
  "cards.wins": "{name} wins",
  "cards.dealComplete": "Deal complete",
  "cards.theirTurn": "{name}’s turn",
  "cards.yourTurn": "Your turn",
  "cards.count": ({ count }) => plural(count, "card", "cards"),
  "cards.totalScore": "Total score",
  "cards.stock": "Deal {number} · {stock} in stock",
  "cards.trump": "Trump suit",
  "cards.tableCards": "Table cards",
  "cards.currentTrick": "Current trick",
  "cards.capture": "Capture",
  "cards.chooseCapture": "Choose which cards to capture.",
  "cards.table": "Table",
  "cards.trick": "Trick",
  "cards.ledByYou": "Led by you",
  "cards.ledBy": "Led by {name}",
  "cards.youLead": "You lead",
  "cards.theyLead": "{name} leads",
  "cards.empty": "No cards on the table.",
  "cards.captured": "Captured cards",
  "cards.theyCaptured": "{name} captured",
  "cards.theyPlayed": "{name} played",
  "cards.lastTrick": "{name} took the last trick",
  "cards.revealed": "Revealed draws",
  "cards.hand": "Your hand",
  "cards.partnerHand": "Partner’s hand · {name}",
  "cards.breakdown": "{side} · Cards {cards} · Denari {coins} · Settebello {settebello} · Primiera {primiera} · Scope {sweeps}",
  "cards.finalBreakdown": "Final deal breakdown",
  "cards.target": "Target: {points} points",
  "cards.nextDeal": "Next deal",
  "cards.waitingForDeal": "Waiting for the host to deal.",
  "settings.label": "Settings",
  "profile.title": "Your name at the table",
  "profile.hint": "Other players see this name. Keep the suggested one or pick your own.",
  "chat.show": "Show",
  "chat.hide": "Hide",
  "chat.unread": ({ count }) => plural(count, "new message", "new messages"),
  "turn.title": "Your turn · {game}",
  "table.invite": "Copy invite link",
  "table.inviteCopied": "Link copied: send it to a friend.",
  "table.inviteManual": "Copy this link and send it to a friend:",
  "table.inviteHint": "Whoever opens the link sits straight down at this table.",
  "table.rules": "How to play",
  "table.name": "Table name",
  "table.defaultName": "{name}’s table",
  "table.hostedBy": "hosted by {host}",
  "table.openedNow": "opened just now",
  "table.openedMinutes": ({ count }) => `opened ${count} min ago`,
  "table.openedHours": ({ count }) => `opened ${count} h ago`,
  "rules.tris": "Take turns marking a square. Three in a row, column or diagonal wins.",
  "rules.connect-four": "Take turns dropping a disc into a column. Four in a row in any direction wins.",
  "rules.othello": "Place a disc so that it traps your opponent’s discs in a line: they flip to your colour. Most discs at the end wins.",
  "rules.checkers": "Italian rules: men move diagonally forward, capturing is compulsory and men cannot capture kings. Capture or block every enemy piece to win.",
  "rules.chess": "Standard rules: checkmate the opposing king. White moves first.",
  "rules.go": "Place stones to surround territory; stones without liberties are captured. Two passes in a row end the game, and area scoring decides.",
  "rules.briscola": "Three cards each; the trump suit beats the others. Take tricks to collect points: 61 of 120 wins.",
  "rules.tressette": "Follow suit when you can; the highest card of the suit led takes the trick. The first to 21 points wins.",
  "rules.scopa": "Capture a table card of the same value as yours, or cards that add up to it. Clearing the table is a scopa. The first to 11 points wins.",
  "rules.scopone": "Scopa in teams of two, with every card dealt at the start. The first team to 11 points wins.",
  "chess.captures": "{color}’s captures",
  "chess.coordinates": "Board coordinates",
  "cards.score": "Score",
  "cards.scoreTarget": "first to {points}",
};

const it = {
  "language.label": "Lingua",
  "theme.light": "Tema chiaro",
  "theme.dark": "Tema scuro",

  "catalog.title": "Raccolta di giochi",
  "catalog.experimental": "(sperimentale)",
  "catalog.intro": "Scegli un gioco e invita un amico al tavolo.",
  "catalog.board": "Giochi da tavolo",
  "catalog.cards": "Giochi di carte",
  "catalog.play": "Gioca",
  "profile.nickname": "Nickname",
  "profile.placeholder": "Scegli un nome",
  "profile.save": "Salva",
  "profile.invalid": "Usa da 3 a 16 lettere, numeri o trattini, iniziando con una lettera.",
  "profile.saved": "Nickname salvato per questa scheda.",

  "game.tris": "Tris",
  "game.connect-four": "Forza quattro",
  "game.othello": "Othello",
  "game.checkers": "Dama italiana",
  "game.chess": "Scacchi",
  "game.go": "Go",
  "game.briscola": "Briscola",
  "game.tressette": "Tressette",
  "game.scopa": "Scopa",
  "game.scopone": "Scopone scientifico",

  "connection.connecting": "Connessione…",
  "connection.connected": "Connesso",
  "connection.disconnected": "Disconnesso",
  "connection.waiting": "In attesa di riconnettersi",
  "connection.invalid": "Indirizzo IRC non valido",
  "notice.throttled": "Il server IRC sta limitando le nuove connessioni. Nuovo tentativo tra due minuti.",
  "notice.nicknameInUse": "Questo nickname è già in uso.",
  "notice.nicknameUnavailable": "Questo nickname non è disponibile.",
  "notice.hostDisconnected": "L’host si è disconnesso.",
  "notice.tableExpired": "Il tavolo è scaduto.",

  "table.team": ({ team }) => `Squadra ${"AB"[team]}`,
  "table.joinTeam": "Entra nella {team}",
  "table.joinTeamAt": "Entra nella {team} al tavolo di {host}",
  "table.seatsOpen": ({ count }) => `${count} ${count === 1 ? "posto libero" : "posti liberi"}`,
  "table.noPlayersYet": "Ancora nessun giocatore",
  "table.full": "Al completo",
  "table.create": "Crea",
  "table.createMode": "Crea {mode}",
  "table.join": "Unisciti",
  "table.chooseNickname": "Scegli un altro nickname",
  "table.enter": "Entra",
  "table.enterHostedBy": "Entra nel tavolo di {host}",
  "table.openTables": "Tavoli aperti",
  "table.finding": "Ricerca dei tavoli…",
  "table.noTables": "Nessun tavolo aperto.",
  "table.refresh": "Aggiorna",
  "table.back": "Indietro",
  "table.players": "{mode} · {count}/{seats} giocatori",
  "table.waitingRoom": "Sala d’attesa",
  "table.seat": "Posto {number}",
  "table.startsAs": "Inizia con il {mark}",
  "table.starts": "Inizia",
  "table.you": "{name} (tu)",
  "table.openSeat": "Posto libero",
  "table.readyToStart": "Pronti per iniziare.",
  "table.waitingForPlayers": "In attesa che arrivino i giocatori.",
  "table.waitingForHost": "In attesa che l’host avvii la partita.",
  "table.tableFull": "Il tavolo è al completo.",
  "table.teamFull": "La {team} è al completo. Scegli l’altra squadra.",
  "table.chooseTeam": "Scegli una squadra.",
  "table.claimingSeat": "Richiesta del posto…",
  "table.start": "Inizia",
  "table.switchTeam": "Passa alla {team}",
  "table.teamIsFull": "La {team} è al completo",
  "table.waitingForOpponent": "In attesa dell’avversario",
  "table.playAgain": "Gioca ancora",
  "table.rematchRequested": "Il tuo avversario vuole la rivincita.",
  "table.joining": "Ingresso al tavolo…",
  "table.recovering": "Recupero della partita…",
  "table.leave": "Lascia il tavolo",
  "leave.title": "Vuoi lasciare la partita?",
  "leave.description": "La partita è ancora in corso.",
  "leave.stay": "Resta",

  "chat.title": "Chat del tavolo",
  "chat.message": "Messaggio",
  "chat.messages": "Messaggi",
  "chat.placeholder": "Scrivi un messaggio",
  "chat.send": "Invia",
  "chat.you": "Tu",
  "chat.tooLong": "Il messaggio è troppo lungo. Prova ad accorciarlo.",

  "color.white": "Bianco",
  "color.black": "Nero",
  "color.red": "Rosso",
  "color.yellow": "Giallo",
  "play.yourTurn": "Tocca a te ({mark})",
  "play.theirTurn": ({ name, mark }) => `Tocca ${to(name)} (${mark})`,
  "play.youStart": "Inizi tu ({mark})",
  "play.theyStart": "Inizia {name} ({mark})",
  "play.wins": "Vince {name} ({mark})",
  "play.draw": "Patta",
  "play.tie": "Pareggio",
  "play.lastMove": "Ultima mossa",
  "play.square": "Casella {square}",
  "play.legalCapture": "Presa possibile",
  "play.legalDestination": "Destinazione possibile",

  "tris.wins": "Vince {mark}",
  "tris.board": "Griglia del tris",

  "connectFour.board": "Griglia di Forza quattro",
  "connectFour.drop": "Inserisci nella colonna {column}",
  "connectFour.column": "Dall’alto in basso: {cells}",
  "connectFour.empty": "Vuoto",

  "othello.board": "Scacchiera di Othello",
  "othello.score": "Punteggio attuale",
  "othello.youPassed": "Non avevi mosse valide: hai saltato il turno.",
  "othello.theyPassed": "{name} ({mark}) non aveva mosse valide e ha dovuto passare.",
  "othello.noMoves": "Nessuno dei due giocatori ha mosse valide.",

  "go.board": "Goban {size} per {size}",
  "go.point": "Punto {point}",
  "go.result": "Vince il {winner} · Nero {black} – Bianco {white}",
  "go.pass": "Passa",
  "go.onePass": "Un passaggio. Un altro passaggio conclude la partita.",
  "go.territoryOf": "territorio del {color}",
  "go.breakdown": ({ color, stones, territory, komi, total }) =>
    `${color}: ${stones} pietre + ${territory} di territorio${komi ? ` + ${komi} di komi` : ""} = ${total}`,

  "chess.board": "Scacchiera",
  "chess.youStart": "Inizi tu con il Bianco",
  "chess.theyStart": "Inizia {name} con il Bianco",
  "chess.check": "Scacco",
  "chess.promotion": "Promozione del pedone",
  "chess.promote": "Promuovi il pedone",
  "chess.promoteTo": "Promuovi a {piece}",
  "chess.claimDraw": "Richiedi la patta",
  "chess.claimWithMove": "Richiedi la patta con una mossa",
  "chess.cancelClaim": "Annulla la richiesta di patta",
  "chess.chooseClaimMove": "Scegli una mossa evidenziata per richiedere la patta.",
  "chess.cancel": "Annulla",
  "chess.piece.k": "re",
  "chess.piece.q": "donna",
  "chess.piece.r": "torre",
  "chess.piece.b": "alfiere",
  "chess.piece.n": "cavallo",
  "chess.piece.p": "pedone",
  "chess.square": ({ square, white, piece, type }) => {
    const feminine = type === "q" || type === "r";
    return `${square}, ${piece} ${white ? (feminine ? "bianca" : "bianco") : (feminine ? "nera" : "nero")}`;
  },
  "chess.outcome.checkmate": "Vince il {winner} per scacco matto",
  "chess.outcome.stalemate": "Patta per stallo",
  "chess.outcome.insufficient": "Patta per materiale insufficiente",
  "chess.outcome.threefold": "Patta per triplice ripetizione",
  "chess.outcome.fifty": "Patta per la regola delle cinquanta mosse",
  "chess.outcome.fivefold": "Patta per quintuplice ripetizione",
  "chess.outcome.seventyFive": "Patta per la regola delle settantacinque mosse",

  "checkers.board": "Damiera",
  "checkers.captured": "Pezzi catturati",
  "checkers.capturedBy": "Catturati dal {color}",
  "checkers.piece": ({ white, king }) => `${king ? "dama" : "pedina"} ${white ? "bianca" : "nera"}`,
  "checkers.continue": "Continua la presa.",
  "checkers.destination": "Scegli una destinazione.",
  "checkers.captureRequired": "La presa è obbligatoria.",
  "checkers.moveCount": "Conteggio mosse: {count}/40",
  "checkers.requestCount": "Chiedi il conteggio",
  "checkers.offerDraw": "Proponi la patta",
  "checkers.acceptDraw": "Accetta la patta",

  "cards.rank": ({ rank }) => ["Asso", "Due", "Tre", "Quattro", "Cinque", "Sei", "Sette", "Fante", "Cavallo", "Re"][rank - 1],
  "cards.card": ({ rank, suit }) => `${rank} di ${suit.toLowerCase()}`,
  "cards.trickLeader": "Primo di mano",
  "cards.youTakeTrick": "Prendi tu la presa",
  "cards.theyTakeTrick": "{name} prende la presa",
  "cards.youTakeCards": "Prendi tu le carte",
  "cards.theyTakeCards": "{name} prende le carte",
  "cards.wins": "Vince {name}",
  "cards.dealComplete": "Smazzata conclusa",
  "cards.theirTurn": ({ name }) => `Tocca ${to(name)}`,
  "cards.yourTurn": "Tocca a te",
  "cards.count": ({ count }) => `${count} ${count === 1 ? "carta" : "carte"}`,
  "cards.totalScore": "Punteggio totale",
  "cards.stock": "Smazzata {number} · {stock} nel mazzo",
  "cards.trump": "Briscola",
  "cards.tableCards": "Carte in tavola",
  "cards.currentTrick": "Presa in corso",
  "cards.capture": "Prendi",
  "cards.chooseCapture": "Scegli quali carte prendere.",
  "cards.table": "Tavola",
  "cards.trick": "Presa",
  "cards.ledByYou": "Hai aperto tu",
  "cards.ledBy": "Ha aperto {name}",
  "cards.youLead": "Apri tu",
  "cards.theyLead": "Apre {name}",
  "cards.empty": "Nessuna carta in tavola.",
  "cards.captured": "Carte prese",
  "cards.theyCaptured": "{name} ha preso",
  "cards.theyPlayed": "{name} ha giocato",
  "cards.lastTrick": "{name} ha preso l’ultima presa",
  "cards.revealed": "Carte pescate scoperte",
  "cards.hand": "Le tue carte",
  "cards.partnerHand": "Carte del compagno · {name}",
  "cards.breakdown": "{side} · Carte {cards} · Denari {coins} · Settebello {settebello} · Primiera {primiera} · Scope {sweeps}",
  "cards.finalBreakdown": "Dettaglio dell’ultima smazzata",
  "cards.target": "Obiettivo: {points} punti",
  "cards.nextDeal": "Prossima smazzata",
  "cards.waitingForDeal": "In attesa che l’host distribuisca le carte.",
  "settings.label": "Impostazioni",
  "profile.title": "Il tuo nome al tavolo",
  "profile.hint": "Gli altri giocatori vedono questo nome. Tieni quello proposto o scegline uno tuo.",
  "chat.show": "Mostra",
  "chat.hide": "Nascondi",
  "chat.unread": ({ count }) => plural(count, "nuovo messaggio", "nuovi messaggi"),
  "turn.title": "Tocca a te · {game}",
  "table.invite": "Copia link d’invito",
  "table.inviteCopied": "Link copiato: mandalo a un amico.",
  "table.inviteManual": "Copia questo link e mandalo a un amico:",
  "table.inviteHint": "Chi apre il link si siede direttamente a questo tavolo.",
  "table.rules": "Come si gioca",
  "table.name": "Nome del tavolo",
  "table.defaultName": "Tavolo di {name}",
  "table.hostedBy": "creato da {host}",
  "table.openedNow": "aperto ora",
  "table.openedMinutes": ({ count }) => `aperto ${count} min fa`,
  "table.openedHours": ({ count }) => `aperto ${count} h fa`,
  "rules.tris": "A turno segnate una casella: vince chi allinea tre simboli in riga, colonna o diagonale.",
  "rules.connect-four": "A turno fate cadere un disco in una colonna: vince chi ne allinea quattro in qualsiasi direzione.",
  "rules.othello": "Posa un disco in modo da chiudere in linea quelli avversari, che passano al tuo colore. Vince chi ha più dischi alla fine.",
  "rules.checkers": "Regole italiane: le pedine avanzano in diagonale, la presa è obbligatoria e le pedine non mangiano la dama. Vince chi cattura o blocca tutti i pezzi avversari.",
  "rules.chess": "Regole standard: vince chi dà scacco matto al re avversario. Muove per primo il Bianco.",
  "rules.go": "Posa le pietre per circondare territorio; le pietre senza libertà vengono catturate. Due passaggi di fila chiudono la partita e conta l’area.",
  "rules.briscola": "Tre carte a testa; la briscola batte gli altri semi. Con le prese si fanno punti: ne servono 61 su 120.",
  "rules.tressette": "Si risponde al seme quando si può; prende la carta più alta del seme di uscita. Vince chi arriva per primo a 21 punti.",
  "rules.scopa": "Prendi dal tavolo la carta di pari valore o più carte che lo sommano. Se svuoti il tavolo fai scopa. Vince chi arriva per primo a 11 punti.",
  "rules.scopone": "La scopa a coppie, con tutte le carte distribuite all’inizio. Vince la prima coppia che arriva a 11 punti.",
  "chess.captures": "Prese del {color}",
  "chess.coordinates": "Coordinate della scacchiera",
  "cards.score": "Punteggio",
  "cards.scoreTarget": "si vince a {points}",
};

const dictionaries = { en, it };

function readStored() {
  try {
    return globalThis.localStorage?.getItem(storageKey);
  } catch {
    return null;
  }
}

function detect() {
  const stored = readStored();
  if (Object.hasOwn(dictionaries, stored)) return stored;
  return /^it\b/i.test(globalThis.navigator?.language ?? "") ? "it" : "en";
}

let current = detect();
const listeners = new Set();

export function language() {
  return current;
}

export function t(key, params = {}) {
  const text = dictionaries[current][key] ?? en[key];
  if (text === undefined) return key;
  if (typeof text === "function") return text(params);
  return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(params, name) ? String(params[name]) : match);
}

export function setLanguage(next, { store = true } = {}) {
  if (!Object.hasOwn(dictionaries, next) || next === current) return;
  current = next;
  if (store) {
    try {
      globalThis.localStorage?.setItem(storageKey, next);
    } catch {
      // Private modes can refuse storage; the choice then lasts for this page.
    }
  }
  if (globalThis.document) document.documentElement.lang = next;
  for (const listener of listeners) listener(next);
}

export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Static text in the HTML: data-i18n sets the text, data-i18n-placeholder and
// data-i18n-label set the placeholder and the aria-label.
export function translatePage(root = document) {
  document.documentElement.lang = current;
  for (const node of root.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll("[data-i18n-placeholder]")) node.placeholder = t(node.dataset.i18nPlaceholder);
  for (const node of root.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t(node.dataset.i18nLabel));
}

export const testing = { dictionaries };

// Keeps tabs of the same browser in step, as the theme does.
if (globalThis.addEventListener && globalThis.document) {
  addEventListener("storage", event => {
    if (event.key === storageKey && Object.hasOwn(dictionaries, event.newValue)) setLanguage(event.newValue, { store: false });
  });
}
