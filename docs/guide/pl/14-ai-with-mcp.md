---
title: Budowanie z AI (MCP)
summary: Jak asystent AI, taki jak Gemini, Claude albo Codex, tworzy i zmienia kształty, grupuje je i robi zdjęcia widoku w Twoim otwartym edytorze.
---

Kiln ma wbudowany serwer MCP. MCP to standard, przez który asystent AI może używać narzędzi w innych programach. Dzięki niemu klient AI, taki jak Gemini, Claude albo Codex, widzi otwartą kartę edytora i w niej pracuje: tworzy kształty, zmienia wymiary, grupuje, tnie, zaokrągla krawędzie, odczytuje scenę i robi zdjęcia widoku. Ty opisujesz część, AI ją buduje, a Ty patrzysz i w każdej chwili możesz się wtrącić.

Most między klientem AI a edytorem działa **lokalnie na Twoim komputerze**. Pamiętaj jednak: to, co odczytuje AI, czyli scena i zdjęcia widoku, trafia do dostawcy Twojego klienta AI, jak każde inne dane, które tam wpisujesz.

> **Ważne:** most MCP istnieje w serwerze deweloperskim, który uruchamiasz sam na swoim komputerze. Na kiln.example i w instalacjach ze statycznym hostingiem jest wyłączony. Kopia, którą hostujesz sam, na przykład obraz Docker na NAS-ie, może go włączyć z tokenem dostępu. Zobacz niżej „Kopia na NAS-ie albo serwerze”.

## Krok po kroku dla początkujących

Nie musisz w tym celu nic wiedzieć o programowaniu.

**Najkrótsza droga:** podaj swojej ulubionej AI adres projektu, `https://kiln.example/source`, i poproś: „Skonfiguruj Kiln na moim komputerze, żebym mógł budować z tobą modele 3D przez jego serwer MCP”. AI sama wszystko pobierze i zainstaluje, a potem powie, że skończyła. Działa to z AI, która potrafi pracować na Twoim komputerze, na przykład z kartą Code w aplikacji Claude, z Codexem, Antigravity albo Gemini CLI. Czat w przeglądarce tego nie zrobi, bo nie może niczego zainstalować na Twoim komputerze.

**Albo zrób to sam, w Windows z aplikacją Claude, w pięciu krokach:**

**1. Zainstaluj Kiln.** Otwórz menu Start, wpisz `PowerShell` i otwórz Windows PowerShell. Skopiuj ten wiersz, wklej go do okna prawym przyciskiem myszy i naciśnij Enter:

```powershell
irm https://kiln.example/download/scripts/windows-quickstart.ps1 | iex
```

Instaluje to, czego potrzebuje Kiln, pobiera Kiln do folderu `kiln` w Twoim folderze użytkownika (`C:\Users\<Twoja nazwa>\kiln`) i otwiera go w przeglądarce. Za pierwszym razem trwa to kilka minut.

![Windows PowerShell z wklejonym wierszem. Naciśnij Enter i gotowe.](still:ai-quickstart-powershell)

**2. Zostaw Kiln uruchomiony.** Kiln działa, dopóki okno PowerShella jest otwarte, a AI może budować tylko wtedy, gdy działa. Następnym razem kliknij zamiast tego dwukrotnie „Start Kiln” na pulpicie.

**3. Zainstaluj aplikację Claude.** Zainstaluj aplikację Claude dla Windows i zaloguj się. Karta Code z następnego kroku należy do płatnych planów Claude.

**4. Otwórz folder Kiln na karcie Code.** W aplikacji Claude przełącz się u góry na Code i wybierz folder `kiln` w swoim folderze użytkownika jako folder roboczy. Kiln ma już wszystko, czego Claude potrzebuje, żeby znaleźć jego narzędzia. Jeśli Claude zapyta, czy może używać serwera MCP „Kiln” z tego folderu, zezwól na to.

