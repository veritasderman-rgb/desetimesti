Desetimesti a Pobrezi mecu - 3D mapa (staticky web)

Nasazeni na Vercel z pocitace:
1. Rozbal tuhle slozku.
2. V terminalu v ni spust:  npx vercel --prod
3. Pri prvnim spusteni se prihlas v prohlizeci a potvrd novy projekt (vychozi volby staci).

Neni potreba zadny build ani instalace, vsechno jsou hotove soubory.

Struktura
- index.html        mapa, teren, mesta, pocasi, panel DM
- js/fx.js          grafika: stiny, more a led, snih, mlha, slunce a mesic, post-processing
- js/campaign.js    zetony se stopami, casova osa, ukoly a zvesti, cestovni kalkulacka
- js/ui.js, css/ui.css   vzhled ovladani: ikony, kompas, ram, sklo panelu
- data/diary.json   denik druziny (zastavky, otazky, postavy, pribeh)
- data/places.json  texty mist (podtitul a popis) a pripadna dalsi mesta

Novy zapis do deniku (bez zasahu do kodu)
1. Do data/diary.json pridej polozku do "stops": n (cislo v kolecku), title, sub, pos (misto na mape:
   {"place":"id-mesta","dx":0,"dz":0} nebo bod na trase {"route":"land"|"sea","f":0..1}), days [od, do],
   image, text, who.
2. Dny se pocitaji od 1. Hammeru = 0 (30. Nightal = -1). Kde druzina ktery den byla, rika "timeline";
   podle ni jezdi zlaty zeton po casove ose.
3. Pocasi konkretniho dne jde zadat ve "weather" (napr. "18":"whiteout").
4. Nove otazky pridej do "questions" s novym id - objevi se v panelu DM v casti Ukoly a zvesti.
5. Dalsi usek cesty se prida do "routes" (nazev: seznam bodu [x,z]); "gallery" u zastavky prida obrazky
   nebo mapu mesta, "img" u postavy portret.

Texty mist: data/places.json, klic je id mista. Dalsi mesto pridas do pole "extra"
(id, name, x, z, sub, desc; souradnice v milich od Bryn Shanderu, x na vychod, z na jih).

Kvalita grafiky: panel DM > Nastroje > Grafika (nizka / stredni / vysoka). Telefon zacina na nizke,
pocitac na vysoke; kdyz mapa nestiha, sama prepne o stupen niz.

Stav kampane (zetony, stopy, ukoly, kalendar, poznamky) se uklada v prohlizeci; zaloha a obnova je v panelu DM.
