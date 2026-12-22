# MicroCity on itch.io

Everything needed for the itch.io page. Every picture is taken from the game itself, at the size noted.

| File | Use on itch.io | Size |
| --- | --- | --- |
| `cover.png` | Cover image | 1260x1000 (the 630x500 shape itch.io asks for, at double size) |
| `logo.png` | Banner, in Edit theme | 698x201, transparent |
| `icon.png` | Profile picture or social icon, if wanted | 512x512 |
| `screenshots/` | Screenshots, in order | 1920x1080, phone 1170x2532 |

## The game file

Run `npm run package:web`. It writes `release/microcity-web-<version>.zip` with `index.html` at the top level and relative paths, as itch.io needs. 14 files, about 1.7 MB.

## Settings on the upload page

- Kind of project: **HTML**
- Upload the ZIP and tick **This file will be played in the browser**
- Embed options: **Embed in page**, viewport **1280 x 720**, tick **Mobile friendly** (orientation: Default), tick **Fullscreen button**, leave **Click to launch** on
- Classification: Games. Genre: **Simulation**. Release status: **Released**
- Pricing: **No payments** or **$0 or donate**, as you prefer
- Tags: city builder, pixel art, isometric, simulation, management, cozy, relaxing, singleplayer, mobile, casual
- AI generation disclosure: itch.io asks whether generative AI was used. This game's code, and the programs that draw its art and compose its music and sounds, were written with an AI assistant (Claude). No image or music generator was used. Answer the question to match that.
- Edit theme: dark background `#1d2244`, text `#fff4cf`, links and buttons `#e0883c`, banner `logo.png`

## Short description (tagline)

A cozy pixel-art city builder: grow a tiny town into a glowing metropolis.

## Description

MicroCity is a cozy isometric pixel-art city builder. Start with a Town Hall, one short road and $10,000, then grow a quiet settlement into a glowing metropolis of 25,000 people.

**Build and balance.** Homes, farms, shops, factories, services and parks. Keep citizens happy with food, water, power, jobs, healthcare and clean streets. Prices move with supply and demand, and a city in trouble can always recover.

**A city that lives.** Cars, people and boats fill the streets and water. Days turn to night, seasons change, and rain, storms and snow roll in. Citizens ask for things, a lost cat needs finding, and 16 building combos wait to be discovered.

**Five maps.** Green Valley, River Delta, Coral Island, Golden Desert and Snowy Peaks, each with its own strengths. Lay bridges across the water and raise six grand landmarks phase by phase, from a giant Ferris wheel to a rocket launch site.

**A new challenge every day.** Each day brings a short game with its own rules and bonus. Earn stars and medals, and spend them on permanent bonuses for every new city. Missed a day? The last seven stay open.

**Plays anywhere.** Mouse, keyboard or touch, portrait or landscape, phone to wide screen. Progress saves in your browser. No ads, no purchases.

**Controls:** drag to move the map, scroll or pinch to zoom, tap or click to build. Keyboard: arrows or WASD to move, `B` to build, `R` to turn, `1` `2` `3` for speed, `Space` to pause, `Esc` for back.

Made with Phaser. All art, music and sound effects were made for this game.
