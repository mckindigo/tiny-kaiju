# Tiny Kaiju

An idle / tycoon game you can play in the browser or add to an iPhone home screen. Raise a baby monster from egg to city-stomper, feed it toward a fire, ice, or robo path, and watch it grow through Village, Town, City, and Metropolis.

**Play:** [https://mckindigo.github.io/tiny-kaiju/](https://mckindigo.github.io/tiny-kaiju/)

## Add to an iPhone home screen

1. Open the link in **Safari** (not Chrome or a Twitter / in-app browser).
2. Tap the **Share** button.
3. Tap **Add to Home Screen**.
4. Tap **Add**.

The game works offline after that first visit.

## Features (v0.1)

- Tap the egg to hatch, then tap the city to stomp buildings for cash
- Feed your kaiju, train stomp / tail swipe / element breath, and hire minions
- Evolution stages: egg, hatchling, juvenile, giant, mega
- Fire, ice, and robo paths based on what you feed it
- Bigger cities with tougher buildings, better payouts, and a military that fights back
- Offline earnings (capped at 3 hours) with a "while you were away" popup
- Prestige: lay a new egg and keep a permanent multiplier
- Progress saves in this browser
- Mute toggle and short stomps / roars made with the Web Audio API

## Run locally

No build step. From this folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

Font: [Baloo 2](https://fonts.google.com/specimen/Baloo+2) by Ek Type, SIL Open Font License 1.1 (see `fonts/OFL.txt`).
