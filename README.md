# Classifica della succursale

Classifica del torneo tra le classi della sede succursale, a.s. 2026/27.

Sito statico su GitHub Pages, dati e accessi su Supabase. La pagina pubblica si aggiorna da sola quando vengono assegnati punti; da `/admin` si assegnano o annullano punti e si gestiscono gli account.

## Struttura

- `index.html`: classifica pubblica
- `admin/`: area riservata
- `js/db.js`: collegamento a Supabase e calcolo della classifica
- `supabase/schema.sql`: database

Per provarlo in locale serve un server (i moduli JS non funzionano aprendo il file direttamente), ad esempio `python -m http.server`.

Dopo ogni modifica a CSS o JS aumenta il numero `?v=` in `index.html`, `admin/index.html` e negli `import` dei file in `js/`, altrimenti i browser continuano a usare i file vecchi per qualche minuto.
