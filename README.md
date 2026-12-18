# Classifica della succursale

Classifica del torneo tra le classi della sede succursale, a.s. 2026/27.

Sito statico su GitHub Pages, dati e accessi su Supabase. La pagina pubblica si aggiorna da sola quando vengono assegnati punti; da `/admin` si assegnano o annullano punti e si gestiscono gli account.

## Configurazione

1. Crea un progetto gratuito su [supabase.com](https://supabase.com).
2. In **SQL Editor** incolla il contenuto di `supabase/schema.sql` ed eseguilo. Crea le tabelle, i permessi e le 13 classi.
3. In **Authentication > Users > Add user** crea il tuo utente (email e password, spunta "Auto confirm user").
4. Torna nel SQL Editor ed esegui, con la tua email:
   ```sql
   insert into public.admin (user_id, email)
   select id, email from auth.users where email = 'tua@email.it';
   ```
5. Copia in `js/config.js` l'URL del progetto (`https://<riferimento>.supabase.co`, senza `/rest/v1/`) e la *publishable key* (`sb_publishable_...`, oppure la vecchia `anon`). Si trovano col pulsante **Connect** in alto nel progetto, o in **Project Settings > API Keys**. Quella chiave è pensata per stare nel browser: i permessi sono garantiti dalle regole del database. Non usare mai la *secret* / `service_role`.
6. In **Authentication > URL Configuration** metti come *Site URL* l'indirizzo GitHub Pages del sito.

Gli altri admin si aggiungono dal sito, sezione *Account admin*. Se in **Authentication > Providers > Email** è attiva la conferma email, i nuovi account devono confermare prima di poter entrare; se la disattivi entrano subito.

## Struttura

- `index.html`: classifica pubblica
- `admin/`: area riservata
- `js/db.js`: collegamento a Supabase e calcolo della classifica
- `supabase/schema.sql`: database

Per provarlo in locale serve un server (i moduli JS non funzionano aprendo il file direttamente), ad esempio `python -m http.server`.

Dopo ogni modifica a CSS o JS aumenta il numero `?v=` in `index.html`, `admin/index.html` e negli `import` dei file in `js/`, altrimenti i browser continuano a usare i file vecchi per qualche minuto.
