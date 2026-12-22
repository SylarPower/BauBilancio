# bauBilancio

Bilancio personale multi-conto, movimenti e categorie. React + TypeScript + Vite, PWA statica su GitHub Pages. Nessuna sezione patrimonio, investimenti o previdenza.

## Funzioni
- Conti separati per valuta; saldo iniziale facoltativo **di fine giornata**. Solo movimenti successivi alla data iniziale cambiano il saldo calcolato. Senza iniziale il saldo è sconosciuto, non zero.
- Inserimento/modifica/eliminazione manuali, trasferimenti accoppiati nella stessa valuta, rimborsi come spese negative.
- Importazione **solo Excel Fideuram `.xlsx`**, elaborazione locale senza conservare il file. Anteprima, deduplicazione, conflitti con scelte individuali o massive (anche sui selezionati), sostituzione del solo conto nominato e confermato. Una sostituzione che coinvolga trasferimenti collegati viene bloccata per non alterare indirettamente altri conti.
- L’estratto non contiene un ID bancario stabile: identità composta dai campi originali. Cambiamenti bancari di data/importo/descrizione non sono abbinabili con certezza; nessuna riconciliazione bancaria automatica.
- Categorie estendibili e regole per descrizione/conto. Correzioni manuali prioritarie; storico solo dopo anteprima e conferma. Nuovi import: positivo → Entrata, negativo → Uscita; il testo bonifico/ricarica non esclude dai totali. Zero → Da verificare. Trasferimenti espliciti, regole deliberate e correzioni manuali restano prioritari. Regole in contrasto lasciano la categoria da assegnare, senza perdere la direzione per segno.
- Grafici per categoria e andamento mensile, filtri, confronto con mese precedente completo/parziale. Nessuna conversione valutaria. Trasferimenti esclusi da entrate/spese.
- Esportazione **Excel Fideuram `.xlsx`** dalla lista filtrata in Movimenti, accanto a Importa: stesso formato a 8 colonne dell’importazione, per reimportare i movimenti in un’altra app con import Fideuram (vedi sezione dedicata in fondo). L’export JSON completo del profilo resta invariato.
- Chiaro/AMOLED, modalità importi nascosti, esportazione JSON dal profilo.

## Firebase, non Supabase

