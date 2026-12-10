# CNG Tune Lab — aftermarket CNG optimizer + calibration tool

An open, verifiable **CNG optimizer** for bi-fuel (petrol + CNG) cars. It has three parts:

| Part | File | What it does |
|---|---|---|
| Optimizer box firmware | `firmware/cng_optimizer/cng_optimizer.ino` | ESP32 timing-advance processor. Adds ignition advance on CNG by re-timing the crank and cam signals. |
| Calibrator (PC / Android) | `calibrator.html` | Picks the harness profile, auto-detects the tooth wheel, edits the RPM × load advance map, shows live data, runs a timing-light test. Talks to the box over USB (Web Serial). Also connects to the **car's own ECU through the OBD port** at the same time, to cross-check the box and auto-tune the map. |
| Fuel-trim analyzer | `index.html` | Reads any car over OBD-II (ELM327) and compares petrol and CNG fuel trims. Outputs the % correction for the CNG kit's own gas map. |

Live on the site at `/cng-optimizer/` (calibrator: `/cng-optimizer/calibrator`). Both pages have a **Demo** button, so you can try them without hardware.

---

## 1. R&D summary: why the optimizer works this way

**The problem on CNG.** Methane has a high octane rating (~120–130 RON) but a *slow laminar flame speed* (~0.38 m/s vs ~0.42 m/s for petrol). It's also injected as a gas, so it displaces about 10% of the intake air. The factory ECU's spark map was written for petrol, so on CNG the burn peaks too late after TDC. The result is the familiar CNG complaints: 10–15% power loss, sluggish pickup, hot exhaust valves and higher consumption.

**What the box does.** CNG kits have their own ECU for gas injection, but none of them touch spark timing. So the box adds advance (typically +4° to +8°, less at high load). It works the same way type-approved "timing advance processors" (TAPs) do:

1. It reads the crank sensor, locks onto the missing-tooth gap, and measures the tooth period.
2. It **re-generates the tooth wheel shifted ahead by X°**. The ECU now thinks the crank is X° further along than it really is, so every spark fires X° earlier. Fuel and everything else on the ECU stays unchanged.
3. It shifts the cam signal by the same X°, so the ECU's cam/crank plausibility check passes and no check-engine light comes on.
4. Advance only applies while the **CNG kit is on gas** (sensed from the gas solenoid's +12 V, which works for every kit brand), between a min and max RPM, capped by a hard limit, and ramped in at 0.5° per revolution.

**Why it is "universal".** Every petrol ECU uses a crank-angle sensor. Nearly all of them use a missing-tooth wheel (60-2, 36-2, 36-1…) with a VR (2-wire) or Hall (3-wire) sensor. The box auto-detects the wheel, so a single board fits every brand. What changes per car is only the **T-harness connectors**.

**Fail-safe.** The output relay is wired so its **normally-closed contacts pass the original sensor signals**. The relay is only energised when all of these are true: the box is synced, the kit is on gas, and the advance has ramped in. If it loses power, loses sync, sees a wrong tooth count, or the kit switches to petrol, the relay drops and the ECU gets the untouched factory signal.

### Verified in simulation
`firmware/test/run.sh` compiles the **real firmware** against mock Arduino headers and feeds it a virtual 60-2 crank and a single-tooth cam. Results with 7.5° commanded:

| Condition | Teeth/rev correct | Crank advance error | Cam phase error |
|---|---|---|---|
| 900 rpm steady | ✓ | 0.005° | 0.016° |
| 2500 rpm steady | ✓ | 0.015° | 0.040° |
| 5500 rpm steady | ✓ | 0.115° | 0.060° |
| accelerating +2000 rpm/s | ✓ | 0.064° | 0.056° |
| decelerating −1500 rpm/s | ✓ | 0.097° | 0.035° |

Above max RPM, the advance correctly drops to 0. These runs test the logic, not the real ESP32's interrupt timing, so the bench test below is still required.

---

## 2. Hardware

```
 Crank sensor ──┬───────────────── relay NC ───────────┐
                └─ input stage ─► ESP32 ─► output stage ─ relay NO ─┴──► ECU crank input
 Cam sensor ────┬───────────────── relay NC ───────────┐
                └─ input stage ─► ESP32 ─► output stage ─ relay NO ─┴──► ECU cam input
 Kit gas solenoid +12V ─► opto ─► ESP32 (gas sense)
 MAP/TPS signal ─► 10k/20k divider ─► ESP32 ADC (load)
 Ignition +12V ─► fuse ─► reverse diode ─► TVS ─► 5V buck ─► ESP32
```

### Bill of materials (approx. ₹1,500–2,500 per unit in small quantity)
| Block | Part | Notes |
|---|---|---|
| MCU | ESP32-WROOM-32 (or DevKitC for prototypes) | Dual core: core 1 handles edges, core 0 handles USB and control |
| VR crank input | **MAX9926** dual VR interface | Adaptive threshold; outputs a clean digital signal |
| Hall input | 74LVC1G14 Schmitt + 10k pull-up to 5V + divider | Or a 6N137 opto for isolation |
| VR output | Op-amp driver (e.g. TLV2372) giving a ±2.5 V square into the ECU's VR pair | Check on the bench that your ECU accepts it |
| Hall output | BSS138 / 2N7002 open-drain to ECU input | The ECU supplies its own pull-up |
| Bypass | 2 × DPDT signal relay, 5V coil (Panasonic TQ2-5V / Omron G6K-2) | NC = factory signal. VR needs both wires switched |
| Gas sense | PC817 opto + 2.2k from the gas solenoid +12V | Works with every CNG kit brand |
| Load | 10k/20k divider + 100 nF on MAP or TPS signal | High impedance, so it doesn't load the factory sensor |
| Power | 1A fuse, SS34 reverse diode, SMBJ24A TVS, automotive 5V buck (e.g. TPS54202) | Must survive load-dump |
| Enclosure | IP65 ABS, conformal coating, rated −20…+85 °C | Mount away from the exhaust manifold |

### Main connector pinout (12-pin)
| Pin | Signal | Pin | Signal |
|---|---|---|---|
| 1 | +12V ignition (fused) | 7 | Crank OUT + → ECU |
| 2 | Ground (engine block) | 8 | Crank OUT − → ECU (VR) |
| 3 | Crank IN + ← sensor | 9 | Cam OUT → ECU |
| 4 | Crank IN − ← sensor (VR) | 10 | Gas sense ← kit solenoid +12V |
| 5 | Cam IN ← sensor | 11 | Load IN ← MAP / TPS signal |
| 6 | Sensor ground / shield | 12 | Spare (CAN-H, future) |

### "Right harness for every brand"
The box and the main loom never change. Each car gets a **plug-in T-harness**. It's built from a matching male + female pair of that car's crank (and cam) sensor connector, with a short lead to the main connector. Nothing gets cut, and unplugging the T-harness restores the stock wiring.

To add a car:
1. Find the crank and cam connector part numbers in the service manual. Buy mating pigtails from a connector supplier.
2. Check the sensor type: 2 wires with 300–1500 Ω across them is **VR**; 3 wires (supply, signal, ground) is **Hall**.
3. Find the signal wire with the engine cranking: VR shows an AC signal, Hall shows a 0/5V square wave. Record pin numbers and wire colours.
4. Run **Auto-detect** in the calibrator to record the tooth wheel. Add the car to `PROFILES` in `calibrator.html`.

The harness profiles shipped now are grouped by ECU/wheel family (60-2 Bosch/Continental/Delphi, 36-2 Denso-type, 36-1, 24-1, 12-1). They aren't a per-model pinout list. Confirm each model's pins on the car and record them before calling it plug-and-play.

Limitation: the firmware handles **missing-tooth** wheels. Some engines use other patterns (e.g. 36-2-2-2, or 4+1 Hall wheels); those need an extra decoder in `onCrankLocked()`.

---

## 3. Calibration procedure
1. Fit the box, start on **petrol**. The LED blinks while synced; the relay stays off on petrol.
2. Calibrator → **Auto-detect**, confirm the wheel, **Write settings**, **Save to flash**.
3. Switch to gas at idle. Run **Timing-light test 5°** and check that the timing mark moves by 5°. If it moves the wrong way or the engine stumbles, stop: the wiring or the sensor polarity is wrong.
4. Load the **Conservative** preset (max 4°). Drive, and listen for knock (pinging) under load in a high gear uphill.
5. Raise the cells by 1–2° at a time, up to the **Typical** preset (max 8°). Back off by 2° wherever knock appears.
6. Use the **fuel-trim analyzer** (`index.html`) to match the CNG kit's gas map to petrol. Good timing plus good fuelling is what gets the power back.

## 3b. Calibrating with the car's ECU (OBD-II)
Plug an ELM327 adapter into the OBD port while the optimizer is connected. In the calibrator, use **2b · Car ECU via OBD-II** to connect it. The calibrator reads the ECU's RPM, load, MAP, ignition timing (PID 0E), fuel trims, temperatures and fault codes, and uses them to:

- **Check the tooth-wheel setting:** it compares the optimizer's RPM with the ECU's RPM on steady readings. A difference over 3% means the teeth/missing setting is wrong.
- **Calibrate the load input:** it fits the optimizer's MAP/TPS voltage against the ECU's MAP reading and offers the correct 0% / 100% millivolt values. One click applies them.
- **Auto-tune the advance map from knock data:** record the ECU's timing per map cell on petrol (baseline), then on CNG with the optimizer running. If the ECU pulls timing on CNG compared with petrol, its knock control is acting, so that cell goes down by at least 2°. If it doesn't and the fuel trims are within ±10%, the cell goes up 1° (capped at the typical map + 2°, and never past the hard limit). If the trims are bad, the cell holds until the gas map is fixed.
- **Flag optimizer-related fault codes:** crank/cam circuit (P0335–P0349), cam/crank correlation (P0016–P0019), knock sensor, misfire, and lean/rich.

Suggestions are only written to the box after you review them and click **Write map**. Some ECUs don't report PID 0E; on those, tune by ear and timing light.

## Testing
`sh tests/run-all.sh` runs everything:
- **Firmware simulation:** the real firmware compiled against mock hardware. It checks timing accuracy at 900–5500 rpm, while accelerating and decelerating, and on 60-2 and 36-2 wheels. It also checks the fail-safe: no advance and the relay never engaged on petrol, no sync with a wrong wheel setting, and the relay releasing on crank signal loss.
- **Browser tests (Playwright):** OBD PID and fault-code parsing (CAN and K-line), the suggestion logic, the full calibrator flow with the demo optimizer and demo car ECU (wheel detect, map write/read-back, settings, timing test, petrol bypass, RPM and load cross-checks, knock detection, applying suggestions), and the fuel-trim analyzer (correction map, diagnosis, fault codes, CSV export).

---

## 4. Serial protocol (115200 baud, newline-terminated)
| Command | Reply |
|---|---|
| `INFO` | `INFO fw=… board=esp32 …` |
| `GET` | `CFG key=value …`, `AXIS rpm …`, `AXIS load …`, `MAP r v…` × 9, `END` |
| `SET <key> <value>` | `OK` / `ERR`. Keys: teeth, missing, enabled, gasActiveHigh, camMode, minRpm, maxRpm, maxAdv, ramp, loadVmin, loadVmax, divider, loadSource |
| `MAP <r> <c> <deg>` | `OK`. Cell in 0.5° steps, 0–20° |
| `SAVE` / `LOAD` / `DEFAULTS` | Flash persistence |
| `LIVE on\|off` | Streams `LIVE rpm= load= gas= sync= relay= adv= tgt= teeth= gap= cam= err=` every 100 ms |
| `SCAN` | `SCAN teethSeen= gapRatio= guessMissing= guessWheel=N-M` |
| `TEST <deg>\|off` | Fixed advance, for timing-light checks |
| `CAMRELEARN` | Re-learn the cam edge positions |

Build: Arduino IDE 2 → board "ESP32 Dev Module" (Arduino-ESP32 core 2.x or 3.x) → open `firmware/cng_optimizer/cng_optimizer.ino` → Upload.

---

## 5. Safety and legal
- Too much advance causes knock, which can crack pistons and ring lands. Start low and keep the hard limit at 10–12°.
- Never advance on petrol: the firmware enforces this through the gas-sense input. If the gas-sense wire is ever not connected, advance stays at 0.
- Check the gas system for leaks with soap solution before every tuning session. Keep the cylinder hydro-test current.
- **India:** a CNG retrofit kit, including any timing processor sold with it, needs type approval under CMVR (testing at ARAI / ICAT), and the vehicle RC must carry the CNG endorsement. Selling this box commercially needs that approval. Until then it is R&D for a test vehicle.
- The box doesn't touch O2-sensor signals or emissions equipment, and must not be modified to hide fault codes.
