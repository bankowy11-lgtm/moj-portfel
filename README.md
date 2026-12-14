# Mój portfel

Mobilna aplikacja (PWA) do śledzenia portfela akcji: wartość, zysk, wykresy, ocena portfela, doradca i wiadomości.

**Adres:** https://bankowy11-lgtm.github.io/moj-portfel/

## Instalacja na telefonie
- **Android (Chrome):** otwórz adres → menu ⋮ → „Dodaj do ekranu głównego” / „Zainstaluj aplikację”.
- **iPhone (Safari):** otwórz adres → Udostępnij → „Do ekranu początkowego”.

## Dane (`data/`)
| Plik | Co zawiera | Kto aktualizuje |
|---|---|---|
| `portfel.json` | pozycje: ilość, cena średnia, koszt w PLN, gotówka | Ty (po każdej transakcji) |
| `ceny.json` | ostatnie kursy i kursy walut NBP | GitHub Actions, 3× dziennie |
| `historia.json` | wartość obecnego składu portfela w ostatnim roku | GitHub Actions |
| `news.json` | wiadomości o spółkach | GitHub Actions (Google News) + Claude |
| `doradca.json` | komentarz doradcy i ważne daty | Claude |

Ręczne odświeżenie: zakładka **Actions → Aktualizacja kursów → Run workflow**.

> Repozytorium jest publiczne – każdy, kto zna adres, widzi zawartość `data/portfel.json`.
> To analiza, a nie rekomendacja inwestycyjna.
