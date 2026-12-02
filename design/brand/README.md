# BauSalvadanaio · bauBilancio

Master vettoriale: `public/icon.svg`, replicato in questa cartella. Ridisegnato in tracciati SVG dalla proposta scelta: cane verde, moneta ocra, orecchio appena accorciato (circa 5% della lunghezza visibile). Non è un semplice ingrandimento del PNG. Fondo avorio per contrasto coerente anche in AMOLED.

Usato in intestazione, favicon SVG/PNG, icone PWA 192/512 e icona Apple 180; anche la guida usa la favicon condivisa. Export ad alta risoluzione: `bausalvadanaio-2048.png`. Il master SVG è scalabile senza perdita di definizione.

Rigenerazione: `npm run build:icons`; poi `npm run prepare:pages` per aggiornare la copia pubblicata. Evitare di modificare singolarmente i PNG.

Microanimazioni ispirate al CSS pubblico di BauSplit (sola lettura): dissolvenza 140 ms, ingresso modali/notifiche di 8px in 160 ms, transizioni controlli 140 ms e barre 250 ms. Nessuna animazione continua o movimento quando il dispositivo richiede movimento ridotto.
