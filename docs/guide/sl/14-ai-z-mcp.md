---
title: Gradnja z umetno inteligenco (MCP)
summary: Kako pomočnik z umetno inteligenco, kot je Claude ali Codex, v tvojem odprtem urejevalniku ustvarja, spreminja in združuje oblike ter posname slike pogleda.
---

Kiln prinaša strežnik MCP. MCP je standard, prek katerega lahko pomočnik z umetno inteligenco uporablja orodja v drugih programih. S tem odjemalec z umetno inteligenco, kot je Claude ali Codex, vidi odprt zavihek urejevalnika in v njem dela: ustvarja oblike, spreminja mere, združuje v skupine, reže, zaokroža robove, bere prizor in snema slike pogleda. Ti opišeš del, umetna inteligenca ga zgradi, ti gledaš in kadarkoli posežeš vmes.

Most med odjemalcem z umetno inteligenco in urejevalnikom teče **lokalno na tvojem računalniku**. Vseeno upoštevaj: kar umetna inteligenca prebere, torej prizor in slike pogleda, gre ponudniku tvojega odjemalca z umetno inteligenco, tako kot vsak drug vnos tam.

> **Pomembno:** Most MCP je v razvojnem strežniku, ki ga sam zaženeš na svojem računalniku. Na kiln.example in v namestitvah s statičnim gostovanjem je izklopljen. Kopija, ki jo upravljaš sam, na primer slika Docker na NAS, ga lahko vklopi z dostopnim ključem; glej »Kopija na NAS ali strežniku« spodaj.

## Korak za korakom za začetnike

Za to ti ni treba znati programirati.

**Najkrajša pot:** svoji najljubši umetni inteligenci daj naslov projekta, `https://kiln.example/source`, in jo prosi: »Namesti Kiln na moj računalnik, da bom lahko s tabo prek njegovega strežnika MCP gradil 3D-modele.« Vse sama prenese in namesti ter ti pove, ko je končala. To deluje z umetno inteligenco, ki lahko dela na tvojem računalniku, na primer z zavihkom Code v aplikaciji Claude, s Codexom, Antigravity ali Gemini CLI. Klepet v brskalniku tega ne zmore, ker na tvoj računalnik ne more ničesar namestiti.

**Ali pa to narediš sam, v sistemu Windows z aplikacijo Claude, v petih korakih:**

**1. Namesti Kiln.** Odpri meni Start, vtipkaj `PowerShell` in odpri Windows PowerShell. Kopiraj to vrstico, jo z desnim klikom prilepi v okno in pritisni Enter:

```powershell
irm https://kiln.example/download/scripts/windows-quickstart.ps1 | iex
```

Namesti, kar Kiln potrebuje, prenese Kiln v mapo `kiln` v tvoji uporabniški mapi (`C:\Users\<tvoje ime>\kiln`) in ga odpre v brskalniku. Prvič to traja nekaj minut.

![Windows PowerShell s prilepljeno vrstico. Pritisni Enter in začne se.](still:ai-quickstart-powershell)

**2. Pusti Kiln teči.** Kiln teče, dokler je okno PowerShell odprto, in umetna inteligenca lahko gradi samo, ko teče. Naslednjič namesto tega dvakrat klikni »Start Kiln« na namizju.

**3. Namesti aplikacijo Claude.** Namesti aplikacijo Claude za Windows in se prijavi. Zavihek Code iz naslednjega koraka je del plačljivih paketov Claude.

**4. Odpri mapo Kiln v zavihku Code.** V aplikaciji Claude zgoraj preklopi na Code in kot delovno mapo izberi mapo `kiln` v svoji uporabniški mapi. Kiln že prinaša vse, kar Claude potrebuje, da najde njegova orodja. Če Claude vpraša, ali sme uporabljati strežnik MCP »Kiln« iz te mape, mu to dovoli.

**5. Povej Claudu, kaj naj zgradi.** Na primer: »Uporabi orodja Kiln in mi zgradi okroglo škatlo s premerom 60 mm in višino 40 mm, s steno 2,5 mm.« Če noben urejevalnik ni odprt, ga Claude odpre v tvojem brskalniku, tam korak za korakom zgradi škatlo in dela slike, da preveri svoje delo. Ti gledaš in lahko kadar koli sam kaj spremeniš.