Unico progetto: **baupatrimonio-b99c3**, piano **Spark**, senza Blaze. Restano gli stessi account Email/Password. Auth e dati di altre app/progetti non vanno eliminati. Guida tecnica: [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

L’app salva il payload privato in `vaults/{uid}` con revisione e precondizione atomica; autorizzazioni owner-only/email verificata. Sessione attiva in memoria; per mantenere l’accesso al refresh vengono conservati in sessionStorage esclusivamente UID e refresh token della scheda. Nessuna password, access token o dato finanziario persistito; niente credenziali in localStorage. Logout rimuove la credenziale di scheda, ripristino con rinnovo e verifica proprietario/email prima della lettura. Il service worker conserva solo risorse statiche. Rilettura necessaria in caso di conflitto. Firestore ha quote gratuite e limite documento: niente promessa di archivio illimitato. Non sono usate Functions, Storage, Analytics o API bancarie.

### Azzeramento finanziario (non ancora eseguito in produzione)

Al login con archivio precedente compare una barriera esplicita. **Nessuna cancellazione automatica.** “Svuota vecchio archivio finanziario” → scrivere `ELIMINA` → confermare. Il client sovrascrive soltanto `vaults/{uid}` dell’account autenticato con il nuovo bilancio vuoto e lo rilegge; conserva l’account Auth. Lo stesso comando è nel profilo.

Questo non cancella vault di altri UID, copie esportate o eventuali backup gestiti dal provider. Per più account legacy ripetere con ciascun account; non eliminare il progetto Firebase né documenti di altri prodotti. La cancellazione autorizzata non è stata eseguita dall’agente remoto.

## Checklist pubblicazione — senza Node per l’utente

1. Revisionare PR #9 e fare merge **solo quando desiderato**: la sessione non effettua il merge.
2. In GitHub → repository → Settings → General, rinominare **BauPatrimonio** in **BauBilancio**. Non rinominare/eliminare il progetto Firebase e non toccare altri repository. Il nome della branch Arena non è il nome del sito e non serve cambiarlo.
3. Settings → Pages: Deploy from a branch, `main`, cartella `/docs`. La build pronta inclusa nel PR usa `/BauBilancio/`. Attendere il deploy; URL previsto **https://sylarpower.github.io/BauBilancio/** (non ancora pubblicato da questa sessione).
4. Firebase → Authentication → Settings → domini: mantenere `sylarpower.github.io`. Il client imposta il ritorno al nuovo URL; se i modelli email hanno un gestore personalizzato con il vecchio percorso, aggiornarlo. Con gestore Firebase predefinito non serve cambiarlo. Non eliminare gli utenti.
5. Confrontare le regole Firestore pubblicate con `firestore.rules`, senza modificarle su altri progetti. Test automatici con Firebase simulato non certificano la configurazione remota né la consegna delle email.
6. Accedere con l’account esistente, eseguire l’azzeramento esplicito descritto sopra, verificare archivio vuoto. Poi creare conti/saldi iniziali e importare Excel. Verificare salvataggio e rilettura da un secondo dispositivo.
7. Se già installata la vecchia PWA, rimuoverla e installare **bauBilancio** dal nuovo indirizzo. La vecchia installazione non viene convertita automaticamente nel nuovo percorso.

Guida utente inclusa: [public/GUIDA.html](public/GUIDA.html).

## Sviluppo e verifiche (agente/manutentore)

`npm ci`, `npm test`, `npm run build`. Test browser: `BAU_TEST_PRODUCTION=1 BAU_USE_PACKAGED_CHROMIUM=1 npm run test:e2e` (Chromium disponibile richiesto). Suite attiva in `tests/bilancio`; `tests/browser` conserva vecchi flussi non pertinenti alla nuova UI e non viene eseguita. `npm run test:db` richiede Firestore Emulator; non contatta la produzione. `npm run prepare:pages` rigenera `/docs` al nuovo percorso. Non caricare estratti privati o credenziali nel repository.

### Revisione finale layout e rilascio

Verifica aggiuntiva: 97 test unitari, 32 test browser su build di produzione (inclusi rimborsi, numeri grafici, percentuali anello, confronti completi/parziali, spaziature annidate, testi lunghi e cache offline), più uno smoke test separato sul percorso esatto Pages. Nessuna vulnerabilità rilevata da `npm audit --omit=dev`. Layout controllato da 320 a 1440 px, tema chiaro e AMOLED; non equivale a certificazione di tutti i browser/dispositivi né del backend Firebase reale.

Ripetere lo smoke test del pacchetto pubblicabile dopo `npm run prepare:pages` con:

```sh
BAU_BASE_PATH=/BauBilancio/ BAU_PAGES_SMOKE=1 BAU_TEST_PRODUCTION=1 BAU_USE_PACKAGED_CHROMIUM=1 npm run test:e2e -- tests/bilancio/pages.spec.ts
```

### Rifinitura identità e interazioni

Logo vettoriale e icone PNG coerenti (favicon, Apple Touch, PWA); nessun ingresso demo nell’app. Filtri chiusi inizialmente con conteggio filtri attivi e valuta sempre visibili. Modifica tramite matita con nome accessibile e area di tocco 44×44 px, senza una riga dedicata. Paginazione solo con più pagine. La suite aggiornata passa 97 test unitari e 40 test browser, più lo smoke test Pages separato. I dati sintetici sono usati dai test tramite Firebase simulato, non da un accesso demo nell’interfaccia.

### Verifica movimenti e importi

Registro con contatore Da verificare per valuta, scorciatoia che rimuove gli altri filtri, etichette sulle righe e selezione multipla (singole righe o pagina, massimo 40 per pagina). Anteprima e conferma per tipo/categoria, nessuna modifica massiva a importi, date o conti; tipo protetto per trasferimenti collegati. Selezione azzerata al cambio filtri o al salvataggio. Filtri importo minimo/massimo inclusivi e con segno, con Decimal e validazione, anche per grafici e confronto mensile. Verifica aggiornata: 97 test unitari, 44 browser più smoke Pages separato. Firebase resta simulato nei test.

### Categorie e segni

Categorie standard separate Affitto, Mutuo, Casa e manutenzione, Affitti percepiti. Guida contestuale e accorpamento storico con anteprima e conferma: movimenti e regole aggiornati senza cambiare dati originali banca, date, tipi o importi. Le categorie bancarie non sono unificate silenziosamente; le categorie standard restano selezionabili anche vuote. Spesa positiva = rimborso, entrata negativa = storno: spiegazioni nel modulo, etichette nel registro e conferma per cambio rapido del tipo, senza inversioni di segno.

### Ordinamento, bozze e grafico generale

Ordinamento globale prima della paginazione (data, importo Decimal, descrizione, categoria, conto). Tipo/categoria, anche da modifica massiva, finiscono in una bozza in memoria condivisa tra pagine: un unico Salva modifiche flottante esegue la scrittura revisionata; annullamento esplicito, avviso di uscita, bozza mantenuta su errore, conferma prima di scartarla con rilettura. Altre scritture richiedono prima salvataggio o annullamento della bozza. I moduli di inserimento/modifica completa mantengono il proprio Salva esplicito. Grafico generale in evidenza mensile di default (anche annuale/giornaliero), con flussi netti e rispetto di valuta, filtri, privacy, rimborsi e dati assenti. Le azioni dei moduli hanno spaziature verificate a 320/390/1440 px.

### Tipi e categorie unificati

Nell’interfaccia i tipi selezionabili sono Entrata, Uscita, Da verificare. I trasferimenti si indicano con la categoria Trasferimenti: restano nei saldi, esclusi dai totali e grafici. I vecchi tipi tecnici transfer sono compatibili e presentati nella stessa categoria, con direzione Entrata/Uscita. Le coppie collegate conservano categoria e integrità. Alias condivisi per menu/filtri/grafici e nuovi import: Viaggi e vacanze → Viaggi, Tempo libero e varie → Tempo libero, Casa → Casa e manutenzione; mai cancellati i metadati originali banca, mai dedotte equivalenze arbitrarie per categorie sconosciute.

### Accesso al refresh e Bilancio semplificato

Periodo iniziale: mese corrente fino a oggi, confronto con gli stessi giorni del mese precedente (intervallo limitato alla durata del mese). Scelte mese precedente, ultimi 30 giorni, date personalizzate; confronto precedente o arbitrario, oppure disattivato. Mesi completi confrontati con mese completo; ultime 30 giornate con le 30 precedenti, personalizzati con uguale durata. Variazioni in importo e percentuale (non disponibile con base zero), dati assenti non equiparati a zero. Filtri avanzati separati dal selettore periodo, senza duplicare date. Testi utente e guida senza nomi del backend o dettagli infrastrutturali.

L’accesso è mantenuto al refresh nella stessa scheda; non è un’opzione permanente per tutti i browser/dispositivi. Con storage bloccato il login funziona senza ripristino. Errori temporanei conservano la credenziale per riprovare, revoca o UID incoerente la rimuovono. Al ripristino nessuna creazione automatica di archivio assente; nessun dato finanziario offline. Una bozza non salvata resta solo in memoria e non sopravvive al refresh: avviso di uscita invariato.

### Pulizia categorie e grafici (novembre 2026)
Alias condivisi anche per Tempo libero varie → Tempo libero e Stipendio e pensione / Stipendi e pensione → Stipendi e pensioni. Le categorie sconosciute non sono fuse arbitrariamente. Dati bancari originali conservati. Bilancio mostra segni espliciti nei totali e nei grafici, uscite sotto lo zero e anello categorie con totale/quote. Nessun pannello “Come leggere il grafico”. La privacy nasconde importi, proporzioni e percentuali del confronto.

L’azzeramento richiede ancora l’azione autenticata nel Profilo e la parola ELIMINA: svuota solo l’archivio finanziario corrente e lo rilegge per verifica. Nessuna cancellazione amministrativa online è stata eseguita dall’agente; i test automatizzati simulano il servizio e non certificano il backend reale.

### Identità BauSalvadanaio e movimento
Logo scelto ricostruito in SVG scalabile, con orecchio leggermente accorciato; unica sorgente `public/icon.svg` per intestazione, favicon, PWA e Apple. Master ed export PNG 2048 in `design/brand/`. Rigenerare con `npm run build:icons`. Transizioni ispirate al CSS di BauSplit consultato in sola lettura, rispettando `prefers-reduced-motion`. Verifica: 112 test unitari, 59 browser e smoke Pages separato; servizio dati simulato nei browser, nessuna verifica reale del backend o cancellazione online.

### Catalogo approvato e Bilancio data-first
Catalogo sostituito con 24 voci: 16 uscite, 4 entrate, 2 trasversali e 2 di servizio. Trasporti/Auto/Trasporti, noleggi, taxi e parcheggi → Mobilità. Bollette e connessioni, Salute e cura personale, Viaggi e vacanze, Regali e donazioni sono i nomi canonici. Eliminati Shopping, Famiglia, Abbonamenti, Rimborsi, Altro e la categoria mista Imposte e commissioni: nessuna attribuzione arbitraria, rimangono da categorizzare.

Il marcatore `categoryCatalogVersion: 2` applica una sola volta il catalogo approvato agli archivi Bilancio precedenti: rimuove le vecchie categorie personalizzate, normalizza le classificazioni e le regole note, scarta regole dalla categoria ambigua. Conserva movimenti, importi, date, saldi, origini, direzioni manuali (rimborsi inclusi), trasferimenti e metadati bancari. Non genera scritture all’accesso: l’archivio aggiornato viene persistito alla successiva azione esplicita di salvataggio/import. Le categorie create esplicitamente dopo la migrazione restano supportate. Nessuna operazione amministrativa sui dati reali.

Le etichette bancarie non popolano più i menu; solo catalogo e categorie create esplicitamente. Nuove etichette sconosciute → Da categorizzare, senza perdere il tipo Entrata/Uscita dal segno. Non occorre cancellare i conti o i saldi per sostituire i movimenti.

Bilancio mostra subito i totali con variazioni percentuali interne, dati mancanti e precedente zero distinti. Nessuna card di confronto separata. Periodo, confronto e filtri chiusi in un disclosure secondario. Hero compatto, segni centrati in cerchi fissi, grafico a singolo periodo più leggibile e testi ripetuti rimossi. Test: 114 unitari, 62 browser in esecuzione completa, smoke Pages separato; backend simulato, non certificazione di un backend reale.

### Tipi definitivi e mese precedente (aggiornamento)
Nell’interfaccia esistono solo Entrata e Uscita; Trasferimenti rimane una categoria con contabilizzazione dedicata. Rimosso il tipo Da verificare. Da categorizzare è solo una categoria: questi movimenti contribuiscono a entrate, uscite e grafici. Il filtro rapido, i conteggi e i badge usano tale categoria e non il tipo.

Gli archivi legacy con `movementKind: review` vengono normalizzati in memoria dal segno, assegnando Da categorizzare salvo trasferimenti espliciti. Nessuna scrittura al login: persistenza al successivo salvataggio esplicito. Le vecchie regole che assegnavano review vengono rimosse: non devono rigenerare tipi obsoleti. Lo schema accetta review soltanto per leggere i dati storici. Importi zero: direzione convenzionale Entrata, contributo zero, nessun tipo incerto. Correzioni manuali di rimborsi e storni conservate.

Bilancio si apre sul mese precedente completo e lo confronta con il mese completo ancora prima. Mese corrente e intervalli personalizzati restano selezionabili nel pannello chiuso. Verifica: 115 unitari e 62 browser in esecuzione completa; backend simulato. Nessuna modifica amministrativa ai dati reali.

### Selezione categorie nei grafici
La ripartizione mantiene tutte le categorie del periodo (e gli altri filtri), anche durante il dettaglio di una categoria. La selezione evidenzia la voce, filtra riepilogo/andamento/confronto e mostra il comando Tutte le categorie; un secondo clic sulla stessa voce annulla la selezione. Nessun salto né apertura automatica dei filtri. Regressioni verificate su 320 e 1440 px con tabella del grafico e ripristino dei totali; nessuna scrittura online. Ulteriore revisione dei nomi/accorpamenti categorie ancora in attesa di conferma.

### Catalogo sintetico confermato (versione 3)
19 voci alfabetiche, comprese le due di servizio. Interessi, dividendi e affitti ricevuti resta una categoria autonoma, non confluisce in Altre entrate. Affitto/Mutuo → Affitto o mutuo; Abbigliamento → Shopping; Altri acquisti e servizi/Assicurazioni → Altre uscite; Bollette e connessioni/Abbonamenti → Bollette e abbonamenti; Mobilità → Trasporti; Casa e manutenzione → Casa; Salute e cura personale → Salute; Viaggi e vacanze → Viaggi; imposte e commissioni → Tasse e commissioni. Regali ricevuti → Altre entrate, effettuati → Altre uscite, mantenendo i tipi manuali di rimborso.

Migrazione v2→v3 di categorie, regole e categorie personalizzate equivalenti: preserva dati finanziari e categorie personalizzate effettive. Nessuna scrittura all’accesso; persistenza su salvataggio esplicito. Schema retrocompatibile con v2. Test 117 unitari, suite browser completa con 63 pass e 1 asserzione di testo obsoleta aggiornata/rieseguita; smoke Pages separato. Servizio simulato nei browser, nessuna verifica reale del backend.

### Import Fideuram e apprendimento dalle correzioni
Alias aggiunti per etichette bancarie di alimentari, shopping, carburanti/pedaggi/trasporti, cellulare, salute clinica, casa, spettacoli, imposte, affitti e regali ricevuti. Prelievi → Altre uscite; Corsi e sport/Associazioni → Shopping secondo scelta utente. Cura della persona, tabaccai, addebiti generici, domiciliazioni non identificabili, rimborsi generici e disinvestimenti restano Da categorizzare.

Default descrittivi pubblici per marketplace, prenotazioni di viaggio, alimentari, BBVA/Revolut (Trasferimenti), vendite Subito (Altre entrate), rimborsi UNISALUTE (Salute, expense con importo positivo). Nessun beneficiario privato, mandato o movimento reale nei sorgenti o nelle fixture. Regole relative a nomi privati e fornitori vanno configurate nel solo archivio autenticato oppure apprese da una prima correzione manuale salvata. L’agente non ha popolato regole personali sul backend reale.

Le correzioni hanno `classificationUpdatedAt` (solo nell’archivio, non nello storage del browser). Fra i migliori precedenti riconosciuti dello stesso conto prevale l’ultima correzione; per vecchi precedenti senza timestamp si conserva il voto prudente. Le correzioni riconosciute prevalgono anche sulle regole generiche; parità o conflitti si astengono. Token generici di processori e identificativi con cifre non bastano per apprendere una categoria; PayPal con solo mandato non viene generalizzato. I tipi manuali di rimborso sono appresi solo a parità di segno. Nessuna riclassificazione automatica dei movimenti storici, nessuna scrittura prima del salvataggio esplicito. L’eliminazione dell’archivio finanziario elimina anche i precedenti usati per il riconoscimento.

Verifiche: 149 test unitari passati. Suite browser: 64 pass e un nuovo test fermato dalla conferma duplicati; aggiunta la conferma esplicita per le fixture sintetiche distinte, rieseguiti tutti i 4 casi import con successo (65 casi browser complessivamente verificati). Backend simulato, non verifica del servizio reale.

### Correzione sport/associazioni e filtro completo del Bilancio
Corsi e sport/Associazioni → Tempo libero, correggendo la precedente indicazione Shopping. Descrizioni esplicite di abbonamento → Bollette e abbonamenti; non si deduce un abbonamento dal solo esercente o importo ricorrente. Hi-tech e informatica → Shopping; marketplace confermati Shopping.

Il filtro di categoria ora si applica a tutti i dati del Bilancio, compresi ripartizione e totale anello. Reset flottante Tutte le categorie; periodo/valuta/conto e altri filtri restano invariati. Il dock condiviso impila reset e bozza senza sovrapposizioni; lo spazio a fondo pagina si adatta all’altezza delle barre. Reset disponibile anche con categoria priva di movimenti e nomi lunghi. Focus da tastiera restituito al titolo del riepilogo senza salto di scroll. Rimosse etichette assi duplicate nel grafico a singolo periodo per evitare collisioni.

Verifiche specifiche: filtro dati/ripartizione/confronto e reset su mobile/desktop light/AMOLED, geometria e permanenza in viewport del floating, coesistenza con bozza non salvata, categoria lunga priva di dati, nessuna scrittura online nel filtro. Screenshot sintetici esaminati; servizio dati simulato, nessuna verifica backend reale.

Verifica finale PR16 aggiornata: 150 test unitari e 69 test browser passati in esecuzione completa, più smoke Pages separato. Build e audit produzione passati. Dati e servizio backend simulati nei browser; nessuna verifica reale delle credenziali o del backend.

### Aggiornamento grafici Bilancio
La selezione filtra riepilogo, confronto e andamento, ma non la distribuzione in “Dove vanno i tuoi soldi”: tutte le categorie, percentuali e totale restano visibili; la fetta selezionata è più spessa e le altre attenuate. Nessun cerchietto +/- accanto a Entrate/Uscite. Il Quadro generale usa assi con intervalli arrotondati, griglia leggera, linea zero e date italiane. Le serie lunghe sono scorribili orizzontalmente senza comprimere le etichette; tabella accessibile e privacy restano disponibili.

### Dashboard e verifica chiamate Firebase
Navigazione Bilancio rinominata Dashboard (marchio bauBilancio invariato). Saldo sostituisce Differenza ed è evidenziato: rappresenta il risultato del periodo, non il patrimonio o saldo bancario. Grafico inizialmente per Giorno; periodo selezionato resta mese precedente completo.

Audit statico: login su archivio esistente = login Auth + lookup verifica email + una lettura documento; ripristino scheda = rinnovo token + lookup + lettura. Nessun polling, filtri e classificazioni in bozza senza rete. Salvataggio esplicito = un commit dell’intero archivio con precondizione updateTime e revisione, senza lettura preliminare; rinnovo token solo vicino alla scadenza, con promise condivisa. I payload identici all’ultimo letto/salvato vengono ora ignorati anche nella coda; nessun retry automatico delle scritture. Snapshot validati e limite 900.000 byte prima dell’invio. Limite architetturale invariato: l’intero JSON è una stringa in un documento, non aggiornamenti per singolo movimento; per archivi più grandi occorrerà una migrazione progettata separatamente.

Errori distinti per quota, sessione, formato e indisponibilità. Un rifiuto locale non invalida più la revisione pronta; dopo errore remoto si mantiene il blocco prudenziale (risposta persa potrebbe nascondere un commit riuscito). L’interfaccia mantiene la bozza ma rileggere richiede di scartarla: annotare prima le modifiche. Nessuna diagnosi certa dell’errore segnalato dall’utente senza messaggio originale/log. Nessun accesso a dati reali, quote o log Firebase in questa verifica; test REST simulati per conteggio richieste e comportamento di errore.

### Verifica finale feedback e flussi giornalieri
BauSplit consultato solo in lettura (stili toast): feedback discreto flottante, non banner statico in testa. Toast con live region, chiusura, timer 5,5 secondi e pausa hover/focus; errori globali persistenti nel dock con azione di recupero, errori dei modali restano contestuali. Stato online e bozza non scompaiono con il toast. Conferme distruttive esistenti rimangono esplicite; non sono sostituite da notifiche di successo.

Flussi giornalieri a colonne (non saldo cumulato); calendario regolare tra date registrate per gli ultimi 366 giorni, senza inferire assenza di operazioni. Grafico massimo 36 periodi, tabella con tutti i dati registrati. Serie fino a 7 periodi adattate al mobile senza scroll obbligato, serie lunghe scorribili; linee mantenute per mese/anno. Nessun confronto verificato con prodotti commerciali: scelta basata sulla distinzione tra quantità per intervallo e andamento cumulativo.

Invio differenziale NON implementato: il campo payload è una stringa e non consente updateMask su singoli movimenti. Richiede migrazione versionata e rilascio coordinato delle regole: documento metadati/revisione e movimenti per ID (o mappe partizionate), commit atomico dei soli ID modificati/eliminati e revisione precondizionata, lettura compatibile col vecchio formato, trasferimenti atomici, gestione import grandi a staging, prova su emulatore e strategia rollback. Non cambiare le regole live né migrare dati automaticamente durante login. Il risparmio principale sarebbe sul traffico; non garantisce meno scritture fatturate rispetto al documento unico.

### Aggiornamento v2 — invio differenziale implementato, rilascio bloccato dalle regole
Le note precedenti “invio differenziale non implementato” descrivono la fase precedente e sono superate da questo aggiornamento. `src/cloud-records.ts` codifica record separati per ID all’interno dello stesso documento, con manifest per metadati/ordine. Il primo salvataggio modificato di un archivio v1 migra atomicamente; i successivi usano updateMask per i soli record cambiati/eliminati più revisione, metadati solo se cambiano. Nessun invio all’accesso, nessun downgrade silenzioso, nessun retry automatico. Trasferimenti e import restano in un unico commit condizionato. Lettura v1/v2, mappe vuote wire e ID Unicode coperti. Resta il limite del documento unico: riduzione traffico, non riduzione del numero di scritture o letture Firestore.

**Non pubblicare senza aggiornare le regole e verificare staging/emulator.** Vedere `FIREBASE_SETUP.md` per sequenza obbligatoria e limiti del rollback. L’agente non dispone di autorizzazioni amministrative né emulator Java; nessuna regola live distribuita, nessuna migrazione di dati reali. Confronto documentale ufficiale Revolut/YNAB/Actual e decisioni UI in `design/REPORTS_REVIEW.md`.

### Rifiniture Dashboard e filtri durante la bozza
- Totali di Il periodo in breve: virgola e cifre decimali al 65% del font del totale, mantenendo segno, valuta, raggruppamenti e privacy. Formattazione Intl.formatToParts, nessun ricalcolo degli importi.
- Quadro generale: ResizeObserver sulla larghezza effettiva della card; tutti i periodi mostrati entrano nel grafico senza scroll orizzontale, colonne e numero di etichette adattivi. Restano limite esplicito di 36 periodi e tabella completa (la sola tabella può scorrere). Questa modifica supera le precedenti note sullo scroll del grafico.
- Mostra da categorizzare: floating Tutti i movimenti nello stesso dock di bozze/notifiche, anche se non rimangono righe. Reset categoria, altri filtri non alterati. review-banner solo quando il conteggio salvato nella valuta scelta è positivo: durante la bozza resta fino al salvataggio.
- Nel registro membership e ordinamento seguono lo snapshot salvato, mentre le righe mostrano i valori in bozza. Category/type/search e gli altri filtri non espellono le righe a metà lavoro; il salvataggio riapplica il filtro ai nuovi valori. Scarto bozza senza scritture. La Dashboard continua ad aggiornare le sue metriche sulla bozza.

Test aggiunti per dati giornalieri densi su 320/390/768/1440 px, font e privacy, categoria e ricerca durante bozza, salvataggio con filtro vuoto, reset flottante e sparizione banner. Test cloud simulati; nessun dato o regola Firebase reale modificato.

### Quattro metriche e gestione categorie/regole
La precedente metrica Saldo del periodo ora si chiama **Flusso di cassa** (entrate − uscite, soggetta ai filtri). La nuova metrica **Saldo** usa `periodAccountBalance`: tutti i movimenti del conto dopo il saldo iniziale di fine giornata e fino alla data finale, inclusi trasferimenti e operazioni antecedenti l’inizio del periodo. Nessuna categoria, ricerca, tipo o importo restringe il Saldo. Tutti i conti: somma nella sola valuta selezionata; se uno dei saldi iniziali è mancante o successivo alla data finale, Non disponibile anziché somma parziale. Nessun confronto percentuale fuorviante fra flusso e saldo. Privacy nasconde entrambi. Entrate/Uscite più compatte, coppia affiancata su mobile e metriche principali a larghezza piena.

Categorie: catalogo compatto con ricerca, Solo in uso, contatori movimenti/regole e standard/personalizzata; espansione tutte le voci; rimozione confermata solo di personalizzate senza riferimenti. Accorpamento con anteprima per categorie in uso. Regole: ricerca testo/categoria/conto, filtro ambito, modifica in-place con ID preservato, rimozione confermata senza riscrittura storico, blocco duplicati testo normalizzato+ambito e limite di 200 regole esplicitato. Storico sempre separato con anteprima e conferma, correzioni manuali e trasferimenti collegati protetti. Nessun backend o dato reale modificato.

### Categorie modificabili e presentazione (novembre 2026)
- Nome e descrizione modificabili anche per le categorie standard; ricerca su entrambi. `Store.categoryPresentation` conserva solo metadati di presentazione associati alle identità canoniche: nessuna riscrittura di movimenti, regole o classificazioni bancarie. Salvataggio v2: modifica del solo manifest, con validazione e round-trip testati. Duplicati normalizzati rifiutati.
- Catalogo ora di 18 voci: Istruzione → Da categorizzare, senza eliminare movimenti o dati finanziari. Altre uscite non proposta per Entrata, Altre entrate non proposta per Uscita; anche modifica massiva, modulo e regole rispettano il vincolo. Rimborsi: indicazione inline, nessuna conferma aggiuntiva per cambiare tipo.
- Date complete visualizzate e inseribili gg/mm/aa; calendario disponibile; storage e export ISO invariati. Aggregazioni mensili mm/aa, annuali anno. Input breve: 00–69 → 2000–2069, 70–99 → 1970–1999; supportato anche anno a quattro cifre.
- Riepilogo: Saldo su superficie inversa, Flusso di cassa delineato, Entrate/Uscite secondarie; decimali e valuta alla stessa dimensione secondaria, sulla stessa baseline. Formattazione locale it-IT conservata, senza copiare la posizione di £/$ dagli esempi inglesi. Riferimenti pubblici consultati: [Monzo, gerarchia e tipografia funzionale](https://monzo.com/blog/weve-had-a-little-makeover), [Wise Design](https://wise.design/). Non è una replica pixel-perfect né un controllo autenticato delle app commerciali.

Verifica di questa revisione: build TypeScript/Vite riuscita; 174 test unitari, suite browser di produzione 88 pass / 1 skip Pages; smoke Pages separato 1 pass sul prefisso `/BauBilancio/`; dopo l’ultima rifinitura di menu/anteprima, 29 test browser categorie/dashboard rieseguiti con successo. Verifica cloud con servizio simulato e round-trip del codec v2, non backend reale. Controllo visuale screenshot 320 e 1440 px.

### Rifiniture PR20
- Suggerimenti da regole/correzioni attivi di default per i nuovi movimenti, disattivabili. Il salvataggio conserva tipo/categoria scelti esplicitamente, anche con suggerimenti attivi (rimborsi e storni protetti).
- `online-workspace.editor-fields`: griglia a colonna singola con distanza 20 px tra gruppi, 8 px tra etichetta e campo; checkbox allineate e pulsanti separati senza margini duplicati. Verifica browser a 320/1440 px.
- Rimosso il fondino del master BauSalvadanaio, geometria invariata. SVG, favicon, PNG installabili ed export 2048 rigenerati trasparenti. Test del canale alpha sul master renderizzato.
Verifica rifiniture: 175 test unitari, 91 test browser produzione / 1 skip Pages e smoke Pages separato superato. Salvataggi verificati con servizio simulato, nessun dato reale modificato.

### Riconoscimenti aggiuntivi PR20
Trade Republic → Trasferimenti (sia accrediti sia addebiti); TooGoodToGo / Too Good To Go → Alimentari. Confronto senza distinzione maiuscole/minuscole, a parole intere. Restano le priorità di correzioni manuali e regole personali; nessuna riclassificazione forzata dello storico.

### Dashboard categorie e navigazione mensile (novembre 2026)
- Barre predefinite in “Dove vanno i tuoi soldi”, selettore Uscite/Entrate. Una categoria si espande in-place con tutti i movimenti pertinenti del periodo, ordinati per data; rimborsi e storni conservano il segno, giroconti esclusi. La distribuzione resta completa mentre riepilogo/andamento sono filtrati. Privacy nasconde importi e descrizioni del dettaglio.
- Calendario mese con frecce precedente/successivo, intervallo completo e confronto con mese completo precedente. Test febbraio bisestile e cambio anno.
- Selezione registro con sola checkbox accessibile, allineata a data/descrizione senza una riga aggiuntiva. Rimossa notifica ridondante “Classificazioni in bozza”; resta il dock Salva modifiche/Annulla bozza.
- Da categorizzare non assegnabile manualmente nei menu di modifica singola/massiva, regole e destinazione di accorpamento; resta stato automatico e filtro.
- Nuovi nomi predefiniti: Spesa, Stipendi, Sport e tempo libero, Giroconti, Auto e trasporti, Salute e cura personale, Abbonamenti, Affitti e mutui. Le chiavi canoniche dei dati restano stabili per riferimenti, import, regole ed export; i nomi personalizzati dall’utente restano rispettati. Alias per i nuovi nomi prevengono doppioni.
- Bollette/utenze riconoscibili → Casa. Abbonamenti ricorrenti separati. Nessuna spartizione arbitraria dello storico misto “Bollette e abbonamenti”; correzioni/manualità mantengono priorità. Cura della persona bancaria resta da classificare caso per caso, non viene automaticamente unita a Salute solo per la rinomina.
- `bb-form-grid`: gap verticale 20 px, orizzontale 16 px, etichette a margine zero e spaziatura interna 8 px; griglia a colonna singola su mobile.
Verifica: build TypeScript/Vite; 179 test unitari; suite browser produzione 94 pass / 1 skip Pages; smoke Pages separato 1 pass; ultime rifiniture rieseguite su 16 test categorie/dashboard. Screenshot dettaglio espanso controllati a 320 e 1440 px. Servizio cloud simulato, nessuna modifica ai dati reali.

### Modifica massiva flottante
Selezionando movimenti nel registro compare un pannello nel dock flottante condiviso, con contatore, tipo/categoria, Applica modifiche e Annulla selezione. Nessuna anteprima: Applica invia direttamente le sole righe selezionate, senza passaggio in bozza e senza secondo clic su Salva modifiche. Le modifiche inline non selezionate restano in bozza (mai salvate implicitamente). Cancellazione/filtri ripuliscono selezione e scelte; errori preservano selezione/valori, non mostrano successo e richiedono la consueta rilettura in caso di conflitto. Giroconti collegati e importi/date/conti protetti come prima. Dock limitato al viewport e scorribile se più pannelli sono presenti.
Verifica modifica massiva flottante: build riuscita; 179 test unitari; 97 test browser produzione / 1 skip Pages; smoke Pages separato superato. Test salvataggio singolo, annullamento senza scritture, errore senza successo, reload, giroconti collegati, bozze estranee preservate e viewport 320/1440. Backend simulato; nessun dato reale modificato.

### Insights descrittivi al posto de “Il quadro generale”
Dashboard non monta più OverviewChart; al suo posto Insights: categoria con più uscite nette e quota sulle categorie con netto positivo, mese migliore/peggiore per flusso di cassa (entrate meno uscite), quota residua sulle entrate nette, fino a tre uscite almeno 3 volte la mediana (minimo cinque addebiti). Importi Decimal, rimborsi/storni inclusi, giroconti esclusi, filtri attivi rispettati. Confronto mensile solo con almeno due mesi completi all’interno del range e con dati, nessuna interpolazione dei mesi mancanti; parità dichiarate. Nessuna affermazione di completezza bancaria, nessuna previsione né allerta antifrode. Privacy nasconde cifre/quote e descrizioni; nessuna scrittura al caricamento. Per confrontare più mesi usare il periodo personalizzato. Test browser del vecchio grafico aggiornati alla sua rimozione, mantenendo regressioni riepilogo/categorie/layout/privacy.
Verifica Insights: build TypeScript/Vite, 182 test unitari; suite browser produzione 99 pass / 1 skip Pages, smoke Pages separato superato. Screenshot mobile 320 e desktop generati, layout mobile controllato. Test backend simulato, nessuna modifica ai dati reali.

### Dettagli espandibili degli Insights
Ogni insight disponibile ha disclosure nativa inline, accessibile da tastiera. Categoria: uscite/rimborsi con segni originali; mesi: entrate/uscite/flusso, distribuzione categorie e movimenti, per tutti i mesi a pari merito; quota residua: formula, importi e movimenti del periodo; anomalie: categoria, soglia 3× mediana, rapporto individuale e descrizione. Nessuna navigazione o scrittura; filtri correnti e privacy applicati anche ai dettagli aperti. Test browser 320/1440 per apertura/chiusura, tastiera, valori, conteggi, formula, segnalazioni e privacy.
Verifica dettagli espandibili: 182 test unitari, 99 test browser produzione / 1 skip Pages; smoke Pages separato superato. Build e screenshot dettagli aperti mobile/desktop; dati cloud simulati, nessuna modifica al backend reale.

### Insights come pagina principale
Insights è ora una quarta voce di navigazione di primo livello, accanto a Dashboard, Movimenti e Conti e categorie, con icona e intestazione dedicate. Le schede analitiche sono rimosse dalla Dashboard (che mantiene riepilogo, filtri e distribuzione categorie). La pagina Insights riutilizza gli stessi calcoli e dettagli espandibili, con istanza e filtri separati dalla Dashboard; mese precedente completo di default. Nessun cambiamento ai dati o ai salvataggi. Test navigazione mobile/desktop, quattro voci, assenza duplicati, filtri e dettagli, privacy e ritorno alla Dashboard.
Verifica pagina autonoma: build, 182 test unitari, 99 test browser produzione / 1 skip Pages, smoke Pages separato superato; screenshot mobile controllato. Nessuna modifica ai dati reali, cloud simulato nei test.

### Distribuzione per categoria o data
“Dove vanno i tuoi soldi” offre Per categoria (default) / Per data. Per data aggrega per giorno ISO, ordinato dal più recente, e consente l’esploso inline con tutti i movimenti del flusso selezionato, categoria, segni e date gg/mm/aa. Barre/Anello e Uscite/Entrate disponibili in entrambe le viste. Giroconti esclusi, rimborsi e storni detratti correttamente; filtri e privacy invariati. Il dettaglio di un giorno è locale al pannello, senza filtrare riepiloghi; il passaggio a Per data azzera il filtro categoria per evitare una distribuzione incompleta. Nessuna scrittura cloud. Test mobile/desktop apertura/chiusura/tastiera, netto e segni, privacy, cronologia e perimetro mensile.
Verifica vista per data: build, 182 test unitari, 102 test browser produzione / 1 skip Pages e smoke Pages separato superato. Screenshot mobile controllato; nessuna modifica ai dati reali.

### Esportazione Excel Fideuram per reimportazione in un’altra app
In Movimenti, accanto a “Importa Excel Fideuram”, il pulsante “Esporta Excel Fideuram” genera localmente un `.xlsx` dalla **lista attualmente filtrata** (stessi filtri del registro: conto, valuta — di default EUR —, tipo, categoria, periodo e importi), con le stesse 8 colonne dell’importazione Fideuram: Data in gg/mm/aaaa, Operazione, Dettagli, Conto o carta, Contabilizzazione `CONTABILIZZATO`, Categoria, Valuta, Importo con segno. Per i movimenti importati dalla banca conserva operazione, dettagli, categoria e conto/carta originali; se l’utente li ha modificati a mano usa la descrizione attuale e, per le correzioni esplicite, la categoria dell’app come etichetta nel file. Il file è destinato a un’app che importa con lo stesso meccanismo Fideuram: in destinazione si ripete l’importazione **una volta per ciascun valore di “Conto o carta”** presente nel file, scegliendo il conto di destinazione corrispondente nella stessa valuta e controllando sempre l’anteprima. Il messaggio dopo l’esportazione indica quanti movimenti sono stati scritti, i valori di conto/carta, i trasferimenti inclusi e le eventuali righe escluse con motivo: valuta fuori dall’elenco supportato dall’import (EUR, USD, GBP, CHF, JPY, CAD), importo zero o non valido, data futura o invalida, conto mancante; i campi oltre i limiti dell’import vengono troncati, mai scartati in silenzio. Massimo 10.000 righe per file, come l’import. Il formato Excel non conserva: collegamento tra le due gambe dei trasferimenti (inclusi con categoria Trasferimenti, da verificare nell’anteprima di destinazione), saldo iniziale dei conti, regole e categorie personalizzate, né un tipo esplicito contrario al segno dell’importo. L’esportazione JSON dal profilo resta il backup completo dell’archivio e non è leggibile dall’import Fideuram.
Verifica export: build TypeScript/Vite con chunk lazy dedicato; 189 test unitari, inclusi round-trip delle righe esportate attraverso il parser Fideuram reale e limiti di campi/righe; suite browser di produzione completa 103 pass / 1 skip Pages, incluso il test di download del file generato dall’app e sua reimportazione nello stesso import (riga bancaria invariata, riga manuale leggibile, zero escluse) e i layout a 320 px. Backend simulato; nessun dato reale modificato.
