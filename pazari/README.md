# 🛍️ Pazari — Super App për dyqane me qira & evente (v2, me server në Netlify)

Tani aplikacioni **punon me server direkt në Netlify**: çdo dyqan hyn me përdoruesin e vet dhe **të njëjtat të dhëna dalin në telefon, tablet dhe kompjuter**. Pa Supabase, pa llogari shtesë — serveri është i ndërtuar me **Netlify Functions + Netlify Blobs** (përfshihen falas në Netlify).

## Si funksionon
- **Hyrja me përdorues/fjalëkalim** kontrollohet në server (fjalëkalimet ruhen të enkriptuara me scrypt, sesionet me token të nënshkruar, 30 ditë).
- **Çdo dyqan sheh vetëm të dhënat e veta.** Administratori sheh llogaritë dhe abonimet, jo artikujt/rezervimet/bisedat e dyqaneve.
- **Çdo ndryshim ruhet menjëherë në pajisje dhe dërgohet te serveri në sfond.** Pajisjet e tjera i marrin brenda ~25 sekondash (ose menjëherë kur hapni aplikacionin / ktheheni në të).
- **Pa internet?** Ndryshimet ruhen në pajisje dhe dërgohen automatikisht kur kthehet lidhja.
- **Numrat e rezervimeve dhe faturave (R-00001, F-00001, AB-00001) caktohen nga serveri** — nuk përplasen kurrë mes dy pajisjeve.
- **Fotot** zvogëlohen në pajisje dhe ruhen në server me URL publike (e nevojshme edhe për postimin në Instagram).
- **Faqja publike** (`#/faqja/ID`) ngarkohet nga serveri; mesazhet e klientëve hyjnë direkt te Chat AI i dyqanit.
- **Abonimi i skaduar / llogaria e çaktivizuar** bllokon hyrjen dhe faqen publike automatikisht.

## Publikimi në Netlify (të rëndësishme!)
> ⚠️ **Mos e tërhiqni dosjen `dist/` me drag & drop** — kështu serveri (Functions) nuk aktivizohet. Përdorni Git ose CLI.

### Mënyra 1 — me Git (rekomanduar)
1. Hidhni këtë dosje në një repo GitHub.
2. Netlify → **Add new site → Import an existing project** → zgjidhni repo-n. Cilësimet lexohen nga `netlify.toml` (build: `npm run build`, publish: `dist`).
3. **Para se ta hapni faqen për herë të parë**: *Site configuration → Environment variables* → shtoni `ADMIN_PASSWORD` (fjalëkalimi juaj i administratorit). Pastaj **Deploy**.

### Mënyra 2 — me Netlify CLI
```bash
npm install
npx netlify login
npx netlify link           # ose: npx netlify init
npx netlify env:set ADMIN_PASSWORD "fjalekalimi-yt"
npx netlify deploy --build --prod
```

## Variablat (Site configuration → Environment variables)
| Variabla | Detyrueshme | Për çfarë |
|---|---|---|
| `ADMIN_PASSWORD` | e rekomanduar | Fjalëkalimi fillestar i administratorit (përdoret vetëm herën e parë). Pa të, fillon me `admin123` dhe paneli ju paralajmëron ta ndryshoni. |
| `SESSION_SECRET` | opsionale | Sekret për nënshkrimin e sesioneve (nëse mungon, krijohet automatikisht dhe ruhet në server). |
| `OPENAI_API_KEY` | opsionale | Përgjigje më natyrale për Chat AI (përndryshe punon motori me rregulla, falas). Çdo dyqan mund të vendosë edhe çelësin e vet te Chat AI. |
| `OPENAI_MODEL` | opsionale | Modeli (parazgjedhja `gpt-4o-mini`). |

## Përdorimi
1. Hyni si **admin** → *Krijo llogari* për çdo dyqan (kategoria, afati, username, fjalëkalimi).
2. Dyqani hyn nga çdo pajisje me username/fjalëkalim → të dhënat janë aty.
3. Telefoni: hapni faqen në Chrome/Safari → *Instalo aplikacionin / Shto në ekranin kryesor*.

## Kalimi nga versioni i vjetër (të dhënat lokale)
- **Administrator:** në versionin e vjetër shkarkoni *Backup* → në versionin e ri *📂 Importo backup*. Krijohen dyqanet që mungojnë (me të dhënat e tyre) dhe shfaqen **fjalëkalime të përkohshme** (shfaqen vetëm një herë — ruajini).
- **Dyqan:** *Konfigurimi → Backup → Importo* (zëvendëson artikujt, rezervimet, bisedat, postimet e dyqanit).

## Instagram (postim real)
Vendosni *Access Token* + *IG User ID* te **Instagram & Marketing → Lidhja**. Postimi bëhet nga serveri; fotoja merr vetë URL publike nga Netlify (kërkesë e Meta-s).

## Prova lokale
```bash
npm install
npm test                 # teste të serverit + klientit (pa Netlify)
npm run preview:local    # faqja + API në http://localhost:4300 (të dhënat në memorie)
npx netlify dev          # prova me Netlify CLI (Blobs lokale)
```

## Struktura
```
netlify/functions/api.mts   # hyrja e API-së (/api/*)
netlify/lib/                # core.ts (rrugët), clean.ts (validimi), auth.ts, kv.ts (Netlify Blobs)
src/store/store.ts          # gjendja + sinkronizimi (radhë ndryshimesh, polling, offline)
src/api.ts                  # klienti HTTP
src/pages/…                 # faqet (admin, dyqan, publike, hyrje)
src/lib/…                   # AI, marketing, fatura, formatime
public/                     # manifest, sw.js (PWA), ikonat
tests/                      # testet
```

## Kufizime që duhen ditur
- Të dhënat e një dyqani ruhen si një dokument; për qindra mijëra rekorde do të duhej bazë të dhënash (Netlify DB / Postgres).
- Sinkronizimi mes pajisjeve është me "tërheqje" çdo ~25 sekonda (jo në kohë reale absolute).
- Ndryshimi i njëkohshëm i **të njëjtit rekord** nga dy pajisje: fiton ndryshimi i fundit (rekordet e ndryshme nuk ndërhyjnë mes tyre; mesazhet e bisedave bashkohen).
- Deploy Previews përdorin të njëjtën ruajtje me prodhimin (Netlify Blobs është për të gjithë site-in) — mos bëni prova shkatërruese aty.
- Fotot e fshira nuk pastrohen veçmas (pastrohen kur fshihet i gjithë dyqani).