**5. Powiedz Claude, co ma zbudować.** Na przykład: „Użyj narzędzi kilna i zbuduj mi okrągłe pudełko o średnicy 60 mm i wysokości 40 mm, ze ścianką 2,5 mm”. Jeśli żaden edytor nie jest otwarty, Claude otworzy go w przeglądarce, zbuduje tam pudełko krok po kroku i zrobi zdjęcia, żeby sprawdzić swoją pracę. Ty patrzysz i w każdej chwili możesz sam coś zmienić.

**Na Macu** wygląda to tak samo, z tymi zmianami. W kroku 1 otwórz aplikację Terminal (naciśnij Cmd+spację, wpisz `Terminal` i naciśnij Enter), wklej ten wiersz i naciśnij Enter:

```bash
curl -fsSL https://kiln.example/download/scripts/mac-quickstart.sh | sh
```

Jeśli brakuje Gita lub Node.js, skrypt powie ci, co zainstalować (Gita oferuje macOS w oknie, Node.js jest instalatorem na nodejs.org); potem uruchom ten sam wiersz jeszcze raz. W kroku 2 skrót na pulpicie też nazywa się „Start Kiln”. W kroku 3 zainstaluj aplikację Claude na Maca.

> **Wskazówka:** Jeśli coś nie działa, powiedz Claude, co widzisz. Potrafi odczytać błąd i zwykle sam go naprawia. Jeśli w edytorze nic się nie dzieje, najpierw sprawdź, czy Kiln nadal działa (krok 2).

## Konfiguracja

