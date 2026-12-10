# IRC Games

Prototipo web del Tris 1vs1. Apri **Crea** in un browser e **Partecipa** in un secondo browser o in una finestra privata. Quando entrambi i posti sono occupati, chi ha creato il tavolo può premere **Avvia**.

## Prova locale

1. Avvia un server IRC con un listener WebSocket su `127.0.0.1:8765`. Per Ergo, imposta questa voce sotto `server.listeners` nella configurazione locale:

   ```yaml
   "127.0.0.1:8765":
       websocket: true
   ```

2. Dalla radice del progetto, esegui `python -m http.server 8000 --bind 127.0.0.1` e apri `http://127.0.0.1:8000/`.
3. Con Playwright e Chromium installati, esegui `python tests/tris_e2e.py`. Usa `IRCGAMES_TEST_URL` per un altro indirizzo e `IRCGAMES_CHROMIUM` per specificare il browser.

Il frontend è statico. Per un ambiente HTTPS, passa un endpoint IRC sicuro tramite `?irc=wss://…` e configura il server IRC perché accetti l'origine del sito.

## Come funziona il prototipo

**Partecipa** usa il comando IRC `LIST` e filtra i canali dei tavoli. Ogni canale conserva la griglia, i posti e la revisione nel topic. Il browser di chi ospita valida le mosse. Chi entra o si riconnette rilegge il topic.

Il test usa una rete IRC dedicata. L'identità dei giocatori usa nickname di sessione e il topic è scrivibile dai membri del tavolo per permettere all'organizzatore di riconnettersi. Per una rete condivisa occorre proteggere identità e scrittura del topic. La partita attende il ritorno di chi ospita se questo si scollega.