**Na Macu** gre enako, s temi spremembami. V 1. koraku odpri aplikacijo Terminal (pritisni Cmd+preslednica, vpiši `Terminal` in pritisni Enter), prilepi to vrstico in pritisni Enter:

```bash
curl -fsSL https://kiln.example/download/scripts/mac-quickstart.sh | sh
```

Če manjka Git ali Node.js, ti skript pove, kaj naj namestiš (Git ponudi macOS v oknu, Node.js je namestitveni program na nodejs.org); nato isto vrstico zaženi še enkrat. V 2. koraku se bližnjica na namizju prav tako imenuje »Start Kiln«. V 3. koraku namesti aplikacijo Claude za Mac.

> **Namig:** Če kaj ne deluje, povej Claudu, kaj vidiš. Napako zna prebrati in jo večinoma odpravi sam. Če se v urejevalniku nič ne zgodi, najprej preveri, ali Kiln še teče (korak 2).

## Nastavitev

1. Prenesi Kiln z [GitHuba](https://kiln.example/source) in ga v mapi projekta zaženi z `npm run dev`. Nameščen mora biti Node.js. V Windowsih to opravi hitra vrstica za začetek v README.
2. Odpri zavihek urejevalnika, na primer `http://127.0.0.1:3000/?editor=1`. To lahko prepustiš umetni inteligenci: ko urejevalnik ni odprt, prvo orodje, ki ga potrebuje, zažene brskalnik z urejevalnikom in počaka, da se poveže. To velja za Kiln na tvojem računalniku; kopija na NAS-u ali strežniku zahteva, da urejevalnik odpreš sam. Z `KILN_MCP_OPEN_EDITOR=0` za strežnik MCP to izklopiš.
3. Poveži svojega odjemalca z umetno inteligenco s strežnikom MCP. Odjemalec ga zažene sam z `node scripts/kiln-mcp-server.mjs`.

### Claude Code

Nič ni treba nameščati: projekt prinaša `.mcp.json`, ki vpiše strežnik, in veščino v `.claude/skills/kiln-mcp-skill`. Odpri mapo Kiln v Claude Code in na primer prosi: »Uporabi orodja Kiln MCP, naštej moje odprte urejevalnike in poglej prizor.«

### Claude Desktop

Claude Desktop ne bere datotek projekta. Strežnik vpiši v njegovo lastno konfiguracijo. Za predlogo služi `docs/mcp/claude-desktop-config.example.json` v projektu, v kateri pot do skripte zamenjaš z absolutno potjo na svojem računalniku. Potem Claude Desktop znova zaženi.

### Codex

Veščino iz `docs/skills/kiln-mcp-skill` kopiraj v svojo mapo veščin Codex, strežnik vpiši v svojo konfiguracijo Codex po `docs/mcp/codex-config.example.toml` in Codex znova zaženi.

### Gemini & Antigravity

Antigravity samodejno najde veščino delovnega prostora v `.agents/skills/kiln-mcp-skill`. Za Gemini CLI kopiraj veščino iz `docs/skills/kiln-mcp-skill` v svojo globalno mapo veščin (`~/.gemini/skills/`), strežnik dodaj v svoje nastavitve po `docs/mcp/gemini-config.example.json` in odjemalca znova zaženi.

Podrobna navodila za vsak odjemalec so v [README na GitHubu](https://kiln.example/source/README.de.md#kiln-mcp-skill).

## Kopija na NAS ali strežniku

Kopija, ki jo upravljaš sam, lahko dovoli odjemalcu z umetno inteligenco, da njene odprte urejevalnike upravlja prek omrežja. To je privzeto izklopljeno, saj lahko kdor upravlja most, bere in spreminja odprte načrte. Na strežniku nastavi `KILN_MCP_REMOTE` na `true` in `KILN_MCP_TOKEN` na skrivnost z vsaj 16 znaki (pri sliki Docker pod `environment:` v datoteki Compose; nova gradnja ni potrebna). Odpri zavihek urejevalnika te kopije in ga pusti odprtega, odjemalcu MCP pa daj naslov in isti ključ: `KILN_URL=http://nas:3000` in `KILN_MCP_TOKEN=<ključ>`.

Samo odjemalec s ključem lahko našteje ali upravlja urejevalnike. Strani urejevalnika ga ne potrebujejo, štejejo pa samo pod naslovom ali imenom, ki ga lahko uporablja samo tvoje lastno omrežje (naslov IP, ime brez pike ali tako na `.local` ali `.lan`); prava domena za povratnim posrednikom pride v `KILN_MCP_ALLOWED_HOSTS`. Uporabljaj ga v omrežju, ki mu zaupaš, in HTTPS čez to. Podrobnosti so v README.

## Kaj zna umetna inteligenca

Umetna inteligenca dela z istimi funkcijami kot ti, teče po isti poti kot tvoje upravljanje v urejevalniku. Nove funkcije programa Kiln dobijo svoje dejanje MCP kar zraven. Orodja:

| Orodje | Kaj naredi |
| --- | --- |
| `kiln_open_editor` | odpre nov zavihek urejevalnika v privzetem brskalniku in počaka, da se poveže (samo na tvojem računalniku) |
| `kiln_list_editors` | našteje odprte zavihke urejevalnika |
| `kiln_rename_project` | projektu da ime, kot svinčnik ob imenu projekta |
| `kiln_read_scene` | prebere prizor, izbor, enote in natančne mere vseh objektov |
| `kiln_list_objects` | našteje vse objekte z merami, lego, zasukom in oznako |
| `kiln_select_objects` | izbere objekte |
| `kiln_hide_others` | skrije vse razen izbora ali navedenih objektov, v enem koraku razveljavitve |
| `kiln_delete_objects` | izbriše objekte |
| `kiln_move_object` | premakne objekt na drugo mesto na seznamu objektov |
| `kiln_create_shape` | ustvari obliko: kvader, valj, besedilo (tudi ukrivljeno), navoj, zobnik, skicirano telo in vse druge |
| `kiln_import_file` | uvozi datoteko kot okno za uvoz, barvni OBJ ali 3MF kot eno telo na barvo, 3MF z več objekti kot eno telo na objekt |
| `kiln_add_font` | doda lastno pisavo za besedilo, iz datoteke TrueType, OpenType ali WOFF; ostane v brskalniku, načrt obdrži samo uporabljene črke |
| `kiln_list_fonts` | našteje priložene in lastne pisave, z oznako in imenom |
| `kiln_import_mesh` | prinese mrežo trikotnikov v načrt |
| `kiln_update_object` | spremeni mere, lego, barvo, ime, telo ali luknjo in vse, kar oblika še ima, pri besedilu tudi rob črk |
| `kiln_align_objects` | poravna objekte drug z drugim |
| `kiln_scale_objects` | poveča objekte za odstotno vrednost, skupaj ali vsak zase ali v modelarsko merilo, npr. 1:87 |
| `kiln_lay_flat` | položi objekt s ploskvijo na ploščo |
| `kiln_place_on_face` | postavi objekte na ploskev drugega, tudi poševno, kot tipka C |
| `kiln_perforate_face` | vreže vzorec lukenj v ravno ploskev ali okrog stene valja, cevi ali izvrtine, luknje ostanejo kot luknje, združene v skupino s telesom |
| `kiln_thread_insert` | naredi luknjo za vtisnjeni navojni vložek (M2 do M8, 1/4-20 ali lastna velikost) v ravno ploskev ali v zunanjo steno valja ali cevi, potem ko preveri, da sta stena ob luknji in globina za njo dovolj veliki; luknja ostane kot luknja, združena v skupino s telesom |
| `kiln_magnet_pocket` | izreže ležišče za okrogel magnet (od 2 × 1 do 12 × 3 mm ali lastna velikost) z ožjo jamico za lepilo pod njim v ravno ploskev ali zunanjo steno valja ali cevi, po enakem preverjanju, in enako ležišče nasproti v delu, ki se tam dotika; vsako ostane luknja, združena s svojim delom |
| `kiln_sweep_sketch` | povleče pravokoten ali okrogel prerez vzdolž poti iz točk kot eno natančno telo; sklenjena pot da obroč |
| `kiln_push_face` | ravno ploskev potegne navzven ali vanjo izreže žep, z odmikom od roba in polmerom vogalov; nov del je telo iz skice, združeno v skupino s telesom |
| `kiln_paint` | pobarva dele telesa v lastnih barvah za tisk v več barvah (Barvanje): zapolni ploskev do ostrih robov, okrogla lisa ali laso v ravnem pogledu; radiranje, odstrani vse; shrani se s telesom in se v 3MF zapiše kot pobarvane ploskve |
| `kiln_support_rib` | postavi tanko podporno rebro pod spodnjo ploskev dela, natisnjenega poševno na robu, z mostički, visokimi eno plast (Podporno rebro) |
| `kiln_stencil_bridges` | drži dele plošče z besedilom, izrezanim skoznjo, ki bi izpadli, z mostički, združenimi s ploščo, v podani širini in višini (Mostički šablone) |
| `kiln_mate_faces` | položi ploskev enega objekta na ploskev drugega, drugo proti drugemu ali poravnano |
| `kiln_open_group` | odpre skupino, da so njeni deli posamezno spremenljivi, tudi skupino v odprti |
| `kiln_close_group` | jo spet zapre (»Končano«) ali prekine |
| `kiln_add_to_group` | doda samostojne predmete v skupino, ne da bi jo odprl |
| `kiln_take_out_of_group` | vzame en del iz skupine, ne da bi jo odprl |
| `kiln_group_objects` | združi objekte v skupino |
| `kiln_ungroup_objects` | razpusti skupine |
| `kiln_boolean_cut` | reže telesa z luknjami |
| `kiln_intersect_objects` | obdrži samo to, kar imajo objekti skupnega (presek) |
| `kiln_hull_objects` | ovije objekte v eno izbočeno telo, kot bi jih skrčili v folijo (ovojnica) |
| `kiln_cookie_cutter` | makes a cookie cutter from the objects: a wall and a rim round the outline (Cookie cutter) |
| `kiln_flexi_joints` | cuts a flat body into links with joints printed in place that swing to the sides (Flexi joints) |
| `kiln_make_lid` | makes a lid for a body open at the top: pushed in, over the top or flat, with the fit you choose and magnets if you like (Lid) |
| `kiln_make_mold` | makes a mold or a die from a master: a two-part mold to cast in, a silicone pour box, an open mold, or a stamp and die for sheet (Mold & die) |
| `kiln_make_cable_channel` | runs a round channel for a cable through a body from an entry to an exit, finding the way itself with gentle bends (Cable channel) |
| `kiln_loft_sketches` | joins two sketch bodies into a loft from one outline to the other (Loft sketches) |
| `kiln_separate_parts` | razstavi obliko z ločenimi deli, telo iz skice na eno telo za vsak obris |
| `kiln_split_objects` | razdeli telesa ali luknje z ravnino na dva dela |
| `kiln_list_edges` | našteje prave robove CAD objekta |
| `kiln_apply_edge_treatment` | posname ali zaobli izbrane robove |
| `kiln_hollow_object` | izdolbe telo z enakomerno steno |
| `kiln_cut_out` | izreže eno telo iz drugega, da si ustrezata: del ostane, kopija, povečana za zračnost, se odšteje od drugega telesa |
| `kiln_punch` | izseka obris enega telesa, gledan vzdolž x, y ali z, naravnost skozi drugo; pečat ostane in se ga ne rabi dotikati |
| `kiln_offset_object` | odmakne vse ploskve telesa za zračnost nasedanja: telo poveča ali zmanjša ali doda povečano kopijo kot luknjo ali premakne le stranice |
| `kiln_list_faces` | našteje ploskve natančnega telesa |
| `kiln_delete_faces` | izbriše ploskve in zapre vrzel |
| `kiln_array_objects` | pomnoži v vrsti, v mreži ali na krogu |
| `kiln_bundle_objects` | poveže objekte v sveženj kot Ctrl+B: premikajo se skupaj, obdržijo barvo in vrsto ter gredo posamezno v izvoz |
| `kiln_layer_text` | iz besedila naredi sklad plasti za večbarvni tisk (črke, širši robovi, plošča brez lukenj) ali sklad zgradi znova, z luknjo za obesek za ključe, vogali za vsako plast in zaobljenim ali poševno odrezanim robom črk; s seznamom imen en napis na ime; `flush` potopi plasti v spodnjo, tako da se vse barve končajo na eni ravni ploskvi (true, false ali globina od 0,2 do 5 mm) |
| `kiln_text_block` | naredi blok besedila: besedilo postane prva od več vrstic, vsaka samostojno besedilo pod zgornjo, poravnane levo, na sredino ali desno, vsaka vrstica enako velika ali manjša |
| `kiln_layer_icon` | iz simbola SVG (besedilo datoteke ali iztisnjeno telo skice) naredi simbolno oznako v plasteh za večbarvni tisk – simbol, širši robovi, plošča brez lukenj – ali jo zgradi znova z novo širino ali plastmi; s številom napolni ploščo s kopijami; `flush` potopi plasti v spodnjo, tako da se vse barve končajo na eni ravni ploskvi (true, false ali globina od 0,2 do 5 mm) |
| `kiln_create_qr_code` | iz besedila ali spletnega naslova naredi kodo QR kot {{ui:shape.qrCode}} v knjižnici oblik – samo kodo, dvignjeno na plošči ali vgravirano, s popravkom napak, širino, višino, tihim območjem in po želji kot luknjo; opozori, ko je modul manjši od 0,8 mm |
| `kiln_create_sbc_board` | postavi ploščo SBC v pravi velikosti kot {{ui:shape.sbcBoard}} v knjižnici oblik – Raspberry Pi 5, 4, 3 B+, Zero 2 W ali BIGTREETECH Pi, z luknjami in priključki, zračnostjo okoli robnih priključkov, položajem in kot luknjo za izrez ohišja |
| `kiln_create_fan` | postavi ventilator v pravi velikosti kot {{ui:shape.fan}} v knjižnici oblik – radialni 5015 ali aksialni 30 x 10; vstop, izstop in luknje za vijake lahko segajo ven, da prerežejo steno |
| `kiln_reference_image` | doda referenčno sliko iz slike kot {{ui:import.referenceImage}} ali eno premakne, zavrti, umeri (dve točki slike in njuna prava razdalja), zbledi ali zaklene - pomoč, ki se nikoli ne izvozi ali natisne; `trace` iz temnega ali svetlega dela naredi telo skice, ki stoji na njej |
| `kiln_compare_picture` | primerja obris zasnove z ene strani z ravno fotografijo dela, položeno kot referenčna slika: oceno, razmerja, kje se razlikujeta, in prekrivno sliko |
| `kiln_measure_section` | meri na ravnini prereza med dvema točkama, ki se zaskočita na obris – debeline sten, reže, prileganja |
| `kiln_show_overhangs` | vklopi ali izklopi šrafuro previsov, nastavi kot in za vsako telo navede ploskev, ki bi potrebovala podpore |
| `kiln_estimate_print` | oceni prostornino, težo in filament za izbor ali celoten načrt: za polno telo in kot grobo oceno s stenami in polnilom kot v oknu za izvoz |
| `kiln_check_clearance` | pred tiskanjem preveri, kateri deli se prekrivajo, dotikajo ali so bližje od najmanjše zračnosti (Preveri zračnost), tudi ločene dele enega predmeta |
| `kiln_printer_play` | prebere, nastavi ali izbriše zračnost tiskalnika ({{ui:workspace.printerPlay}} v nastavitvah) in položi preizkus ujemanja, ki jo izmeri |
| `kiln_check_print` | pred tiskanjem preveri, kaj bi šlo narobe: pretanke stene za šobo, lebdeče dele, majhen stik s ploščo, previse in odprte mreže (Preveri tisk) |
| `kiln_check_layers` | razreže tisk na plasti in po plasteh našteje, kaj bi šlo narobe: previsi, mesta brez podpore, mostovi, tanke stene, majhni otočki, del v podlagi (Analiza tiska) |
| `kiln_split_bolt` | razdeli vijak ali navojno palico po dolžini skozi os in obe polovici položi na rezno ploskev za tisk, po želji s centrirnimi zatiči |
| `kiln_add_reference_points` | postavi referenčne točke - na sredine, vogale ali sredine robov objektov ali na natančna mesta -, na katere se oblike zaskočijo |
| `kiln_list_reference_points` | našteje referenčne točke z oznako in lego |
| `kiln_remove_reference_points` | izbriše referenčne točke po oznaki ali vse |
| `kiln_list_notes` | prebere uporabnikove zapiske z besedilom, telesom, na katero je vsak pripet, in ali je naloga za UI |
| `kiln_wait_for_notes` | počaka, da pri opombi označite {{ui:note.forAi}}, in zahtevo takoj preda |
| `kiln_add_note` | postavi zapisek na model, pripet na predmet ali prost na plošči |
| `kiln_update_note` | spremeni zapisek ali nanj odgovori; odgovor nalogo zaključi |
| `kiln_remove_notes` | izbriše zapiske po id |
| `kiln_inspect_errors` | pokaže zadnje sporočilo in zadnjo napako, poleg tega sporočila in napake seje |
| `kiln_wrap_around_cylinder` | ovije ležeče telo, na primer SVG ali besedilo, okoli valja, navzven ali kot gravuro navznotraj |
| `kiln_take_rotation_as_zero` | vzame trenutno lego zasukane mreže kot 0: telo ostane na mestu, njegovi koti so 0 |
| `kiln_texture_surface` | nanese na telo površinsko teksturo: utore, narebričenje, satovje ali izbokline, za boljši oprijem ali za videz, pozneje pa jo tudi spremeni ali odstrani |
| `kiln_simplify_mesh` | zmanjša število trikotnikov uvožene mreže, na delež v odstotkih ali na število trikotnikov |
| `kiln_make_exact` | uvoženo mrežo spremeni v natančno telo CAD: ravnine, valji, stožci, krogle in torusi postanejo prave ploskve, da se robovi čisto zaokrožijo in jih STEP nosi |
| `kiln_save_custom_shape` | shrani telesa kot lastno obliko, na strežniku ali v brskalniku, da jih vstavi v druge načrte |
| `kiln_list_custom_shapes` | našteje lastne oblike na strežniku in v brskalniku |
| `kiln_insert_custom_shape` | vstavi lastno obliko v odprti načrt, po želji na mesto x/z |
| `kiln_delete_custom_shape` | odstrani lastno obliko; vstavljena telesa ostanejo |
| `kiln_show_workplane` | skrije ploščo z njeno mrežo in jo spet prikaže, na primer za sliko spodnje strani (samo pogled) |
| `kiln_focus_mode` | vklopi in izklopi način osredotočenja: skrije naslovno vrstico in nogo za več prostora (le okvir urejevalnika) |
| `kiln_detail_level` | prebere ali nastavi raven podrobnosti urejevalnika ali skice: koliko pomožnih prikazov se riše okoli modela (samo pogled) |
| `kiln_set_section_view` | prereže pogled vzdolž ravnine, da se vidi notranjost (samo pogled, nič se ne razreže) |
| `kiln_measurements` | prikaže ali skrije meritve merilnega traku in jih našteje z njihovimi dolžinami, ter skrije ali prikaže mere okoli izbora kot [[Q]], in vnese dolžino za eno od njih, kar premakne telo na njenem koncu kot klik na število |
| `kiln_measure_angle` | izmeri kot, kakor kotomer: v oglišču treh točk ali med dvema ravnima ploskvama, in ga pokaže v pogledu |
| `kiln_saved_view` | shrani trenutni pogled pod tipko 7, 8, 9 ali 0 in se vrne nanj, kot Shift+tipka in tipka (samo pogled); nastavi tudi začetni pogled novih osnutkov |
| `kiln_build_plates` | našteje, doda, poimenuje, razvrsti in odstrani tiskalne plošče, premakne predmete na ploščo in jih razporedi po ploščah, kot vrstica plošč |
| `kiln_clear_history` | za vedno izbriše vse korake razveljavitve, kot gumb »Izbriši zgodovino« v pogledu zgodovine; potrebuje `confirm: true` |
| `kiln_delete_history_steps` | trajno izbriše posamezna stanja zgodovine, nikoli trenutnega, kot koš ob koraku na seznamu pogleda zgodovine; potrebuje `steps` in `confirm: true` |
| `kiln_list_backups` | navede samodejne varnostne kopije (Prejšnje različice) odprtega projekta, z `all: true` pa vseh projektov v tem brskalniku |
| `kiln_open_backup` | odpre varnostno kopijo po njenem `id` kot nov projekt, nikoli vezan na izvirno datoteko |
| `kiln_set_history_view` | pogleda nazaj na prejšnje stanje projekta, kot pogled zgodovine (pravi načrt ostane nedotaknjen; orodja, ki spreminjajo, počakajo, da se zapre) |
| `kiln_restore_from_history` | vrne objekte (tudi dele v skupinah) iz prejšnjega stanja v načrt kot kopije, kot »Vrni v načrt« v pogledu zgodovine - en korak, ki ga razveljavitev vzame nazaj |
| `kiln_export_drawing` | naredi delavniško risbo izvoza »2D«: trije pogledi v merilu 1:1 na listu ISO s skupnimi merami in tabelo okroglih izvrtin, kot besedilo SVG ali PDF |
| `kiln_export_mesh` | zapiše datoteko izvoznega okna kot STL, 3MF, OBJ, SVG (tloris, odtis ali vidni robovi) ali DXF za lasersko rezanje iz istih teles; na pot v tem računalniku ali kot base64 |
| `kiln_save_project` | shrani celoten urejevalni načrt kot datoteko .kiln na pot v računalniku, na katerem teče strežnik MCP, brez pogovornega okna; obstoječa datoteka se zamenja le z `overwrite`, piše se prek začasne datoteke, cilj Ctrl+S v urejevalniku pa ostane, kakršen je bil |
| `kiln_open_project` | odpre shranjeno datoteko .kiln s poti v računalniku, na katerem teče strežnik MCP, kot nov načrt, tako kot če datoteko odpreš sam; nov načrt ni povezan z datoteko, spremembe zapiše nazaj `kiln_save_project` na isto pot z `overwrite` |
| `kiln_list_attachments` | našteje datoteke, priložene načrtu (ime, vrsta, velikost), kot jih kaže plošča Priloge |
| `kiln_get_attachment` | prebere eno priloženo datoteko, njene bajte kot base64, kot Prenesi na plošči |
| `kiln_add_attachment` | priloži datoteko, podano kot base64, s preverjanji plošče; že priloženo ime prepiše le z `replace` |
| `kiln_rename_attachment` | priloženi datoteki da drugo ime; vsebina ostane |
| `kiln_remove_attachment` | priloženo datoteko trajno odstrani; zahteva `confirm: true` |
| `kiln_export_section_svg` | izda obrise na ravnini prereza kot SVG v merilu 1:1, iz istih teles kot izvoz |
| `kiln_sketch_from_section` | naredi skico iz obrisov na ravnini prereza, ki leži na prerezu: odprto v urejevalniku za spreminjanje ali takoj zgrajeno v telo podane višine |
| `kiln_set_workplane` | položi delovno ravnino na stran telesa, jo ponastavi na osnovno ploščo ali jo skrije in prikaže |
| `kiln_capture_image` | posname sliko pogleda, od spredaj, zgoraj, s strani, poševno z vogala in več |

Umetna inteligenca se tako lahko sama preverja: nekaj ustvari, posname sliko, pogleda in izboljša.

## Primer

Rečeš: »Zgradi mi okroglo škatlo s premerom 60 mm, višino 40 mm in steno 2,5 mm, zgoraj odprto, poleg tega ploski pokrov, na katerem je v loku napisano ›Čaj‹.« Umetna inteligenca ustvari valje, enega izdolbe, ukrivljeno besedilo postavi na pokrov in na koncu posname slike, da vidi, ali ustreza.

> **Namig:** Umetni inteligenci daj konkretne mere in ji povej, čemu je del namenjen (»držalo za palico 12 mm, ustreza Bambu Lab A1«). Potem sprejema smiselnejše odločitve. In ji pri gradnji gledaj: kadarkoli lahko posežeš sam, saj je to isti urejevalnik.
