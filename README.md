# Agenda di casa

Calendario familiare per tablet, smartphone e computer. Interfaccia statica pubblicata gratuitamente con GitHub Pages, con eventi privati su Google Calendar.

## Utilizzo

Apri il sito, premi **Collega Google**, accedi con il tuo account autorizzato e scegli il calendario condiviso **Famiglia**. Su iPhone aggiungi lo stesso account a Calendario Apple e usa Famiglia per gli appuntamenti condivisi.

Il codice non contiene eventi personali, note personali, password, token OAuth o client secret. L'ID client Google nel JavaScript è un identificativo pubblico. Le icone vengono determinate localmente dalle parole del titolo.

Gli eventi salvati su Google si aggiornano dal pulsante Aggiorna e con intervalli adattivi: circa 15 secondi durante l’uso, 45 quando inattiva, 90 nel salvaschermo. Il controllo si sospende in background. Le note locali e gli eventi locali restano nel browser di quel dispositivo. Bacheca condivisa e spesa usano un archivio privato Supabase, con accesso Google separato e modifiche offline in attesa. Non vengono migrati automaticamente dal precedente indirizzo.

## Pubblicazione gratuita

In Settings → Pages scegliere **Deploy from a branch**, ramo **main**, cartella **/(root)**. Il frontend è servito da GitHub Pages; il rinnovo automatico Google e bacheca/spesa usano il Supabase esistente sul piano Free. Per il rinnovo accedi allo spazio Famiglia e collega lo stesso account Google al calendario. Non sono necessari Actions a pagamento o un dominio acquistato.

Il client Google deve autorizzare l'origine HTTPS del sito, senza il percorso del repository. L'accesso resta limitato agli utenti di prova configurati in Google Cloud finché l'app è in modalità test. Il collegamento iPhone va verificato sui dispositivi reali.

Il piano Google Calendar API Standard non genera addebiti; i limiti possono interrompere temporaneamente le richieste. Non abilitare Scaled Tier o servizi Cloud a pagamento per questa app.