1. Pobierz Kiln z [GitHuba](https://kiln.example/source) i uruchom go w folderze projektu poleceniem `npm run dev`. Musi być zainstalowany Node.js. W Windows zajmuje się tym wiersz szybkiego startu z README.
2. Otwórz kartę edytora, na przykład `http://127.0.0.1:3000/?editor=1`. Możesz to zostawić AI: gdy żaden edytor nie jest otwarty, pierwsze narzędzie, które go potrzebuje, uruchamia przeglądarkę z edytorem i czeka, aż się połączy. Działa to dla Kiln na Twoim własnym komputerze. Na kopii na NAS-ie albo serwerze edytor otwierasz sam. Ustaw `KILN_MCP_OPEN_EDITOR=0` dla serwera MCP, aby to wyłączyć.
3. Połącz swojego klienta AI z serwerem MCP. Klient uruchamia go sam poleceniem `node scripts/kiln-mcp-server.mjs`.

### Claude Code

Nic do instalowania: projekt zawiera plik `.mcp.json`, który rejestruje serwer, oraz umiejętność w `.claude/skills/kiln-mcp-skill`. Otwórz folder Kiln w Claude Code i poproś na przykład: „Use the Kiln MCP tools to list my open editors and inspect the scene.”

### Claude Desktop

Claude Desktop nie czyta plików projektu. Wpisz serwer w jego własnej konfiguracji. Jako wzoru użyj `docs/mcp/claude-desktop-config.example.json` z projektu, zastępując ścieżkę do skryptu pełną ścieżką na Twoim komputerze. Potem uruchom Claude Desktop ponownie.

### Codex

Skopiuj umiejętność z `docs/skills/kiln-mcp-skill` do folderu umiejętności Codexa, wpisz serwer w konfiguracji Codexa na podstawie `docs/mcp/codex-config.example.toml` i uruchom Codexa ponownie.

### Gemini i Antigravity

Antigravity sam wykrywa umiejętność obszaru roboczego w `.agents/skills/kiln-mcp-skill`. W Gemini CLI skopiuj umiejętność z `docs/skills/kiln-mcp-skill` do globalnego folderu umiejętności (`~/.gemini/skills/`), dodaj serwer do ustawień na podstawie `docs/mcp/gemini-config.example.json` i uruchom klienta ponownie.

Szczegółowe instrukcje dla każdego klienta są w [README na GitHubie](https://kiln.example/source/README.md#kiln-mcp-skill).

## Kopia na NAS-ie albo serwerze

Kopia, którą hostujesz sam, może pozwolić klientowi AI sterować przez sieć jej otwartymi edytorami. Domyślnie jest to wyłączone, bo kto może sterować mostem, może czytać i zmieniać otwarte projekty. Na serwerze ustaw `KILN_MCP_REMOTE` na `true` i `KILN_MCP_TOKEN` na sekret o długości co najmniej 16 znaków (dla obrazu Docker w `environment:` pliku compose, bez przebudowy). Otwórz kartę edytora tej kopii i zostaw ją otwartą, a klientowi MCP podaj adres i ten sam token: `KILN_URL=http://nas:3000` i `KILN_MCP_TOKEN=<token>`.

Tylko klient z tokenem może wypisywać edytory i nimi sterować. Strony edytora nie potrzebują tokena, ale liczą się tylko pod adresem albo nazwą, której może używać wyłącznie Twoja sieć (adres IP, nazwa bez kropki albo kończąca się na `.local` lub `.lan`). Prawdziwa domena za odwrotnym proxy trafia do `KILN_MCP_ALLOWED_HOSTS`. Używaj tego w sieci, której ufasz, a poza nią przez HTTPS. Szczegóły są w README.

## Co potrafi AI

AI pracuje tymi samymi funkcjami co Ty, tą samą drogą co Twoja praca w edytorze. Nowe funkcje Kiln od razu dostają swoje polecenie MCP. Narzędzia:

| Narzędzie | Co robi |
| --- | --- |
| `kiln_list_editors` | wypisuje otwarte karty edytora |
| `kiln_rename_project` | nadaje projektowi nazwę, jak ołówek obok nazwy projektu |
| `kiln_open_editor` | otwiera nową kartę edytora w domyślnej przeglądarce i czeka, aż się połączy (tylko na Twoim własnym komputerze) |
| `kiln_read_scene` | odczytuje scenę, zaznaczenie, jednostki i dokładne wymiary wszystkich obiektów |
| `kiln_list_objects` | wypisuje wszystkie obiekty z wymiarami, pozycją, obrotem i identyfikatorem |
| `kiln_select_objects` | zaznacza obiekty |
| `kiln_hide_others` | ukrywa wszystko poza zaznaczeniem lub podanymi obiektami, w jednym kroku cofania |
| `kiln_delete_objects` | usuwa obiekty |
| `kiln_move_object` | przenosi obiekt w inne miejsce na liście obiektów |
| `kiln_create_shape` | tworzy kształt: prostopadłościan, walec, tekst (także na łuku), gwint, koło zębate, bryłę ze szkicu i wszystkie pozostałe |
| `kiln_import_file` | importuje plik tak jak okno importu, kolorowy OBJ albo 3MF jako jedną bryłę na kolor, 3MF z kilkoma obiektami jako jedną bryłę na obiekt |
| `kiln_add_font` | dodaje własną czcionkę do tekstu z pliku TrueType, OpenType albo WOFF. Zostaje w przeglądarce, a projekt zachowuje tylko litery, których używa |
| `kiln_list_fonts` | wypisuje wbudowane i własne czcionki z identyfikatorem i nazwą |
| `kiln_import_mesh` | wprowadza siatkę trójkątów do projektu |
| `kiln_update_object` | zmienia wymiary, pozycję, kolor, nazwę, bryłę albo otwór i wszystko inne, co tworzy kształt, także krawędź liter tekstu |
| `kiln_align_objects` | wyrównuje obiekty względem siebie |
| `kiln_scale_objects` | skaluje obiekty o procent, razem albo każdy w miejscu albo do skali modelarskiej, np. 1:87 |
| `kiln_lay_flat` | kładzie obiekt jedną ścianą na płycie |
| `kiln_place_on_face` | odkłada obiekty na ścianę innego, także skośną, jak klawisz C |
| `kiln_perforate_face` | wycina wzór otworów w płaskiej ścianie albo dookoła ścianki walca, rury lub otworu. Otwory zostają otworami zgrupowanymi z bryłą |
| `kiln_thread_insert` | wykonuje otwór pod wtapianą wkładkę gwintowaną (od M2 do M8, 1/4-20 lub własny rozmiar) w płaskiej ścianie albo w zewnętrznej ściance walca lub rury, po sprawdzeniu, czy ścianka obok otworu i głębokość za nim wystarczają. Otwór zostaje otworem zgrupowanym z bryłą |
| `kiln_magnet_pocket` | wycina gniazdo na okrągły magnes (od 2 × 1 do 12 × 3 mm lub własny rozmiar) z węższym wgłębieniem na klej pod spodem w płaskiej ścianie lub zewnętrznej ściance walca albo rury, po tej samej kontroli, oraz to samo gniazdo naprzeciwko w przylegającej części; każde zostaje otworem zgrupowanym ze swoją częścią |
| `kiln_sweep_sketch` | prowadzi prostokątny albo okrągły przekrój wzdłuż ścieżki z punktów jako jedną dokładną bryłę. Zamknięta ścieżka daje pierścień |
| `kiln_push_face` | wypycha płaską ścianę na zewnątrz albo wycina w niej kieszeń, z odsunięciem od krawędzi i promieniem narożników. Nowa część to bryła ze szkicu zgrupowana z bryłą albo, z `separate`, osobna wolna bryła |
| `kiln_paint` | maluje części bryły własnymi kolorami do druku w wielu kolorach (Malowanie): wypełnienie ściany do ostrych krawędzi, okrągła plama albo lasso w płaskim widoku; gumka, usuń wszystko; zapisywane z bryłą i zapisywane w 3MF jako pomalowane ściany |
| `kiln_support_rib` | stawia cienkie żebro podporowe pod dolną ścianą części drukowanej pochyloną na krawędzi, z mostkami o wysokości jednej warstwy (Żebro podporowe) |
| `kiln_stencil_bridges` | utrzymuje części płyty z tekstem wyciętym na wylot, które by wypadły, mostkami zgrupowanymi z płytą, o podanej szerokości i wysokości (Mostki szablonu) |
| `kiln_mate_faces` | przykłada ścianę jednego obiektu do ściany drugiego, ściana do ściany, na równo albo dwie okrągłe ściany na jednej osi |
| `kiln_open_group` | otwiera grupę, żeby zmieniać jej części po kolei, także grupę wewnątrz otwartej |
| `kiln_close_group` | zamyka ją z powrotem („Gotowe”) albo anuluje |
| `kiln_add_to_group` | wkłada osobne obiekty do grupy bez jej otwierania |
| `kiln_take_out_of_group` | wyjmuje jedną część z grupy bez jej otwierania |
| `kiln_group_objects` | grupuje obiekty |
| `kiln_ungroup_objects` | rozwiązuje grupy |
| `kiln_boolean_cut` | wycina otworami materiał z brył |
| `kiln_intersect_objects` | zostawia tylko to, co obiekty mają wspólnego (część wspólna) |
| `kiln_hull_objects` | owija obiekty jedną wypukłą bryłą, jak folią termokurczliwą (otoczka) |
| `kiln_cookie_cutter` | robi z obiektów foremkę do ciastek: ściankę z ostrzem i kołnierz wokół odbitego konturu (Foremka do ciastek) |
| `kiln_flexi_joints` | tnie płaską bryłę na ogniwa z przegubami drukowanymi w miejscu, które wychylają się na boki (Przeguby flexi) |
| `kiln_make_lid` | robi pokrywkę do bryły otwartej u góry: wciskaną, nakładaną albo płaską, z wybranym pasowaniem (Pokrywka) |
| `kiln_make_mold` | tworzy formę albo matrycę z wzorca: dwuczęściową formę do odlewania, skrzynkę do silikonu, formę otwartą albo stempel i matrycę do cienkiego materiału (Forma i matryca) |
| `kiln_make_cable_channel` | prowadzi okrągły kanał na kabel przez bryłę, od wejścia do wyjścia, i sam znajduje drogę łagodnymi łukami (Kanał na kabel) |
| `kiln_loft_sketches` | łączy dwie bryły ze szkicu w przejście od jednego konturu do drugiego (Przejście między szkicami) |
| `kiln_separate_parts` | rozdziela kształt na jego luźne części, bryłę ze szkicu na jedną bryłę na kontur |
| `kiln_split_objects` | przecina bryły albo otwory na dwie części płaszczyzną |
| `kiln_list_edges` | wypisuje prawdziwe krawędzie CAD obiektu |
| `kiln_apply_edge_treatment` | fazuje albo zaokrągla wybrane krawędzie |
| `kiln_hollow_object` | drąży bryłę z równą ścianką |
| `kiln_cut_out` | wycina jedną bryłę z drugiej, aby do siebie pasowały: część zostaje, kopia powiększona o luz jest odejmowana od drugiej bryły |
| `kiln_punch` | wykrawa zarys jednej bryły, widziany wzdłuż x, y lub z, na wylot przez drugą; stempel zostaje i nie musi jej dotykać |
| `kiln_offset_object` | odsuwa wszystkie ściany bryły na luz pasowania: powiększa lub zmniejsza ją albo dodaje powiększoną kopię jako otwór albo przesuwa tylko boki |
| `kiln_list_faces` | wypisuje ściany dokładnej bryły |
| `kiln_delete_faces` | usuwa ściany i zamyka lukę |
| `kiln_array_objects` | powiela w rzędzie, w siatce albo na okręgu |
| `kiln_bundle_objects` | łączy obiekty w zestaw jak Ctrl+B: poruszają się razem, zachowują kolor i rodzaj, a w eksporcie wychodzą osobno |
| `kiln_layer_text` | zmienia tekst w stos warstw do druku wielokolorowego (litery, szersze obrzeża, płytka bez otworów) albo buduje stos ponownie, z otworem na kółko do kluczy, narożnikami dla każdej warstwy i zaokrągloną lub sfazowaną krawędzią liter. Z listą imion jedna plakietka na imię; `flush` zatapia warstwy w dolnej, tak że wszystkie kolory kończą się na jednej płaskiej powierzchni (true, false lub głębokość 0,2 do 5 mm) |
| `kiln_text_block` | tworzy blok tekstu: tekst staje się pierwszym z kilku wierszy, każdy osobnym tekstem pod poprzednim, wyrównanych do lewej, do środka lub do prawej, każdy wiersz tej samej wielkości lub mniejszy |
| `kiln_layer_icon` | zmienia ikonę SVG (tekst pliku albo wyciągniętą bryłę ze szkicu) w warstwową plakietkę z ikoną do druku wielokolorowego (ikona, szersze obrzeża, płytka bez otworów) albo buduje ją ponownie z nową szerokością lub warstwami. Z liczbą wypełnia płytę kopiami; `flush` zatapia warstwy w dolnej, tak że wszystkie kolory kończą się na jednej płaskiej powierzchni (true, false lub głębokość 0,2 do 5 mm) |
| `kiln_create_qr_code` | tworzy kod QR z tekstu lub adresu strony, jak {{ui:shape.qrCode}} w bibliotece kształtów: sam kod, wypukły na płytce albo grawerowany, z korekcją błędów, szerokością, wysokością, strefą ciszy i na życzenie jako otwór; ostrzega, gdy moduł jest mniejszy niż 0,8 mm |
| `kiln_create_sbc_board` | wstawia płytkę SBC w rzeczywistym rozmiarze, jak {{ui:shape.sbcBoard}} w bibliotece kształtów: Raspberry Pi 5, 4, 3 B+, Zero 2 W lub BIGTREETECH Pi, z otworami i złączami, luzem wokół złączy na krawędzi, położeniem i jako otwór do wycięcia obudowy |
| `kiln_create_fan` | wstawia wentylator w rzeczywistym rozmiarze, jak {{ui:shape.fan}} w bibliotece kształtów: promieniowy 5015 lub osiowy 30 x 10; wlot, wylot i otwory na śruby mogą wystawać, by przeciąć ścianę |
| `kiln_reference_image` | dodaje obraz referencyjny ze zdjęcia, jak {{ui:import.referenceImage}}, albo przesuwa, obraca, kalibruje (dwa punkty obrazu i ich rzeczywista odległość), rozjaśnia lub blokuje go - pomoc, która nigdy nie jest eksportowana ani drukowana; `trace` zamienia jego ciemną lub jasną część w bryłę szkicu stojącą na nim |
| `kiln_compare_picture` | porównuje obrys projektu widziany z jednej strony z prostym zdjęciem części położonym jako obraz referencyjny: wynik, proporcje, gdzie się różnią, i obraz nakładki |
| `kiln_measure_section` | mierzy na płaszczyźnie cięcia między dwoma punktami przyciąganymi do konturu: grubość ścianek, szczeliny, pasowania |
| `kiln_show_overhangs` | włącza albo wyłącza kreskowanie nawisów, ustawia kąt i podaje dla każdej bryły powierzchnię, która wymagałaby podpór |
| `kiln_estimate_print` | szacuje objętość, masę i filament dla zaznaczenia albo całego projektu: dla pełnej bryły oraz zgrubnie ze ściankami i wypełnieniem, jak okno eksportu |
| `kiln_check_clearance` | sprawdza przed drukiem, które części nachodzą na siebie, stykają się lub są bliżej niż minimalny luz, także osobne części jednego obiektu |
| `kiln_printer_play` | odczytuje, ustawia lub czyści luz drukarki ({{ui:workspace.printerPlay}} w ustawieniach) i kładzie test pasowania, który go mierzy |
| `kiln_check_print` | sprawdza przed drukiem, co poszłoby źle: zbyt cienkie ścianki dla dyszy, części w powietrzu, mały styk z płytą, nawisy i otwarte siatki |
| `kiln_check_layers` | tnie wydruk na warstwy i warstwa po warstwie wymienia, co pójdzie źle: nawisy, miejsca bez podparcia, mosty, cienkie ścianki, małe wyspy, część w stole (Analiza wydruku) |
| `kiln_split_bolt` | dzieli śrubę lub pręt gwintowany wzdłuż przez oś i kładzie obie połowy na powierzchni cięcia do druku, opcjonalnie z kołkami ustalającymi |
| `kiln_add_reference_points` | stawia punkty odniesienia (na środku, narożnikach albo środkach krawędzi obiektów albo w dokładnych pozycjach), do których przyciągają się kształty |
| `kiln_list_reference_points` | wypisuje punkty odniesienia z identyfikatorami i pozycjami |
| `kiln_remove_reference_points` | usuwa punkty odniesienia według identyfikatora albo wszystkie |
| `kiln_list_notes` | czyta notatki użytkownika z ich tekstem, bryłą, do której każda jest przypięta, i informacją, czy to prośba do AI |
| `kiln_wait_for_notes` | czeka, aż zaznaczysz {{ui:note.forAi}} przy notatce, i od razu przekazuje prośbę |
| `kiln_add_note` | stawia notatkę na modelu, przypiętą do obiektu lub swobodnie na płycie |
| `kiln_update_note` | zmienia notatkę lub na nią odpowiada; odpowiedź zamyka prośbę |
| `kiln_remove_notes` | usuwa notatki według identyfikatora |
| `kiln_inspect_errors` | pokazuje ostatni komunikat i ostatni błąd oraz komunikaty i błędy sesji |
| `kiln_wrap_around_cylinder` | owija leżącą płasko bryłę, na przykład SVG albo tekst, wokół walca, na zewnątrz albo do wewnątrz jako grawer |
| `kiln_take_rotation_as_zero` | przyjmuje obecne położenie obróconej siatki jako zero: bryła zostaje na miejscu, jej kąty wynoszą 0 |
| `kiln_texture_surface` | nakłada na bryłę teksturę powierzchni: rowki, radełkowanie, plaster miodu albo wypustki, dla lepszego chwytu albo wyglądu, a później ją zmienia albo usuwa |
| `kiln_simplify_mesh` | zmniejsza liczbę trójkątów zaimportowanej siatki, do odsetka w procentach albo do liczby trójkątów |
| `kiln_make_exact` | zamienia zaimportowaną siatkę w dokładną bryłę CAD: płaszczyzny, walce, stożki, kule i torusy stają się prawdziwymi ścianami, krawędzie zaokrąglają się czysto, a STEP je niesie |
| `kiln_save_custom_shape` | zachowuje bryły jako własny kształt, na serwerze albo w przeglądarce, żeby wstawiać je do innych projektów |
| `kiln_list_custom_shapes` | wypisuje własne kształty na serwerze i w przeglądarce |
| `kiln_insert_custom_shape` | wstawia własny kształt do otwartego projektu, jeśli chcesz, w miejscu x/z |
| `kiln_delete_custom_shape` | usuwa własny kształt. Wstawione bryły zostają |
| `kiln_show_workplane` | ukrywa i pokazuje płytę z siatką, na przykład do zdjęcia spodu (tylko widok) |
| `kiln_focus_mode` | włącza i wyłącza tryb skupienia: ukrywa wiersz tytułu i stopkę, by zyskać miejsce (tylko ramka edytora) |
| `kiln_detail_level` | odczytuje lub ustawia poziom szczegółów edytora albo szkicu: ile pomocy jest rysowanych wokół modelu (tylko widok) |
| `kiln_set_section_view` | rozcina widok wzdłuż płaszczyzny, żeby zajrzeć do środka (tylko widok, nic nie jest cięte) |
| `kiln_measurements` | pokazuje lub ukrywa pomiary narzędzia Zmierz i wypisuje je z ich długościami, oraz ukrywa lub pokazuje wymiary wokół zaznaczenia jak [[Q]], a także wpisuje długość dla jednego z nich, co przesuwa bryłę na jego końcu jak kliknięcie liczby |
| `kiln_measure_angle` | mierzy kąt jak kątomierz: w wierzchołku z trzech punktów lub między dwiema płaskimi ścianami, i pokazuje go w widoku |
| `kiln_saved_view` | zapisuje bieżący widok pod klawiszem 7, 8, 9 lub 0 i do niego wraca, jak Shift+klawisz i sam klawisz (tylko widok); ustawia też widok startowy nowych projektów |
| `kiln_build_plates` | wyświetla, dodaje, nazywa, porządkuje i usuwa stoły robocze, przenosi obiekty na stół i rozkłada je na stołach, jak pasek stołów |
| `kiln_clear_history` | usuwa na dobre wszystkie kroki cofania, tak jak przycisk „Usuń historię” w widoku historii. Wymaga `confirm: true` |
| `kiln_delete_history_steps` | trwale usuwa pojedyncze stany historii, nigdy bieżący, jak kosz obok kroku na liście widoku historii; wymaga `steps` i `confirm: true` |
| `kiln_list_backups` | wyświetla automatyczne kopie (Wcześniejsze wersje) otwartego projektu, a z `all: true` wszystkich projektów w tej przeglądarce |
| `kiln_open_backup` | otwiera kopię po jej `id` jako nowy projekt, nigdy niepowiązany z oryginalnym plikiem |
| `kiln_set_history_view` | pokazuje wcześniejszy stan projektu, jak widok historii (prawdziwy projekt zostaje nietknięty, a narzędzia zmieniające czekają, aż widok zostanie zamknięty) |
| `kiln_restore_from_history` | przywraca obiekty (także części wewnątrz grup) z wcześniejszego stanu do projektu jako kopie, jak przycisk Przywróć do projektu w widoku historii. To jeden krok, który cofanie wycofuje |
| `kiln_export_section_svg` | zwraca kontury na płaszczyźnie cięcia jako SVG w skali 1:1, z tych samych brył co eksport |
| `kiln_sketch_from_section` | tworzy szkic z konturów na płaszczyźnie cięcia, leżący na przekroju: otwarty w edytorze do zmiany albo od razu zbudowany jako bryła o podanej wysokości |
| `kiln_export_drawing` | tworzy rysunek warsztatowy eksportu „2D”: trzy widoki w skali 1:1 na arkuszu ISO z wymiarami gabarytowymi i tabelą okrągłych otworów, jako tekst SVG albo PDF |
| `kiln_export_mesh` | zapisuje plik okna eksportu jako STL, 3MF, OBJ, SVG (widok z góry, ślad albo widoczne krawędzie) albo DXF do cięcia laserem, z tych samych brył, do ścieżki na tym komputerze albo jako base64 |
| `kiln_save_project` | zapisuje cały edytowalny projekt jako plik .kiln pod ścieżką na komputerze, na którym działa serwer MCP, bez okna dialogowego; istniejący plik jest zastępowany tylko z `overwrite`, zapis idzie przez plik tymczasowy, a cel Ctrl+S w edytorze pozostaje bez zmian |
| `kiln_open_project` | otwiera zapisany plik .kiln spod ścieżki na komputerze, na którym działa serwer MCP, jako nowy projekt, tak jak przy samodzielnym otwarciu pliku; nowy projekt nie jest powiązany z plikiem, więc zmiany zapisuje z powrotem `kiln_save_project` pod tę samą ścieżkę z `overwrite` |
| `kiln_list_attachments` | wypisuje pliki dołączone do projektu (nazwa, typ, rozmiar), tak jak pokazuje je panel Załączniki |
| `kiln_get_attachment` | odczytuje jeden załącznik, jego bajty jako base64, jak pobieranie w panelu |
| `kiln_add_attachment` | dołącza plik podany jako base64, z kontrolami panelu; nazwa już dołączona jest nadpisywana tylko z `replace` |
| `kiln_rename_attachment` | nadaje załącznikowi inną nazwę; zawartość zostaje |
| `kiln_remove_attachment` | usuwa załącznik na zawsze; wymaga `confirm: true` |
| `kiln_set_workplane` | kładzie płaszczyznę roboczą na boku bryły albo z powrotem na płycie bazowej oraz ją ukrywa lub pokazuje |
| `kiln_capture_image` | robi zdjęcie widoku: z przodu, z góry, z boku, ukośnie od narożnika i inne |

Dzięki temu AI może sprawdzać samo siebie: tworzy coś, robi zdjęcie, patrzy i poprawia.

## Przykład

Mówisz: „Zbuduj mi okrągłe pudełko o średnicy 60 mm i wysokości 40 mm ze ścianką 2,5 mm, otwarte u góry, oraz płaską pokrywkę z napisem »Herbata« na łuku”. AI tworzy walce, drąży jeden z nich, kładzie napis na łuku na pokrywce, a na końcu robi zdjęcia, żeby sprawdzić, czy pasuje.

> **Wskazówka:** podawaj AI konkretne wymiary i mów, do czego służy część („uchwyt na pręt 12 mm, pasuje do Bambu Lab A1”). Wtedy podejmuje rozsądniejsze decyzje. I patrz, jak buduje: w każdej chwili możesz wtrącić się sam, bo to ten sam edytor.
