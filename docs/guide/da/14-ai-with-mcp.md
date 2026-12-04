---
title: Byg med en AI (MCP)
summary: Hvordan en AI-assistent som Claude eller Codex skaber og ændrer former, grupperer dem og tager billeder af visningen i din åbne editor.
---

Kiln leveres med en MCP-server. MCP er en standard hvorigennem en AI-assistent kan bruge værktøjer i andre programmer. Med den ser en AI-klient som Claude eller Codex en åben editor-fane og arbejder i den: den skaber former, ændrer dimensioner, grupperer, skærer, runder kanter, læser scenen op og tager billeder af visningen. Du beskriver delen, AI'en bygger den, du ser med og kan gribe ind når som helst.

Broen mellem AI-klient og editor kører **lokalt på din computer**. Husk dog: hvad AI'en læser, altså scenen og billederne af visningen, går til udbyderen af din AI-klient, som enhver anden input der.

> **Vigtigt:** MCP-broen findes i udviklingsserveren som du selv starter på din computer. På kiln.example og i installationer med statisk hosting er den slået fra. En kopi du selv hoster, såsom Docker-imaget på en NAS, kan slå den til med et adgangstoken; se "En kopi på en NAS eller server" nedenunder.

## Trin for trin for begyndere

Du behøver ikke at kunne programmere for at gøre det.

**Den korteste vej:** giv din foretrukne AI adressen på projektet, `https://kiln.example/source`, og bed den: "Sæt Kiln op på min computer, så jeg kan bygge 3D-modeller med dig gennem dens MCP-server." Den henter og installerer selv det hele og siger til, når den er færdig. Det virker med en AI, der kan arbejde på din computer, for eksempel fanen Code i Claude-appen, Codex, Antigravity eller Gemini CLI. En chat i browseren kan ikke gøre det, fordi den ikke kan installere noget på din computer.

**Eller gør det selv, på Windows med Claude-appen, i fem trin:**

**1. Installer Kiln.** Åbn startmenuen, skriv `PowerShell` og åbn Windows PowerShell. Kopiér denne linje, indsæt den i vinduet med et højreklik og tryk Enter:

```powershell
irm https://kiln.example/download/scripts/windows-quickstart.ps1 | iex
```

Den installerer det, Kiln har brug for, henter Kiln ned i mappen `kiln` i din brugermappe (`C:\Users\<dit navn>\kiln`) og åbner det i din browser. Første gang tager det et par minutter.

![Windows PowerShell med linjen indsat. Tryk Enter, så går det i gang.](still:ai-quickstart-powershell)

**2. Lad Kiln køre.** Kiln kører, så længe PowerShell-vinduet er åbent, og AI'en kan kun bygge, mens det kører. Næste gang dobbeltklikker du i stedet på "Start Kiln" på skrivebordet.

**3. Installer Claude-appen.** Installer Claude-appen til Windows og log ind. Fanen Code fra næste trin hører til de betalte Claude-abonnementer.

**4. Åbn kiln-mappen i fanen Code.** Skift øverst i Claude-appen til Code, og vælg mappen `kiln` i din brugermappe som den mappe, der skal arbejdes i. Kiln har allerede alt med, som Claude skal bruge for at finde sine værktøjer. Spørger Claude, om den må bruge MCP-serveren "kiln" i denne mappe, så tillad det.

**5. Fortæl Claude, hvad den skal bygge.** For eksempel: "Brug kiln-værktøjerne og byg en rund dåse til mig, 60 mm i diameter og 40 mm høj, med en væg på 2,5 mm." Er der ingen editor åben, åbner Claude en i din browser, bygger dåsen der trin for trin og tager billeder for at tjekke sit arbejde. Du kigger med og kan selv ændre hvad som helst når som helst.

**På en Mac** går det på samme måde med disse ændringer. Åbn i trin 1 appen Terminal (tryk på Cmd+mellemrum, skriv `Terminal` og tryk på Enter), indsæt denne linje og tryk på Enter:

```bash
curl -fsSL https://kiln.example/download/scripts/mac-quickstart.sh | sh
```

Mangler Git eller Node.js, fortæller den dig, hvad du skal installere (macOS tilbyder Git i et vindue, Node.js findes som installationsprogram på nodejs.org); kør derefter den samme linje igen. I trin 2 hedder genvejen på skrivebordet også „Start Kiln“. I trin 3 installerer du Claude-appen til Mac.

> **Tip:** Hvis noget ikke virker, så fortæl Claude, hvad du ser. Den kan læse fejlen og retter den som regel selv. Sker der ikke noget i editoren, så tjek først, at Kiln stadig kører (trin 2).

## Opsætning

1. Hent Kiln fra [GitHub](https://kiln.example/source) og start det i projektmappen med `npm run dev`. Node.js skal være installeret. På Windows tager hurtigstart-linjen i README sig af det.
2. Åbn en editor-fane, for eksempel `http://127.0.0.1:3000/?editor=1`. Du kan lade AI'en gøre det: når ingen editor er åben, starter det første værktøj der har brug for en din browser med en editor og venter indtil den har forbundet. Det virker for en Kiln på din egen computer; en kopi på en NAS eller server kræver at du åbner editoren. Sæt `KILN_MCP_OPEN_EDITOR=0` for at slå det fra i MCP-serveren.
3. Forbind din AI-klient til MCP-serveren. Klienten starter den selv med `node scripts/kiln-mcp-server.mjs`.

### Claude Code

Intet at installere: projektet bringer en `.mcp.json` der registrerer serveren, og skillen under `.claude/skills/kiln-mcp-skill`. Åbn kiln-mappen i Claude Code og spørg for eksempel: "Brug Kiln MCP-værktøjerne til at liste mine åbne editorer og inspicere scenen."

### Claude Desktop

Claude Desktop læser ikke projektfiler. Indtast serveren i dens egen konfiguration. Som skabelon brug `docs/mcp/claude-desktop-config.example.json` i projektet, og erstat scriptstien med den absolutte sti på din computer. Genstart så Claude Desktop.

### Codex

Kopiér skillen fra `docs/skills/kiln-mcp-skill` ind i din Codex skills-mappe, indtast serveren i din Codex-konfiguration ved hjælp af `docs/mcp/codex-config.example.toml`, og genstart Codex.

### Gemini & Antigravity

Antigravity finder automatisk skillen i arbejdsområdet, som ligger i `.agents/skills/kiln-mcp-skill`. Til Gemini CLI kopierer du skillen fra `docs/skills/kiln-mcp-skill` ind i din globale skills-mappe (`~/.gemini/skills/`), tilføjer serveren til dine indstillinger med `docs/mcp/gemini-config.example.json`, og genstarter klienten.

De detaljerede instruktioner for alle tre er i [README på GitHub](https://kiln.example/source/README.md#kiln-mcp-skill).

## En kopi på en NAS eller server

En kopi du selv hoster kan lade en AI-klient drive dens åbne editorer over netværket. Det er slået fra som standard, fordi den der kan drive broen også kan læse og ændre de åbne designs. På serveren, sæt `KILN_MCP_REMOTE` til `true` og `KILN_MCP_TOKEN` til en hemmelighed på mindst 16 tegn (for Docker-imaget i `environment:` af compose-filen; intet rebuild nødvendigt). Åbn en editor-fane af den kopi og hold den åben, og giv MCP-klienten adressen og den samme token: `KILN_URL=http://nas:3000` og `KILN_MCP_TOKEN=<tokenen>`.

Kun en klient med tokenen kan liste eller drive editorerne. Editor-siderne har ikke brug for nogen, men de tæller kun under en adresse eller et navn som kun dit eget netværk kan bruge (en IP-adresse, et navn uden et punktum, eller et der ender på `.local` eller `.lan`); et rigtigt domæne bag en reverse proxy kommer i `KILN_MCP_ALLOWED_HOSTS`. Brug det på et netværk du stoler på, og HTTPS ud over det. README har detaljerne.

## Hvad AI'en kan gøre

AI'en arbejder med de samme funktioner som dig, gennem den samme vej som din handling i editoren. Nye kiln-funktioner får deres MCP-handling med det samme. Værktøjerne:

| Værktøj | Hvad det gør |
| --- | --- |
| `kiln_list_editors` | lister de åbne editor-faner |
| `kiln_rename_project` | giver projektet et navn, som blyanten ved siden af projektnavnet |
| `kiln_open_editor` | åbner en ny editor-fane i din standardbrowser og venter indtil den har forbundet (kun på din egen computer) |
| `kiln_read_scene` | læser scene, markering, enheder og de nøjagtige dimensioner af alle objekter |
| `kiln_list_objects` | lister alle objekter med dimensioner, position, rotation og id |
| `kiln_select_objects` | vælger objekter |
| `kiln_hide_others` | skjuler alt undtagen markeringen eller de angivne objekter, i ét fortryd-trin |
| `kiln_delete_objects` | sletter objekter |
| `kiln_move_object` | flytter et objekt til et andet sted i objektlisten |
| `kiln_create_shape` | skaber en form: kasse, cylinder, tekst (også buet), gevind, tandhjul, skitseform og alle de andre |
| `kiln_import_file` | importerer en fil som importvinduet gør, en farvet OBJ eller 3MF som én form pr. farve, en 3MF med flere objekter som én form pr. objekt |
| `kiln_add_font` | tilføjer en font du selv har til tekst fra en TrueType-, OpenType- eller WOFF-fil; den bliver i browseren, et design beholder kun de bogstaver det bruger |
| `kiln_list_fonts` | lister de indbyggede fonte og dine egne fonte, med id og navn |
| `kiln_import_mesh` | bringer et trekantsmesh ind i designet |
| `kiln_update_object` | ændrer dimensioner, position, farve, navn, solid eller hul og alt andet der udgør formen, en teksts bogstavkant inkluderet |
| `kiln_align_objects` | justerer objekter med hinanden |
| `kiln_scale_objects` | skalerer objekter med en procent, sammen eller hver på stedet, eller til en modelskala som 1:87 |
| `kiln_lay_flat` | lægger et objekt med én flade på pladen |
| `kiln_place_on_face` | sætter objekter ned på en flade af en anden, også skrå, som C-tasten |
| `kiln_perforate_face` | skærer et hulmønster ind i en flad flade eller rundt om væggen på en cylinder, et rør eller en boring; hullerne bliver som huller grupperet med formen |
| `kiln_thread_insert` | laver hullet til en varmeindsat med gevind (M2 til M8, 1/4-20 eller din egen størrelse) i en flad flade eller på ydersiden af væggen på en cylinder eller et rør, efter at have kontrolleret, at væggen ved siden af hullet og dybden bagved er nok; hullet bliver som hul grupperet med formen |
| `kiln_magnet_pocket` | skærer en lomme til en rund magnet (2 × 1 til 12 × 3 mm eller egen størrelse) med en smallere limbrønd under i en plan flade eller ydervæggen på en cylinder eller et rør, efter samme kontrol, og samme lomme lige overfor i den del, der ligger op ad; hver forbliver et hul grupperet med sin del |
| `kiln_sweep_sketch` | trækker et rektangulært eller rundt tværsnit langs en sti af punkter som ét eksakt legeme; en lukket sti giver en ring |
| `kiln_push_face` | skubber en flad flade ud eller skærer en lomme ind i den, med en indrykning fra kanten og en hjørneradius; den nye del er en skitseform grupperet med formen, eller et frit legeme for sig med `separate` |
| `kiln_paint` | maler dele af et legeme i egne farver til print i flere farver (Mal): fyld en flade ud til de skarpe kanter, en rund plet eller en lasso i en flad visning; viskelæder, fjern alt; gemt med legemet og skrevet til 3MF som malede flader |
| `kiln_support_rib` | stiller en tynd støtteribbe under den nederste flade på en del, der printes skråt på en kant, med broer ét lag høje (Støtteribbe) |
| `kiln_stencil_bridges` | holder de dele af en plade med tekst skåret igennem, der ville falde ud, med broer grupperet med pladen, så brede og høje som angivet (Stencilbroer) |
| `kiln_mate_faces` | bringer en flade på et objekt mod en flade på et andet, flade mod flade eller flugtende, eller lægger to runde flader på én akse |
| `kiln_open_group` | åbner en gruppe så dens dele kan ændres én ad gangen, også en gruppe inden i en åben |
| `kiln_close_group` | lukker den igen ("Udført") eller annullerer |
| `kiln_add_to_group` | lægger løse objekter i en gruppe uden at åbne den |
| `kiln_take_out_of_group` | tager én del ud af en gruppe uden at åbne den |
| `kiln_group_objects` | grupperer objekter |
| `kiln_ungroup_objects` | opløser grupper |
| `kiln_boolean_cut` | skærer solider med huller |
| `kiln_intersect_objects` | beholder kun hvad objekterne har til fælles (Fælles) |
| `kiln_hull_objects` | pakker objekterne ind i ét konvekst legeme, som var de krympefolieret (Hylster) |
| `kiln_cookie_cutter` | laver en småkageudstikker af objekterne: en væg med en skærekant og en kant rundt om det spejlede omrids (Småkageudstikker) |
| `kiln_flexi_joints` | skærer et fladt legeme i stykker med led, der er printet på plads og svinger ud til siden (Flexi-led) |
| `kiln_make_lid` | laver et låg til et legeme, der er åbent foroven: skubbet ind, over ydersiden eller fladt, med den pasning du vælger og magneter, hvis du vil (Låg) |
| `kiln_make_mold` | laver en form eller en stans ud fra en original: en todelt form at støbe i, en støbekasse til silikone, en åben form eller et stempel og en matrice til tyndt materiale (Støbeform & stans) |
| `kiln_make_cable_channel` | lægger en rund kanal til et kabel gennem et legeme fra en indgang til en udgang og finder selv vejen med bløde bøjninger (Kabelkanal) |
| `kiln_loft_sketches` | forbinder to skitseformer i en overgang fra det ene omrids til det andet (Overgang mellem skitser) |
| `kiln_separate_parts` | adskiller en form i dens løse dele, et skitselegeme i ét legeme pr. omrids |
| `kiln_split_objects` | skærer solider eller huller over med et plan |
| `kiln_list_edges` | lister objektets rigtige CAD-kanter |
| `kiln_apply_edge_treatment` | faser eller runder valgte kanter |
| `kiln_hollow_object` | udhuler en form med jævn væg |
| `kiln_cut_out` | skærer ét massivt legeme ud af et andet, så de passer sammen: delen bliver, en kopi forstørret med spillerummet trækkes fra det andet legeme |
| `kiln_punch` | udstanser omridset af et legeme, set langs x, y eller z, lige gennem et andet; stemplet bliver og behøver ikke at røre det |
| `kiln_offset_object` | forskyder alle flader på et legeme til spillerummet i en pasning: forstørrer eller formindsker det, eller tilføjer den forstørrede kopi som hul, eller flytter kun siderne |
| `kiln_list_faces` | lister fladerne på en eksakt form |
| `kiln_delete_faces` | sletter flader og lukker åbningen |
| `kiln_array_objects` | mangfoldiggør i en række, et gitter eller på en cirkel |
| `kiln_bundle_objects` | bundter objekter som Ctrl+B: de flytter sammen, beholder deres farve og slags og går ud hver for sig i en eksport |
| `kiln_layer_text` | laver en tekst om til en stak lag til et flerfarvet print (bogstaver, bredere kanter, en plade uden huller) eller bygger en stak igen, med et nøgleringshul, hjørnerne pr. lag og en rundet eller faset bogstavkant; med en navneliste, ét tag pr. navn; `flush` sænker lagene ned i det nederste, så alle farver ender i én plan flade (true, false eller en dybde på 0,2 til 5 mm) |
| `kiln_text_block` | laver en tekstblok: en tekst bliver den første af flere linjer, hver en tekst for sig under den ovenover, venstre-, midter- eller højrejusteret, hver linje lige stor eller mindre |
| `kiln_layer_icon` | laver et SVG-ikon (filens tekst, eller en udtrukket skitseform) til et lagdelt ikon-tag til et flerfarvet print - ikonet, bredere kanter, en plade uden huller - eller bygger et igen med en ny bredde eller lag; med et antal fylder den pladen med kopier; `flush` sænker lagene ned i det nederste, så alle farver ender i én plan flade (true, false eller en dybde på 0,2 til 5 mm) |
| `kiln_create_qr_code` | laver en QR-kode af en tekst eller webadresse som {{ui:shape.qrCode}} i formbiblioteket - koden alene, hævet på en plade eller graveret, med fejlkorrektion, bredde, højde, stillezone og som hul, hvis du vil; advarer, når et modul kommer under 0,8 mm |
| `kiln_create_sbc_board` | sætter et SBC-print i fuld størrelse ind som {{ui:shape.sbcBoard}} i formbiblioteket - Raspberry Pi 5, 4, 3 B+, Zero 2 W eller BIGTREETECH Pi, med huller og stik, frigang om kantstikkene, placering og som hul til at skære en kasse |
| `kiln_create_fan` | sætter en blæser i fuld størrelse ind som {{ui:shape.fan}} i formbiblioteket - 5015-radialblæseren eller 30 x 10 aksialblæseren; indløb, udløb og skruehuller kan nå ud og skære gennem en væg |
| `kiln_reference_image` | tilføjer et referencebillede fra et billede som {{ui:import.referenceImage}}, eller flytter, drejer, kalibrerer (to punkter på billedet og deres virkelige afstand), toner eller låser et - en hjælp, der aldrig eksporteres eller printes; `trace` gør den mørke eller lyse del til et skitselegeme, der står på det |
| `kiln_compare_picture` | sammenligner designets omrids set fra én side med et lige foto af delen lagt som referencebillede: en score, proportionerne, hvor de afviger, og et overlejringsbillede |
| `kiln_measure_section` | måler på et skæreplan mellem to punkter der snapper til omridset - vægtykkelse, mellemrum, pasninger |
| `kiln_show_overhangs` | slår overhængsskraveringen til eller fra, sætter vinklen og rapporterer for hver form det areal der ville have brug for støtte |
| `kiln_estimate_print` | estimerer volumen, vægt og filament for markeringen eller hele designet: for en solid form, og som et groft gæt med vægge og fyldning som eksportvinduet |
| `kiln_check_clearance` | tjekker før print, hvilke dele der overlapper, rører hinanden eller kommer tættere på end et mindste spillerum (Tjek spillerum), også de adskilte dele af ét objekt |
| `kiln_printer_play` | læser, sætter eller sletter printerens spillerum ({{ui:workspace.printerPlay}} i indstillingerne) og lægger pasprøven, der måler det |
| `kiln_check_print` | tjekker før print, hvad der ville gå galt: for tynde vægge til dysen, svævende dele, lille kontakt med pladen, overhæng og åbne mesh (Tjek print) |
| `kiln_check_layers` | skærer printet i lag og viser lag for lag, hvad der ville gå galt: overhæng, steder uden støtte, broer, tynde vægge, små øer, en del i pladen (Printanalyse) |
| `kiln_split_bolt` | deler en skrue eller gevindstang på langs gennem aksen og lægger begge halvdele på snitfladen til print, valgfrit med styrestifter |
| `kiln_add_reference_points` | markerer referencepunkter - på formens centrum, hjørner eller kantmidtpunkter, eller ved præcise positioner - som former snapper til |
| `kiln_list_reference_points` | lister referencepunkterne med deres id'er og positioner |
| `kiln_remove_reference_points` | sletter referencepunkter efter id, eller alle sammen |
| `kiln_list_notes` | læser brugerens noter med tekst, det legeme hver er fæstnet til, og om den er en opgave til AI'en |
| `kiln_wait_for_notes` | venter, til du sætter flueben i {{ui:note.forAi}} på en note, og giver straks opgaven videre |
| `kiln_add_note` | sætter en note på modellen, fæstnet til et objekt eller frit på pladen |
| `kiln_update_note` | ændrer en note eller svarer på den; et svar lukker opgaven |
| `kiln_remove_notes` | sletter noter efter id |
| `kiln_inspect_errors` | viser den seneste besked og den seneste fejl, plus sessionens beskeder og fejl |
| `kiln_wrap_around_cylinder` | vikler en form der ligger fladt, for eksempel en SVG eller tekst, rundt om en cylinder, udad eller indad som gravering |
| `kiln_take_rotation_as_zero` | bruger et drejet nets stilling som 0: formen bliver stående, dens vinkler er 0 |
| `kiln_texture_surface` | lægger en overfladestruktur på en form: riller, riflinger, bikager eller knopper, for bedre greb eller for udseendet, og ændrer eller fjerner den senere |
| `kiln_simplify_mesh` | reducerer trekantsantallet i et importeret mesh, til en andel i procent eller til et antal trekanter |
| `kiln_make_exact` | gør et importeret mesh til en eksakt CAD-form: planer, cylindre, kegler, kugler og tori bliver rigtige flader, så kanter rundes rent, og STEP bærer dem |
| `kiln_save_custom_shape` | beholder former som en egen form, på serveren eller i browseren, for at indsætte dem i andre designs |
| `kiln_list_custom_shapes` | lister de egne former på serveren og i browseren |
| `kiln_insert_custom_shape` | indsætter en egen form i det åbne design, evt. på en position x/z |
| `kiln_delete_custom_shape` | fjerner en egen form; indsatte former bevares |
| `kiln_show_workplane` | skjuler og viser pladen med sit gitter, for et billede af undersiden for eksempel (kun visningen) |
| `kiln_focus_mode` | slår fokustilstand til og fra: skjuler titellinjen og sidefoden for mere plads (kun editorens ramme) |
| `kiln_detail_level` | læser eller sætter detaljeniveauet for editoren eller skitsen: hvor mange hjælpevisninger der tegnes omkring modellen (kun visningen) |
| `kiln_set_section_view` | skærer visningen op langs et plan for at kigge indeni (kun visningen, intet skæres fra hinanden) |
| `kiln_measurements` | viser eller skjuler målebåndets målinger og viser dem med deres længder, og skjuler eller viser målene omkring markeringen som [[Q]], og skriver en længde for en af dem, som flytter legemet i dens ende som et klik på tallet |
| `kiln_measure_angle` | måler en vinkel som gradskiven: i hjørnet af tre punkter eller mellem to plane flader, og viser den i visningen |
| `kiln_saved_view` | gemmer den aktuelle visning under tasten 7, 8, 9 eller 0 og går tilbage til den, som Shift+tast og tasten (kun visningen); sætter også startvisningen for nye designs |
| `kiln_build_plates` | viser, tilføjer, navngiver, ordner og fjerner byggepladerne, flytter objekter til en plade og fordeler dem på pladerne, som pladelinjen |
| `kiln_clear_history` | sletter hvert fortryd-trin for evigt, som historikvisningens "Slet historik"-knap; kræver `confirm: true` |
| `kiln_delete_history_steps` | sletter enkelte tilstande i historikken for altid, aldrig den aktuelle, som skraldespanden ved et trin i historikvisningens liste; kræver `steps` og `confirm: true` |
| `kiln_list_backups` | viser de automatiske sikkerhedskopier (Tidligere versioner) af det åbne design, eller med `all: true` af alle designs i denne browser |
| `kiln_open_backup` | åbner en sikkerhedskopi via dens `id` som et nyt design, aldrig knyttet til den oprindelige fil |
| `kiln_set_history_view` | ser tilbage på en tidligere tilstand af projektet, som historikvisningen (det rigtige design forbliver urørt; ændringsværktøjer venter indtil den er lukket) |
| `kiln_restore_from_history` | henter objekter (også dele i grupper) fra en tidligere tilstand tilbage i designet som kopier, som historikvisningens knap til at hente ind i designet - ét trin, som fortryd tager tilbage |
| `kiln_export_section_svg` | returnerer omridsene på et skæreplan som en SVG i 1:1, fra de samme former som eksporten |
| `kiln_sketch_from_section` | laver en skitse ud fra omridsene på et skæreplan, liggende på snittet: åbnet i editoren til at rette, eller bygget med det samme som en form med en given højde |
| `kiln_export_drawing` | laver værkstedstegningen fra "2D"-eksporten: tre visninger i 1:1 på et ISO-ark med samlede størrelser og en tabel over de runde boringer, som SVG-tekst eller PDF |
| `kiln_export_mesh` | skriver eksportvinduets fil som STL, 3MF, OBJ, SVG (topvisning, fodaftryk eller synlige kanter) eller DXF til laserskæring af de samme legemer; til en sti på denne computer eller som base64 |
| `kiln_save_project` | gemmer hele det redigerbare design som en .kiln-fil på en sti på den computer, hvor MCP-serveren kører, uden dialog; en eksisterende fil erstattes kun med `overwrite`, der skrives via en midlertidig fil, og målet for Ctrl+S i editoren bliver, som det var |
| `kiln_open_project` | åbner en gemt .kiln-fil fra en sti på den computer, hvor MCP-serveren kører, som et nyt design, ligesom når du selv åbner filen; det nye design er ikke knyttet til filen, så ændringer skrives tilbage med `kiln_save_project` til samme sti med `overwrite` |
| `kiln_list_attachments` | viser filerne, der er vedhæftet designet (navn, type, størrelse), som panelet {{ui:panel.attachments}} viser dem |
| `kiln_get_attachment` | læser én vedhæftet fil, dens bytes som base64, som Download i panelet |
| `kiln_add_attachment` | vedhæfter en fil givet som base64, med panelets kontroller; et navn, der allerede er vedhæftet, overskrives kun med `replace` |
| `kiln_rename_attachment` | giver en vedhæftet fil et andet navn; indholdet bliver |
| `kiln_remove_attachment` | fjerner en vedhæftet fil for altid; kræver `confirm: true` |
| `kiln_set_workplane` | lægger arbejdsplanet på en side af en form eller tilbage på grundpladen, og skjuler eller viser det |
| `kiln_capture_image` | tager et billede af visningen: forfra, oppefra, fra siden, diagonalt fra et hjørne og mere |

Det lader AI'en tjekke sig selv: den skaber noget, tager et billede, kigger og forbedrer.

## Et eksempel

Du siger: "Byg en rund kasse 60 mm tværs over, 40 mm høj med 2,5 mm væg, åben foroven, plus et fladt låg med 'Te' skrevet i en bue." AI'en skaber cylindre, udhuler den ene, lægger den buede tekst på låget og tager billeder til sidst for at se om det passer.

> **Tip:** Giv AI'en konkrete dimensioner og fortæl hvad delen er til ("holder til en 12 mm stang, passer til en Bambu Lab A1"). Så træffer den bedre beslutninger. Og se den bygge: du kan selv gribe ind når som helst, fordi det er den samme editor.
