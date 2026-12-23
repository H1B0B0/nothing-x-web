# Editing advanced EQ profiles in the browser

## What the controls do

**Réglages** opens the same editor for a reported fixed eight-band profile and for a local copy. When advanced mode is off on a compatible model, expand **Préparer un profil local**, edit the profile and save it under **Mes profils et QR codes**. Switch advanced mode on and load the saved profile to review the change. On a writable model, only **Appliquer** sends the selected bands. The existing model, firmware, state and readback checks still apply.

The numeric fields accept fractional gain, frequency and Q. Confirm with Enter or leave the field. An out-of-range value restores the previous value. The chart compares the draft against the initial curve. Up to 32 draft states are kept in memory, separate from the named profiles in local storage. A new device reading that changes the initial curve replaces the draft. Save work before closing settings or switching modes.

**Headphone (1) Pro** (B192) keeps a separate local draft. Users can start from compatible reported curves, a saved QR or a neutral profile. The main curve has one to eight filters. Adding a filter leaves all other positions untouched. Precision has four filters. The editor keeps these curves separate during editing, undo, local save and QR exchange. Applying an Explore preset changes only the main curve. Removing precision from a draft is explicit and reversible. A partial response from the headphones remains visible for inspection. It cannot silently replace a missing curve in the draft.

**Commandes** can also restore a single changed assignment. This uses the [audited model defaults](gestures-v7.md) and the existing confirmed individual action path. Only recognized, editable actions with a known default get this control.

## Evidence and bounds

The [pinned Nothing X snapshot](README.md) contains three different representations.

- Android's `EQEntity` uses a six-byte header including total gain, followed by 13-byte filter records. The browser continues to restrict fixed writes to eight valid peaking filters in their allowed frequency ranges and ±6 dB.
- `QRCodeUtil.parameterBuilder` and `parameterParse` exchange 12-byte triples. For B192 the main and precision sections use tags 0 and 3. Precision uses four contiguous 1,250 Hz ranges from 5 to 10 kHz, matching `AdvanceEQViewModel.MID_BAND_SEGMENTS`. The neutral defaults are their midpoints. Both sections require finite gain within ±15 dB and Q from 0.1 to 10. The more permissive Bluetooth read layout is kept separate.
- `EQAlgorithm`, `BaseFilter` and `PeakFilter` describe a display model using a 441 kHz reference. The chart evaluates the [peaking biquad response](https://www.w3.org/TR/audio-eq-cookbook/) on a logarithmic grid over 300 intervals, including filter centres, and adds individual magnitudes in dB. It keeps fractional settings. This predicts the filters before overall attenuation. It cannot measure the acoustic response, infer Bluetooth sample rate or combine separate physical drivers.

The snapshot's `resolveSupportMiddleEq` returns false. Its main and precision send paths handle gain compensation differently. The ordering, mode selection and combined gain limits for B192 have no verified device round trip here. No new Bluetooth writes are enabled. Studio mode is selected physically on the headphones. Exported QRs carry a factory model tag. Acceptance by the official app can depend on the paired Bluetooth name and app version.

## Reproducing the checks

```sh
node --test tests/eqV8.test.ts tests/eqProfile.test.ts tests/research.test.ts tests/gestures.test.ts
npx playwright test tests/eqV8.spec.ts tests/eqProfile.spec.ts tests/gestures.spec.ts
```

These checks exercise synthetic data, browser storage, rendering and demo state. They do not establish device acceptance.
