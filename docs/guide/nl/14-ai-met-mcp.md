---
title: Bouwen met een AI (MCP)
summary: Hoe een AI-assistent zoals Claude of Codex in je geopende editor vormen maakt en wijzigt, ze groepeert en afbeeldingen van de weergave maakt.
---

Kiln heeft een MCP-server aan boord. MCP is een standaard waarmee een AI-assistent gereedschappen in andere programma's kan gebruiken. Daarmee ziet een AI-client zoals Claude of Codex een geopend editortabblad en werkt erin: hij maakt vormen, wijzigt maten, groepeert, snijdt, rondt randen af, leest de scène uit en maakt afbeeldingen van de weergave. Jij beschrijft het onderdeel, de AI bouwt het, jij kijkt mee en kunt op elk moment ingrijpen.

De brug tussen AI-client en editor draait **lokaal op je computer**. Houd er wel rekening mee: wat de AI leest, dus de scène en de afbeeldingen van de weergave, gaat naar de aanbieder van je AI-client, net als alle andere invoer daar.

> **Belangrijk:** De MCP-brug zit in de ontwikkelserver die je zelf op je computer start. Op kiln.example en in installaties met statische hosting staat hij uit. Een kopie die je zelf host, zoals de Docker-image op een NAS, kan hem aanzetten met een toegangstoken; zie "Een kopie op een NAS of server" hieronder.

## Stap voor stap voor beginners

Je hoeft hiervoor niets van programmeren te weten.

**De kortste weg:** geef je favoriete AI het adres van het project, `https://kiln.example/source`, en vraag: "Zet Kiln op mijn computer op, zodat ik met jou via de MCP-server 3D-modellen kan bouwen." De AI downloadt en installeert alles zelf en zegt het als hij klaar is. Dat werkt met een AI die op je computer kan werken, zoals het tabblad Code van de Claude-app, Codex, Antigravity of Gemini CLI. Een chat in de browser kan het niet, want die kan niets op je computer installeren.

**Of doe het zelf, op Windows met de Claude-app, in vijf stappen:**

**1. Kiln installeren.** Open het Startmenu, typ `PowerShell` en open Windows PowerShell. Kopieer deze regel, plak hem met een rechtermuisklik in het venster en druk op Enter:

```powershell
irm https://kiln.example/download/scripts/windows-quickstart.ps1 | iex
```

De regel installeert wat Kiln nodig heeft, downloadt Kiln naar de map `kiln` in je gebruikersmap (`C:\Users\<je naam>\kiln`) en opent het in je browser. De eerste keer duurt dat een paar minuten.

![Windows PowerShell met de geplakte regel. Druk op Enter en het begint.](still:ai-quickstart-powershell)

**2. Kiln laten draaien.** Kiln draait zolang het PowerShell-venster open blijft, en de AI kan alleen bouwen terwijl het draait. De volgende keer dubbelklik je in plaats daarvan op "Start Kiln" op je bureaublad.

**3. De Claude-app installeren.** Installeer de Claude-app voor Windows en meld je aan. Het tabblad Code uit de volgende stap hoort bij de betaalde Claude-abonnementen.

**4. De map Kiln openen in het tabblad Code.** Ga in de Claude-app bovenaan naar Code en kies de map `kiln` in je gebruikersmap als werkmap. Kiln brengt al alles mee wat Claude nodig heeft om zijn gereedschappen te vinden. Vraagt Claude of hij de MCP-server "kiln" van deze map mag gebruiken, sta het dan toe.

**5. Claude zeggen wat hij moet bouwen.** Bijvoorbeeld: "Gebruik de kiln-gereedschappen en bouw een ronde doos, 60 mm doorsnede en 40 mm hoog, met een wand van 2,5 mm." Is er geen editor open, dan opent Claude er een in je browser, bouwt de doos daar stap voor stap en maakt afbeeldingen om zijn werk te controleren. Jij kijkt mee en kunt op elk moment zelf iets veranderen.

**Op een Mac** gaat het net zo, met deze wijzigingen. Open in stap 1 de app Terminal (druk op Cmd+spatie, typ `Terminal` en druk op Enter), plak deze regel en druk op Enter:

