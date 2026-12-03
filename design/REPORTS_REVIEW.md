# Verifica report e interazioni — 19 novembre 2026

Esame della documentazione ufficiale, non prova pratica di account delle app e non attestazione di equivalenza completa.

- Revolut: totale e confronto periodo precedente, grafici barre/torta/linea, filtri e periodi personalizzati, esclusione trasferimenti interni dalla spesa. Conferma la gerarchia totale → confronto → dettaglio adottata. [1](https://help.revolut.com/en-US/help/accounts/budget-and-analytics/how-can-i-see-my-spending-and-income-analytics/)
- Revolut Dashboard: distingue spese, entrate, cashflow e patrimonio. Il Saldo del periodo non va presentato come saldo dei conti. [2](https://help.revolut.com/en-US/help/accounts/budget-and-analytics/what-is-the-analytics-dashboard/)
- YNAB: Income v Expense distingue entrate, spese, risultato netto e patrimonio; rimborsi categorizzati appaiono nella sezione spese anziché diventare reddito. Conferma la semantica del rimborso che riduce le spese senza alterare l'importo originale. Le regole per trasferimenti a conti di tracking differiscono da quelle di bauBilancio e non vengono copiate. [3](https://support.ynab.com/en_us/income-v-expense-Byu1BYWRq)
- Actual: esempi ufficiali Daily Expenses con barre sovrapposte e tabella accessibile, report distinti di patrimonio e cashflow. Supporta l'uso di colonne per quantità giornaliere, non impone lo stesso identico grafico. [4](https://actualbudget.org/docs/tour/reports/)

## Decisioni mantenute

Colonne per flussi giornalieri, non linea cumulata; zero ben distinto, assi graduati, data italiana; spaziatura calendario e avviso sui giorni senza dati. Serie lunghe scorribili senza overflow della pagina. Tabella con valori esatti, importi nascosti senza grafici/proporzioni visibili, movimenti di trasferimento esclusi dai flussi. Confronto percentuale non disponibile con base zero. Distribuzione categorie completa con fetta selezionata evidenziata, resto Dashboard filtrato come richiesto dall'utente. Non è stato verificato che i concorrenti utilizzino esattamente questo drilldown.

Toast ispirati a BauSplit consultato in sola lettura; pausa hover/focus e chiusura, stato bozza/salvataggio persistente, errori critici con azione e non auto-dismiss. Conferme distruttive esplicite mantenute. Nessuna modifica a BauSplit.

## Limiti espliciti

I test browser sono sintetici, non certificano backend/quote/deliverability email. Le fonti documentali non provano ogni viewport o versione delle app concorrenti. Il grafico mostra al massimo 36 periodi con tabella completa; il Saldo è il risultato del periodo e non un estratto conto certificato. Non si garantisce perfezione per dati arbitrari.
