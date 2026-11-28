# App Store listing

- `metadata/<locale>/` — name, subtitle, keywords, promo text and description in fastlane's layout
  (`fastlane deliver` can upload them). English (en-US) and Russian (ru) so far.
- `screenshots/<locale>/` — iPhone 6.9" (1320×2868) and iPad 13" (2064×2752). Made by
  `scripts/build-shots.sh` from raw simulator pictures and `screenshots/captions.tsv`.
- Icon: `scripts/build-icon.sh` → `ios/App/Sources/Assets.xcassets`.
- `aso/` — the keyword research (2026-11-27) behind the name, subtitle and keywords.

## What the research says (2026-11-27)

US: strategy searches are walls. "civilization", "civ", "4x strategy" are crowded (10–19 apps
with the phrase in their name) or owned by Civilization, Polytopia, Forge of Empires. Apple's
popularity index puts every candidate at its floor (≤ 5): "turn based strategy", "offline strategy
games", "freeciv", even "civilization games". Only "offline games" (72) and "polytopia" (59) are
in Apple's top 500 game searches. Search alone will not carry the game in the US; expect tens to
a few hundred impressions a month there, and plan outside traffic (Reddit r/4Xgaming, r/iosgaming,
the Freeciv community, YouTube).

Russian: real gaps on the first screen. "пошаговые игры" (autocomplete demand 82), "пошаговая
стратегия" (88), "стратегии без интернета" (64) show 1–2 relevant apps out of 12, the rest filler,
and none has the phrase in its name. Apple has no index for Russia (no search ads there), so the
size is unknown. Note: Google serves no ads in Russia and App Store purchases there are hardly
possible since 2022, so Russian players in Russia bring ratings, not money. The ru listing also
serves Kazakhstan, Belarus and other Russian-speaking stores, where both work.

Not used, on purpose: "civilization" / "civ" / "цивилизация" (another game's brand; App Store rule
2.3.7), "age of empires" style names. "freeciv" is in the name because the game is built on it.

## Name

"Freeciv 1" (chosen 2026-11-28): its first word is what people type ("freeciv", autocomplete 48 in the US, 38 in Russia), and the only other app with it is "Freeciv Go". In Russian the name carries the exact gap phrase "пошаговая стратегия". Before that, "Diorama Empires" was free; "Civ1.exe" was rejected as another game's brand.
"Pocket Empires" is taken (Nov 2026), "Epochs …" is crowded with new apps.
Keywords change only with an app update: re-run the research a month after launch.
