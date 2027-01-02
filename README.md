# portfolio
Osobný portfólio tracker (PWA) – iba kód aplikácie, žiadne osobné dáta

## Funkcie
- Grafitová čierna minimalistická téma (v2.0): farebne odlíšené ETF (modrá),
  akcie (fialová) a krypto/BTC (jantárová), donut zloženia, vyhľadávanie
  a filtre pozícií, zoradenie, rolling sumy, detail aktíva v bottom sheete
  (loty + časový test), sidebar na iPade/desktope a dock na iPhone.
- Záložky Prehľad / ETF a akcie / Bitcoin (Trezor, ručné zadávanie).
- Import Revolut výpisov akcií a ETF: Account Statement PDF, CSV alebo vložený text.
  Pred importom sa zobrazí náhľad počtov; import len dopĺňa nové transakcie,
  duplicity sa rozpoznajú odtlačkom transakcie a preskočia. Pred importom sa
  uloží záloha dát (obnovenie v nastaveniach). Dáta z Trezoru import nemení.
- Poplatky obchodov (Fees + Commission) a custody fee sa započítavajú.
- Typ ETF/akcie sa určuje podľa známeho zoznamu UCITS ETF a dá sa ručne
  prepnúť pri pozícii; voľba sa uloží.
- Ceny ETF/akcií sa načítavajú z `prices.json` (aktualizuje GitHub Actions bot
  podľa `tickers.json`), BTC cena z CoinGecko, voliteľne Twelve Data.
  Zoznam tickerov pre bota je v nastaveniach aplikácie na skopírovanie
  do `tickers.json`.
- FIFO predaje, časový test a oslobodenie (CZ/SK), čisté vklady, dividendy,
  poplatky a zloženie portfólia.

## Testy
`node tests/parser.test.mjs` – syntetické testy parserov PDF textu a CSV,
deduplikácie, FIFO a klasifikácie. Žiadne osobné údaje.
