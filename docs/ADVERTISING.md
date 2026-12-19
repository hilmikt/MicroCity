# Advertising in MicroCity

Platform rules checked against the official YouTube documentation on **19 December 2026**. The Playables program changes often. Check the linked pages again before acting on anything here.

**Short version:** MicroCity ships with advertising switched off. There are no ads, no ad buttons, no placeholders and no third-party ad code. The code needed to use YouTube's own rewarded ads is in place and tested, and it stays inactive until the channel is accepted for Playables monetization.

## 1. Current Playables advertising rules

- Only ads provided through YouTube are allowed. The requirements say a game must not show in-game advertising of any kind through services outside the platform.
- **Pre-roll ads** are run by YouTube before a game starts. Games do not control them and they cannot be turned off.
- **Interstitial ads** are requested by the game with `ytgame.ads.requestInterstitialAd()`. They belong at natural breaks and must not grant rewards. The documentation gives no numeric frequency cap. YouTube decides whether anything is shown.
- **Rewarded ads** are requested with `ytgame.ads.requestRewardedAd(rewardId)`.
- Ads appear in the YouTube app on Android and iOS. YouTube Premium members do not see them.

Sources: [monetization reference](https://developers.google.com/youtube/gaming/playables/reference/monetization), [monetization requirements](https://developers.google.com/youtube/gaming/playables/certification/requirements_monetization), [monetization FAQ](https://developers.google.com/youtube/gaming/playables/support/monetization_faq).

## 2. Official status of rewarded ads

Rewarded ads are an official SDK feature. `requestRewardedAd` takes a reward ID and resolves to `true` when the reward was earned and `false` when it was not. It rejects when the request fails.

Conditions from the documentation:

- The player must choose to watch. An ad must never start by itself.
- The button must say clearly what the player gets.
- Progress must never depend on watching an ad.
- The reward must have value only inside the game. Coins are the example YouTube gives.

Monetization as a whole is in beta. Having the function in the SDK does not mean a channel may earn from it.

## 3. Methods that are permitted

| Method | Who controls it | Used by MicroCity |
| --- | --- | --- |
| YouTube pre-roll | YouTube | Nothing to do |
| `requestInterstitialAd` | Game asks, YouTube decides | Not implemented, see section 8 |
| `requestRewardedAd` | Player chooses, YouTube decides | Implemented, switched off |

## 4. Methods that are restricted

These are not allowed and are not in this project:

- Third-party ad networks or SDKs of any kind, including AdMob, AdSense for Games, Unity Ads and AppLovin.
- Banners, sponsored content or cross-promotion delivered from outside YouTube.
- External links, share prompts or any network call to a service other than the SDK.
- Simulated ads. MicroCity also never shows a fake ad in development. The mock provider used by the tests shows nothing.

`npm run check:bundle` fails if the bundle contains a known ad SDK, an external address or a blocked browser API.

## 5. Required approvals

All of these need the channel owner. None can be done from code.

1. **Access to Playables.** Publishing is by invitation. Apply with the [interest form](https://docs.google.com/forms/d/e/1FAIpQLSdvdQ0lgIq2369aemj1O6w8R8FwGn9O5ARRGODDDUbVINCRJQ/viewform).
2. **Monetization eligibility.** The FAQ states 500 subscribers and 100,000 Playables play hours in the last 365 days. Eligible channels are contacted by email.
3. **Playables Monetization Addendum.** A legal agreement that the channel owner has to accept.
4. **AdSense for YouTube** linked to the channel. The FAQ states a 55% revenue share and a $100 payment threshold.
5. **Review.** Every release is reviewed, including the one that turns ads on.

## 6. Provider configuration

- Ad formats are switched on per game in the [developer portal](https://www.youtube.com/playables_portal).
- No keys, ad unit IDs or secrets are needed. Nothing has to be stored in this repository.
- The reward IDs live in `src/platform/ads/AdConfig.ts`. YouTube requires them to be unique, stable and free of player data.

| Reward ID | Name | Effect |
| --- | --- | --- |
| `microcity-construction-boost-v1` | Extra Crew | Construction is twice as fast for 12 game hours |
| `microcity-small-grant-v1` | Sponsor Grant | A small cash payment that fits the current stage |
| `microcity-production-boost-v1` | Busy Season | Shops and industry earn 20% more for 12 game hours |
| `microcity-resource-package-v1` | Supply Drop | Fills the food stores |

## 7. How to switch rewarded ads on later

The game rules, the request flow and the limits are finished. The buttons are deliberately missing, because a button that cannot work would be a placeholder.

1. Complete every approval in section 5.
2. Read the current monetization reference again and compare it with `src/platform/ads/AdProvider.ts` and `src/platform/ytgame.d.ts`.
3. Add the offers to the interface. A good place is a section in `src/ui/panels/economy.ts`. Build it from `game.ads.offers()`, which returns an empty list whenever ads are unavailable, so the section disappears by itself. Each button needs an ad label, the name of the reward and its effect. Call `game.ads.watch(kind)` from the button's click and nowhere else.
4. Show a short neutral message for the results `not_earned` and `failed`. Never blame the player and never block progress.
5. Set `enabled: true` in `src/platform/ads/AdConfig.ts`.
6. Turn on rewarded ads for the game in the developer portal.
7. Run `npm run verify`, upload the bundle, and test with the official [Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite) and on a real phone. During an ad YouTube pauses the game through `onPause`, which MicroCity already handles.
8. Submit the release for review.

How the code is organized:

| File in `src/platform/ads/` | Purpose |
| --- | --- |
| `AdConfig.ts` | Master switch, cooldown, session limit and the list of offers |
| `AdEligibility.ts` | Decides whether an offer may be shown right now |
| `AdProvider.ts` | `PlayablesAdProvider` (official API), `NullAdProvider` (no ads), `MockAdProvider` (tests only) |
| `RewardedAdService.ts` | One request from start to finish. Grants at most one reward for each request |
| `AdManager.ts` | What the game uses. Picks the provider and applies rewards through normal game rules |

Safeguards covered by `tests/unit/ads.test.ts`: nothing is offered while ads are off or unsupported, a reward is granted only when the host reports `true`, never twice for one request, and never after an error. A cooldown of five minutes and a limit of six ads per session apply.

## 8. Current status

| Item | Status |
| --- | --- |
| Ads shown in MicroCity | None |
| `AD_CONFIG.enabled` | `false` |
| Rewarded ads | Logic and tests complete. No buttons. Waiting for the approvals in section 5 |
| Interstitial ads | Not implemented. A natural break would be the stage celebration. Left out on purpose because interruptions need real player data to judge |
| Third-party ad code | None |
| Tested with real ads | No. This is only possible inside YouTube with an approved channel |
