PAZARI STUDIO - ngarkimi ne Netlify (pa GitHub)
================================================

SI TA NGARKOSH
1. Kliko djathtas zip-in -> "Extract All" (mos e hap direkt brenda zip-it).
2. Hap dosjen e zhdukur dhe kliko dyfish  NGARKO-NE-NETLIFY.bat
3. Nese kerkon, instalon vete Node.js. Kur hapet shfletuesi, shtyp "Authorize".
4. Pas 1-2 minutash faqja ngarkohet dhe hapet vete.

Per ndryshime te ardhshme: ndrysho skedaret te dosja "site" dhe hape perseri .bat.

NE CFARE PROJEKTI NGARKOHET
Skedari SITE.txt permban ID-ne e projektit Netlify (2027pazari). Per ta ngarkuar ne nje projekt tjeter,
shkruaj aty emrin ose ID-ne e tij.

KONTROLL I SHPEJTE PAS NGARKIMIT
- https://EMRI.netlify.app/api/health  ->  duhet te shfaqe {"ok":true}  (serveri punon)
- https://EMRI.netlify.app/            ->  duhet te shfaqe faqen e hyrjes (jo te dhena prove)
- Faqja publike e nje dyqani:  https://EMRI.netlify.app/?store=EMRI-I-DYQANIT

CFARE KA NE KETE PAKETE
site/                      faqja (index.html, app.js, styles.css, sw.js, manifest, shkronjat, fotot, ikonat)
netlify/functions/rpc.mjs  ura e sigurt per porosite, rezervimet dhe bisedat e klienteve (/api/rpc/...)
netlify/functions/health.mjs  kontrolli /api/health
netlify.toml               cilesimet e Netlify (pa build)

NDRYSHIMET NE app.js (krahasuar me versionin qe dergove)
- Pa llogari hapet faqja e hyrjes; nuk shfaqen me te dhena prove "Atelier Elira".
- Sesioni ruhet ne pajisje (localStorage): nuk te kerkon hyrje cdo here qe mbyll faqen.
- Faqja publike ?store=... nuk hap me kurre dyqan demo.
Per te rikthyer modalitetin demo (vetem per prova): ne config.js shto  demo: true

DUHET TE KESH NE SUPABASE (projekti oojfssjffnbiatldxsur)
Tabelat dhe funksionet pzu_* (pzu_shops, pzu_products, pzu_create_shop, pzu_submit_order, pzu_chat_start, ...)
duhet te jene krijuar ne ate projekt. Ky paket nuk i krijon dhe nuk i ndryshon.
Supabase -> Authentication -> URL Configuration: vendos "Site URL" = adresa e Netlify.