```bash
curl -fsSL https://kiln.example/download/scripts/mac-quickstart.sh | sh
```

Ontbreekt Git of Node.js, dan zegt het script wat je moet installeren (macOS biedt Git aan in een venster, Node.js is een installatieprogramma op nodejs.org); voer daarna dezelfde regel nog een keer uit. In stap 2 heet de snelkoppeling op je bureaublad ook "Start Kiln". Installeer in stap 3 de Claude-app voor Mac.

> **Tip:** Werkt iets niet, vertel Claude dan wat je ziet. Hij kan de fout lezen en lost hem meestal zelf op. Gebeurt er niets in de editor, controleer dan eerst of Kiln nog draait (stap 2).

## Instellen

1. Haal Kiln op van [GitHub](https://kiln.example/source) en start het in de projectmap met `npm run dev`. Node.js moet geïnstalleerd zijn. Op Windows regelt de snelstartregel in de README dat.
2. Open een editortabblad, bijvoorbeeld `http://127.0.0.1:3000/?editor=1`. Dat kun je aan de AI overlaten: als er geen editor open is, start het eerste gereedschap dat er een nodig heeft je browser met een editor en wacht tot die verbonden is. Dat werkt voor een Kiln op je eigen computer; bij een kopie op een NAS of server moet je de editor zelf openen. Zet `KILN_MCP_OPEN_EDITOR=0` voor de MCP-server om dit uit te schakelen.
3. Verbind je AI-client met de MCP-server. De client start die zelf met `node scripts/kiln-mcp-server.mjs`.

### Claude Code

Niets te installeren: het project brengt een `.mcp.json` mee die de server registreert, en de skill onder `.claude/skills/kiln-mcp-skill`. Open de kiln-map in Claude Code en vraag bijvoorbeeld: "Gebruik de kiln-MCP-tools om mijn geopende editors op te sommen en de scène te bekijken."

### Claude Desktop

Claude Desktop leest geen projectbestanden. Voer de server in zijn eigen configuratie in. Gebruik als sjabloon `docs/mcp/claude-desktop-config.example.json` in het project en vervang het scriptpad door het absolute pad op je computer. Start Claude Desktop daarna opnieuw.

### Codex

Kopieer de skill uit `docs/skills/kiln-mcp-skill` naar je map met Codex-skills, voer de server in je Codex-configuratie in met behulp van `docs/mcp/codex-config.example.toml`, en start Codex opnieuw.

De uitgebreide instructies voor alle drie staan in de [README op GitHub](https://kiln.example/source/README.nl.md#kiln-mcp-skill).

## Een kopie op een NAS of server

Een kopie die je zelf host, kan een AI-client via het netwerk zijn geopende editors laten besturen. Standaard staat dat uit, omdat wie de brug kan besturen de geopende ontwerpen kan lezen en wijzigen. Zet op de server `KILN_MCP_REMOTE` op `true` en `KILN_MCP_TOKEN` op een geheim van minstens 16 tekens (voor de Docker-image in `environment:` van het compose-bestand; opnieuw bouwen is niet nodig). Open een editortabblad van die kopie en laat het open, en geef de MCP-client het adres en hetzelfde token: `KILN_URL=http://nas:3000` en `KILN_MCP_TOKEN=<the token>`.

Alleen een client met het token kan de editors opsommen of besturen. De editorpagina's hebben er geen nodig, maar ze tellen alleen mee onder een adres of naam die alleen je eigen netwerk kan gebruiken (een IP-adres, een naam zonder punt, of een die eindigt op `.local` of `.lan`); een echt domein achter een reverse proxy zet je in `KILN_MCP_ALLOWED_HOSTS`. Gebruik het op een netwerk dat je vertrouwt, en HTTPS daarbuiten. De README heeft de details.

## Wat de AI kan

De AI werkt met dezelfde functies als jij, via dezelfde weg als jouw bediening in de editor. Nieuwe functies van Kiln krijgen meteen hun MCP-actie. De gereedschappen:

| Gereedschap | Wat het doet |
| --- | --- |
| `kiln_list_editors` | somt de geopende editortabbladen op |
| `kiln_rename_project` | geeft het project een naam, zoals het potlood naast de projectnaam |
| `kiln_open_editor` | opent een nieuw editortabblad in je standaardbrowser en wacht tot het verbonden is (alleen op je eigen computer) |
| `kiln_read_scene` | leest scène, selectie, eenheden en de exacte maten van alle objecten |
| `kiln_list_objects` | somt alle objecten op met maten, positie, rotatie en id |
| `kiln_select_objects` | selecteert objecten |
| `kiln_hide_others` | verbergt alles behalve de selectie of de opgegeven objecten, in één ongedaan-stap |
| `kiln_delete_objects` | verwijdert objecten |
| `kiln_move_object` | verplaatst een object naar een andere plek in de objectenlijst |
| `kiln_create_shape` | maakt een vorm: blok, cilinder, tekst (ook gebogen), schroefdraad, tandwiel, schetslichaam en alle andere |
| `kiln_import_file` | importeert een bestand zoals het importvenster dat doet, een gekleurde OBJ of 3MF als één lichaam per kleur, een 3MF met meerdere objecten als één lichaam per object |
| `kiln_add_font` | voegt een eigen lettertype voor tekst toe uit een TrueType-, OpenType- of WOFF-bestand; het blijft in de browser, een ontwerp bewaart alleen de letters die het gebruikt |
| `kiln_list_fonts` | somt de ingebouwde en de eigen lettertypen op, met id en naam |
| `kiln_import_mesh` | brengt een driehoeksmesh in het ontwerp |
| `kiln_update_object` | wijzigt maten, positie, kleur, naam, lichaam of gat en al het andere wat de vorm bepaalt, de letterrand van een tekst inbegrepen |
| `kiln_align_objects` | lijnt objecten ten opzichte van elkaar uit |
| `kiln_scale_objects` | schaalt objecten met een percentage, samen of elk op zijn plek, of naar een modelschaal zoals 1:87 |
| `kiln_lay_flat` | legt een object met één vlak op de plaat |
| `kiln_place_on_face` | zet objecten neer op een vlak van een ander, ook op schuine, zoals de C-toets |
| `kiln_perforate_face` | snijdt een gatenpatroon in een plat vlak of rond de wand van een cilinder, buis of boring; de gaten blijven gaten, gegroepeerd met het lichaam |
| `kiln_thread_insert` | maakt het gat voor een inzetbare schroefdraadbus die met warmte wordt ingedrukt (M2 tot M8, 1/4-20 of een eigen maat) in een plat vlak of de buitenwand van een cilinder of buis, nadat is gecontroleerd of de wand naast het gat en de diepte erachter genoeg zijn; het gat blijft een gat, gegroepeerd met het lichaam |
| `kiln_magnet_pocket` | maakt een kamer voor een ronde magneet (2 × 1 tot 12 × 3 mm of eigen maat) met een smaller lijmputje eronder in een plat vlak of de buitenwand van een cilinder of buis, na dezelfde controle, en dezelfde kamer ertegenover in het deel dat daar aanligt; elk blijft een gat, gegroepeerd met zijn deel |
| `kiln_sweep_sketch` | trekt een rechthoekige of ronde dwarsdoorsnede langs een pad van punten als één exact lichaam; een gesloten pad geeft een ring |
| `kiln_push_face` | trekt een plat vlak naar buiten of snijdt er een kamer in, met inspringing vanaf de rand en hoekradius; het nieuwe deel is een schetslichaam, gegroepeerd met het lichaam |
| `kiln_paint` | beschildert delen van een lichaam in eigen kleuren om in meerdere kleuren te printen (Beschilderen): een vlak vullen tot aan de scherpe randen, een ronde vlek of een lasso in een vlakke weergave; gummen, alles verwijderen; met het lichaam opgeslagen en in een 3MF als beschilderde vlakken geschreven |
| `kiln_support_rib` | zet een dunne steunrib onder het onderste vlak van een onderdeel dat schuin op een rand wordt geprint, met bruggen van één laag hoog (Steunrib) |
| `kiln_stencil_bridges` | houdt de delen van een plaat met tekst erdoor die eruit zouden vallen vast met bruggen, gegroepeerd met de plaat, zo breed en hoog als opgegeven (Stencilbruggen) |
| `kiln_mate_faces` | brengt een vlak van het ene object tegen een vlak van een ander, vlak tegen vlak of gelijk |
| `kiln_open_group` | opent een groep zodat de onderdelen een voor een kunnen worden gewijzigd, ook een groep binnen een geopende groep |
| `kiln_close_group` | sluit hem weer ("Klaar") of annuleert |
| `kiln_add_to_group` | legt losse objecten in een groep zonder die te openen |
| `kiln_take_out_of_group` | haalt één deel uit een groep zonder die te openen |
| `kiln_group_objects` | groepeert objecten |
| `kiln_ungroup_objects` | heft groepen op |
| `kiln_boolean_cut` | snijdt lichamen met gaten |
| `kiln_intersect_objects` | houdt alleen over wat de objecten gemeen hebben (doorsnijding) |
| `kiln_hull_objects` | verpakt de objecten in één bol lichaam, alsof ze gekrompen zijn in folie (omhulsel) |
| `kiln_cookie_cutter` | makes a cookie cutter from the objects: a wall and a rim round the outline (Cookie cutter) |
| `kiln_flexi_joints` | cuts a flat body into links with joints printed in place that swing to the sides (Flexi joints) |
| `kiln_make_lid` | makes a lid for a body open at the top: pushed in, over the top or flat, with the fit you choose and magnets if you like (Lid) |
| `kiln_make_mold` | makes a mold or a die from a master: a two-part mold to cast in, a silicone pour box, an open mold, or a stamp and die for sheet (Mold & die) |
| `kiln_make_cable_channel` | runs a round channel for a cable through a body from an entry to an exit, finding the way itself with gentle bends (Cable channel) |
| `kiln_loft_sketches` | joins two sketch bodies into a loft from one outline to the other (Loft sketches) |
| `kiln_separate_parts` | splitst een vorm in zijn losse delen, een schetslichaam in één lichaam per omtrek |
| `kiln_split_objects` | snijdt lichamen of gaten met een vlak in tweeën |
| `kiln_list_edges` | somt de echte CAD-randen van een object op |
| `kiln_apply_edge_treatment` | schuint gekozen randen af of rondt ze af |
| `kiln_hollow_object` | holt een lichaam uit met een gelijkmatige wand |
| `kiln_cut_out` | snijdt het ene lichaam uit het andere zodat ze passen: het onderdeel blijft, een met de speling vergrote kopie wordt van het andere lichaam afgetrokken |
| `kiln_punch` | ponst de omtrek van een lichaam, gezien langs x, y of z, recht door een ander; de stempel blijft en hoeft het niet te raken |
| `kiln_offset_object` | verschuift alle vlakken van een lichaam voor de speling van een pasvorm: vergroot of verkleint het, of voegt de vergrote kopie als gat toe, of verschuift alleen de zijkanten |
| `kiln_list_faces` | somt de vlakken van een exact lichaam op |
| `kiln_delete_faces` | verwijdert vlakken en sluit de opening |
| `kiln_array_objects` | vermenigvuldigt in een rij, een raster of op een cirkel |
| `kiln_bundle_objects` | bundelt objecten zoals Ctrl+B: ze bewegen samen, houden hun kleur en soort en gaan bij een export apart mee |
| `kiln_layer_text` | maakt van een tekst een stapel lagen voor een meerkleurenprint (letters, bredere randen, een plaat zonder gaten) of bouwt een stapel opnieuw op, met een sleutelringgat, de hoeken per laag en een afgeronde of afgeschuinde letterrand; met een namenlijst één label per naam; `flush` laat de lagen in de onderste zakken zodat alle kleuren op één vlak oppervlak eindigen (true, false of een diepte van 0,2 tot 5 mm) |
| `kiln_text_block` | maakt een tekstblok: een tekst wordt de eerste van meerdere regels, elk een eigen tekst onder de vorige, links, gecentreerd of rechts uitgelijnd, elke regel even groot of kleiner |
| `kiln_layer_icon` | maakt van een SVG-pictogram (de tekst van het bestand, of een geëxtrudeerd schetslichaam) een gelaagd pictogramlabel voor een meerkleurenprint - het pictogram, bredere randen, een plaat zonder gaten - of bouwt er een opnieuw op met een nieuwe breedte of nieuwe lagen; met een aantal vult het de plaat met kopieën; `flush` laat de lagen in de onderste zakken zodat alle kleuren op één vlak oppervlak eindigen (true, false of een diepte van 0,2 tot 5 mm) |
| `kiln_create_qr_code` | maakt van een tekst of webadres een QR-code, zoals {{ui:shape.qrCode}} in de vormenbibliotheek - alleen de code, verhoogd op een plaat of gegraveerd, met foutcorrectie, breedte, hoogte, stille zone en desgewenst als gat; waarschuwt als een module kleiner wordt dan 0,8 mm |
| `kiln_create_sbc_board` | plaatst een SBC-bord op ware grootte, zoals {{ui:shape.sbcBoard}} in de vormenbibliotheek - Raspberry Pi 5, 4, 3 B+, Zero 2 W of BIGTREETECH Pi, met gaten en aansluitingen, de speling rond de randaansluitingen, de positie en als gat voor een behuizing |
| `kiln_create_fan` | plaatst een ventilator op ware grootte, zoals {{ui:shape.fan}} in de vormenbibliotheek - de 5015-radiaalventilator of de 30 x 10 axiaalventilator; inlaat, uitlaat en schroefgaten kunnen naar buiten reiken om door een wand te snijden |
| `kiln_reference_image` | voegt een referentieafbeelding toe uit een afbeelding, zoals {{ui:import.referenceImage}}, of verplaatst, draait, kalibreert (twee punten van de afbeelding en hun werkelijke afstand), vervaagt of vergrendelt er een - een hulpmiddel dat nooit wordt geëxporteerd of geprint; `trace` maakt van het donkere of lichte deel een schetslichaam dat erop staat |
| `kiln_compare_picture` | vergelijkt de omtrek van het ontwerp vanaf één kant met een rechte foto van het onderdeel, gelegd als referentieafbeelding: een score, de verhoudingen, waar ze verschillen en een overlay-afbeelding |
| `kiln_measure_section` | meet op een doorsnedevlak tussen twee punten die op de contour snappen - wanddikte, spleten, passingen |
| `kiln_show_overhangs` | zet de overhangarcering aan of uit, stelt de hoek in en meldt per lichaam het oppervlak dat support nodig zou hebben |
| `kiln_estimate_print` | schat volume, gewicht en filament voor de selectie of het hele ontwerp: voor een massief lichaam en als grove schatting met wanden en infill zoals in het exportvenster |
| `kiln_check_clearance` | controleert vóór het printen welke onderdelen overlappen, elkaar raken of dichter bij elkaar komen dan een minimale speling (Speling controleren), ook de losse delen van één object |
| `kiln_printer_play` | leest, zet of wist de speling van de printer ({{ui:workspace.printerPlay}} in de instellingen) en legt de pastest neer die hem meet |
| `kiln_check_print` | controleert vóór het printen wat er mis zou gaan: te dunne wanden voor de nozzle, zwevende delen, weinig houvast op de plaat, overhangen en open meshes (Print controleren) |
| `kiln_check_layers` | snijdt de print in lagen en geeft per laag wat er mis zou gaan: overhangen, plekken zonder steun, bruggen, dunne wanden, kleine eilanden, een deel in het bed (Printanalyse) |
| `kiln_split_bolt` | deelt een schroef of draadeind in de lengte door de as en legt beide helften op hun snijvlak om te printen, desgewenst met centreerpennen |
| `kiln_add_reference_points` | markeert referentiepunten - op het midden, de hoeken of de randmiddens van objecten, of op exacte posities - waarop vormen snappen |
| `kiln_list_reference_points` | somt de referentiepunten op met hun id's en posities |
| `kiln_remove_reference_points` | verwijdert referentiepunten op id, of allemaal |
| `kiln_list_notes` | leest de notities van de gebruiker met hun tekst, het lichaam waaraan elke vastzit en of het een verzoek aan de AI is |
| `kiln_wait_for_notes` | wacht tot je bij een notitie {{ui:note.forAi}} aanvinkt en geeft het verzoek meteen door |
| `kiln_add_note` | zet een notitie op het model, vast aan een object of los op het bouwplaat |
| `kiln_update_note` | wijzigt een notitie of beantwoordt haar; een antwoord sluit het verzoek |
| `kiln_remove_notes` | verwijdert notities op id |
| `kiln_inspect_errors` | toont de laatste melding en de laatste fout, plus de meldingen en fouten van de sessie |
| `kiln_wrap_around_cylinder` | wikkelt een plat liggend lichaam, bijvoorbeeld een SVG of tekst, om een cilinder, naar buiten of naar binnen als gravure |
| `kiln_take_rotation_as_zero` | neemt de huidige stand van een gedraaid net als 0: het lichaam blijft staan, zijn hoeken zijn 0 |
| `kiln_texture_surface` | brengt een oppervlaktestructuur aan op een lichaam: groeven, kartel, honingraat of noppen, voor grip of voor het oog, en wijzigt of verwijdert die later |
| `kiln_simplify_mesh` | verlaagt het aantal driehoeken van een geïmporteerde mesh, tot een deel in procenten of tot een aantal driehoeken |
| `kiln_make_exact` | maakt van een geïmporteerde mesh een exact CAD-lichaam: vlakken, cilinders, kegels, bollen en tori worden echte vlakken, zodat randen netjes afronden en STEP ze draagt |
| `kiln_save_custom_shape` | bewaart lichamen als eigen vorm, op de server of in de browser, om ze in andere ontwerpen in te voegen |
| `kiln_list_custom_shapes` | somt de eigen vormen op de server en in de browser op |
| `kiln_insert_custom_shape` | voegt een eigen vorm in het geopende ontwerp in, desgewenst op een plek x/z |
| `kiln_delete_custom_shape` | verwijdert een eigen vorm; ingevoegde lichamen blijven staan |
| `kiln_show_workplane` | verbergt en toont de plaat met zijn raster, bijvoorbeeld voor een afbeelding van de onderkant (alleen de weergave) |
| `kiln_focus_mode` | zet de focusmodus aan en uit: verbergt de titelregel en de voettekst voor meer ruimte (alleen het kader van de editor) |
| `kiln_detail_level` | leest of zet het detailniveau van de editor of de schets: hoeveel hulpmiddelen rond het model worden getekend (alleen de weergave) |
| `kiln_set_section_view` | snijdt de weergave open langs een vlak om naar binnen te kijken (alleen de weergave, er wordt niets doorgesneden) |
| `kiln_measurements` | toont of verbergt de metingen van het meetlint en somt ze op met hun lengtes, en verbergt of toont de maten rond de selectie zoals [[Q]], en typt een lengte voor een ervan, die het lichaam aan het uiteinde verschuift zoals een klik op het getal |
| `kiln_measure_angle` | meet een hoek zoals de gradenboog: in het hoekpunt van drie punten of tussen twee platte vlakken, en toont hem in de weergave |
| `kiln_saved_view` | slaat de huidige weergave op onder de toets 7, 8, 9 of 0 en gaat ernaar terug, zoals Shift+toets en de toets (alleen de weergave); stelt ook de startweergave van nieuwe ontwerpen in |
| `kiln_build_plates` | toont, voegt toe, benoemt, ordent en verwijdert de bouwplaten, zet objecten op een plaat en verdeelt ze over de platen, zoals de platenbalk |
| `kiln_clear_history` | verwijdert definitief elke stap voor ongedaan maken, zoals de knop "Geschiedenis verwijderen" van de geschiedenisweergave; vereist `confirm: true` |
| `kiln_delete_history_steps` | verwijdert losse toestanden van de geschiedenis definitief, nooit de huidige, zoals de prullenbak naast een stap in de lijst van de geschiedenisweergave; vraagt `steps` en `confirm: true` |
| `kiln_list_backups` | toont de automatische back-ups (Eerdere versies) van het geopende ontwerp, of met `all: true` van alle ontwerpen in deze browser |
| `kiln_open_backup` | opent een back-up via zijn `id` als nieuw ontwerp, nooit gekoppeld aan het oorspronkelijke bestand |
| `kiln_set_history_view` | kijkt terug naar een eerdere toestand van het project, zoals de geschiedenisweergave (het echte ontwerp blijft onaangeroerd; gereedschappen die iets wijzigen wachten tot hij gesloten is) |
| `kiln_restore_from_history` | haalt objecten (ook onderdelen in groepen) uit een eerdere toestand als kopieën terug in het ontwerp, zoals „In het ontwerp halen” in de geschiedenisweergave - één stap die ongedaan maken terugneemt |
| `kiln_export_section_svg` | geeft de contouren op een doorsnedevlak terug als SVG op 1:1, van dezelfde lichamen als de export |
| `kiln_sketch_from_section` | maakt van de omtrekken op een doorsnedevlak een schets die op de doorsnede ligt: geopend in de editor om aan te passen, of meteen gebouwd als lichaam met een opgegeven hoogte |
| `kiln_export_drawing` | maakt de werkplaatstekening van de "2D"-export: drie aanzichten op 1:1 op een ISO-blad met buitenmaten en een tabel van de ronde boringen, als SVG-tekst of PDF |
| `kiln_export_mesh` | schrijft het bestand van het exportvenster als STL, 3MF, OBJ, SVG (bovenaanzicht, voetafdruk of zichtbare randen) of DXF voor lasersnijden, uit dezelfde lichamen; naar een pad op deze computer of als base64 |
| `kiln_save_project` | slaat het hele bewerkbare ontwerp op als .kiln-bestand op een pad op de computer waarop de MCP-server draait, zonder dialoog; een bestaand bestand wordt alleen met `overwrite` vervangen, het wordt via een tijdelijk bestand geschreven, en het doel van Ctrl+S in de editor blijft zoals het was |
| `kiln_open_project` | opent een opgeslagen .kiln-bestand vanaf een pad op de computer waarop de MCP-server draait als nieuw ontwerp, zoals wanneer je het bestand zelf opent; het nieuwe ontwerp is niet aan het bestand gekoppeld, wijzigingen schrijf je terug met `kiln_save_project` op hetzelfde pad met `overwrite` |
| `kiln_list_attachments` | toont de bestanden die aan het ontwerp hangen (naam, soort, grootte), zoals het paneel Bijlagen ze toont |
| `kiln_get_attachment` | leest één bijlage, de bytes als base64, zoals Downloaden in het paneel |
| `kiln_add_attachment` | voegt een bestand toe dat als base64 wordt gegeven, met de controles van het paneel; een naam die al bestaat wordt alleen met `replace` overschreven |
| `kiln_rename_attachment` | geeft een bijlage een andere naam; de inhoud blijft |
| `kiln_remove_attachment` | verwijdert een bijlage voorgoed; vraagt `confirm: true` |
| `kiln_set_workplane` | legt het werkvlak op een zijde van een lichaam of terug op de grondplaat, en verbergt of toont het |
| `kiln_capture_image` | maakt een afbeelding van de weergave: voorkant, bovenkant, zijkant, schuin vanuit een hoek en meer |

Zo kan de AI zichzelf controleren: hij maakt iets, maakt een afbeelding, kijkt en verbetert.

## Een voorbeeld

Je zegt: "Bouw een ronde doos van 60 mm doorsnede, 40 mm hoog met een wand van 2,5 mm, bovenaan open, plus een plat deksel met 'Thee' in een boog erop." De AI maakt de cilinders, holt er één uit, zet de gebogen tekst op het deksel en maakt aan het eind afbeeldingen om te zien of het past.

> **Tip:** Geef de AI concrete maten en vertel waar het onderdeel voor is ("houder voor een staaf van 12 mm, past op een Bambu Lab A1"). Dan neemt hij verstandiger beslissingen. En kijk mee terwijl hij bouwt: je kunt op elk moment zelf ingrijpen, want het is dezelfde editor.
