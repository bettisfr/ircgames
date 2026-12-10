# IRC Games

Piattaforma web per giochi multiplayer a turni. Il catalogo può includere scacchi, dama, Otello, Briscola, Tressette e Scopa, con modalità 1vs1 e 2vs2 secondo il gioco. Il frontend è pensato per GitHub Pages, all'indirizzo `https://<utente>.github.io/ircgames/`. La connessione IRC è gestita dall'app.

## Esperienza di gioco

- Si sceglie un gioco e poi **Crea** o **Partecipa**.
- **Crea** apre un tavolo con il primo posto già occupato. Se il gioco offre più modalità, chi crea sceglie quale usare.
- **Partecipa** elenca i tavoli aperti compatibili con il gioco scelto, con modalità, nome di chi ospita e posti occupati.
- La stanza d'attesa mostra posti, squadre e stato. Chi ospita può premere **Avvia** quando tutti i posti sono occupati. Se un posto si libera prima dell'avvio, il pulsante si disabilita.
- Chi coordina il tavolo conferma l'assegnazione dei posti. Se due persone chiedono l'ultimo posto, una sola riceve la conferma.

## Architettura da provare

- La piattaforma condivide catalogo, lobby, tavoli, posti, squadre, avvio e riconnessione fra tutti i giochi.
- Ogni gioco dichiara modalità e disposizione dei posti, valida e applica le azioni, produce la vista di ciascun giocatore e determina la fine della partita. L'interfaccia di gioco è specifica del titolo.
- Un canale IRC condiviso serve a trovare i tavoli. Ogni tavolo usa un canale IRC temporaneo. Il protocollo della piattaforma identifica il tavolo e numera gli aggiornamenti per riconoscere duplicati e disallineamenti.
- Il topic IRC può conservare un riepilogo pubblico del tavolo e, se rientra nei limiti del server, una fotografia di uno stato compatto come quello di Otello. La disponibilità dopo l'uscita di tutti dipende dalla rete. L'eventuale cronologia IRC è un'opzione da verificare.
- Per il prototipo il browser di chi ospita coordina il tavolo. La ripresa dopo una ricarica deve distinguere identità del giocatore e presenza IRC. Il subentro quando chi ospita abbandona è da progettare.
- Per giochi con informazioni nascoste, un bot mazziere è il candidato a custodire mazzo e mani, inviare a ciascuno la propria vista e pubblicare gli eventi visibili a tutti.

## Piano operativo

1. Verificare che una rete IRC consenta l'uso previsto, la creazione dei canali temporanei e l'accesso via `wss://` da GitHub Pages. Se serve un ponte WebSocket, ospitarlo a parte.
2. Provare la lobby con due browser e un tavolo di Tris (Tic-Tac-Toe) 1vs1, prima di implementare la griglia.
3. Verificare che il secondo browser trovi il tavolo, occupi il posto e che entrambi vedano `2/2`. Provare anche un'uscita prima dell'avvio, la ricarica con recupero del posto e la scomparsa del tavolo dalla lista dopo **Avvia**.
4. Completare il Tris e verificare mosse, turni, vittoria, pareggio e recupero della partita dopo una ricarica.
5. Aggiungere Otello per verificare che un secondo gioco riusi lobby e tavolo con le proprie regole e interfaccia.
6. Aggiungere Briscola 2vs2 per verificare quattro posti, squadre e mani private.

## Prototipo del Tris

La prova locale usa Ergo via WebSocket diretto. Per trovare i tavoli su questa rete dedicata, il frontend filtra i risultati di `LIST` e legge i topic, così la prima prova può usare un solo canale per tavolo. La lobby condivisa resta un'opzione per una rete con altri canali. Il topic conserva la griglia e chi partecipa la recupera da IRC dopo una ricarica. Configurazione e test sono nel [README](README.md).
