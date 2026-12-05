/*
  CNG Tune Lab — Optimizer firmware (timing-advance processor for bi-fuel CNG cars)
  Target: ESP32 (Arduino-ESP32 core 2.x or 3.x), e.g. ESP32-DevKitC / ESP32-WROOM-32.

  What it does
  ------------
  CNG burns slower than petrol, so on CNG the engine wants more ignition advance than the
  petrol map gives. This box sits between the crank (and optionally cam) sensor and the
  factory ECU. While the CNG kit reports "gas active", it re-generates the crank tooth wheel
  shifted ahead by X degrees, so the ECU fires the spark X degrees earlier. X comes from an
  RPM x load map written by the CNG Tune Lab calibrator (Web Serial).

  Fail-safe
  ---------
  The output relay is wired with its NORMALLY-CLOSED contacts passing the original sensor
  signals straight to the ECU. The relay is energised only when the firmware is synced and
  healthy. Power loss, crash, lost sync, wrong tooth count or petrol mode -> relay drops ->
  the car runs exactly as from the factory.

  Supported trigger wheels: missing-tooth wheels N-M (60-2, 36-1, 36-2, 24-1, 12-1 ...).
  Use the SCAN command to auto-detect the wheel on a new car.

  Serial protocol (115200 baud, newline-terminated): see README.md in this folder.
*/

#include <Arduino.h>
#include <Preferences.h>
#include "esp_timer.h"

// ------------------------------ Pins ------------------------------
#define PIN_CRANK_IN   34   // conditioned crank signal (digital, active edge = rising)
#define PIN_CAM_IN     35   // conditioned cam signal (digital)
#define PIN_CRANK_OUT  25   // to output stage -> ECU crank input
#define PIN_CAM_OUT    26   // to output stage -> ECU cam input
#define PIN_RELAY      27   // HIGH = energise relay = processed signals to ECU
#define PIN_GAS_IN     32   // from CNG kit "gas active" wire (via opto / divider)
#define PIN_LOAD_IN    33   // MAP (or TPS) sensor tap, 0-5V divided to 0-3.3V
#define PIN_LED         2

#define FW_VERSION "1.0.0"

// ------------------------------ Config ------------------------------
#define RPM_BINS  9
#define LOAD_BINS 5
static const uint16_t RPM_AXIS[RPM_BINS]   = {1000,1500,2000,2500,3000,3500,4000,5000,6000};
static const uint8_t  LOAD_AXIS[LOAD_BINS] = {0,25,50,75,100};

struct Config {
  uint8_t  teeth = 60;          // N: tooth positions on wheel incl. missing
  uint8_t  missing = 2;         // M
  uint8_t  enabled = 1;
  uint8_t  gasActiveHigh = 1;   // polarity of gas-active input
  uint8_t  camMode = 1;         // 0 = cam passthrough (unshifted), 1 = cam shifted with crank
  uint16_t minRpm = 1200;
  uint16_t maxRpm = 6000;
  uint8_t  maxAdvHalfDeg = 24;  // hard limit, 0.5 deg units (24 = 12.0 deg)
  uint8_t  rampHalfDegPerRev = 1; // advance change per revolution, 0.5 deg units
  uint16_t loadVmin_mV = 400;   // sensor voltage (before divider) at 0% load
  uint16_t loadVmax_mV = 4500;  // sensor voltage at 100% load
  uint16_t dividerX1000 = 1515; // 5V->3.3V divider ratio x1000 (e.g. 10k/20k ~ 1.5)
  uint8_t  loadSource = 1;      // 0 = none (use load 50%), 1 = analog MAP/TPS
  uint8_t  map[RPM_BINS][LOAD_BINS]; // advance, 0.5 deg units
  Config(){
    // conservative default map: 0 at idle, up to 6 deg at mid rpm part load
    static const uint8_t d[RPM_BINS][LOAD_BINS] = {
      {0,0,0,0,0},{4,4,4,2,2},{8,8,6,4,4},{10,10,8,6,4},{12,12,10,8,6},
      {12,12,10,8,6},{12,12,10,8,6},{10,10,8,6,4},{8,8,6,4,4}};
    memcpy(map,d,sizeof(map));
  }
} cfg;

Preferences prefs;

// ------------------------------ Shared ISR state ------------------------------
#define TICKS_PER_TOOTH 256
struct Ev { int64_t t; uint8_t pin; uint8_t level; };
#define QN 64
static volatile Ev q[QN];
static volatile uint8_t qHead = 0, qTail = 0;      // ISR pushes at head, loop pops at tail

static volatile int64_t  lastToothT = 0;
static volatile uint32_t toothPeriod = 0;          // us, per single tooth
static volatile int16_t  toothIdx = -1;            // 0 = first tooth after gap
static volatile uint8_t  synced = 0;
static volatile uint8_t  revParity = 0;            // 0/1 for 720 deg cam cycle
static volatile uint16_t teethThisRev = 0;
static volatile uint16_t lastRevTeeth = 0;         // for SCAN / diagnostics
static volatile uint16_t lastGapRatioX10 = 0;
static volatile uint32_t syncErrors = 0;
static volatile int32_t  advTicks = 0;             // current applied advance in ticks
static volatile int32_t  tgtTicks = 0;             // target advance in ticks
static volatile uint8_t  relayOn = 0;
static volatile uint8_t  wantRelay = 0;

// cam learning (crank-angle positions within 720 deg, in ticks)
#define CAM_MAX 8
static volatile int32_t camPos[CAM_MAX]; static volatile uint8_t camLvl[CAM_MAX];
static volatile uint8_t camCount = 0, camLearnBuf = 0, camLearned = 0, camLearnDone = 0;
static volatile int32_t camTmpPos[CAM_MAX]; static volatile uint8_t camTmpLvl[CAM_MAX];
static volatile uint8_t camParityLocked = 0;
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;   // guards state shared across cores

static inline int32_t revTicks(){ return (int32_t)cfg.teeth * TICKS_PER_TOOTH; }
static inline int32_t degToTicks(float deg){ return (int32_t)(deg * revTicks() / 360.0f); }

// Time-sorted insert (caller holds mux). Crank and cam edges from one window can interleave,
// so the queue must stay ordered by fire time, not by push order.
static inline void IRAM_ATTR qPush(int64_t t, uint8_t pin, uint8_t lvl){
  uint8_t n = (qHead + 1) % QN;
  if (n == qTail) return;                          // full: drop (never happens at sane rpm)
  uint8_t i = qHead;
  while (i != qTail){
    uint8_t p = (i + QN - 1) % QN;
    if (q[p].t <= t) break;
    q[i].t = q[p].t; q[i].pin = q[p].pin; q[i].level = q[p].level;
    i = p;
  }
  q[i].t = t; q[i].pin = pin; q[i].level = lvl; qHead = n;
}

static inline void IRAM_ATTR loseSync(){
  synced = 0; toothIdx = -1; advTicks = 0;
  digitalWrite(PIN_RELAY, LOW); relayOn = 0;      // instant fail-safe
  syncErrors++;
}

void IRAM_ATTR onCrankLocked();
void IRAM_ATTR onCamLocked();
void serviceTask(void*);

// Schedule every output tooth (and cam edge) whose *output* angle lands in this input window.
static void IRAM_ATTR scheduleWindow(int64_t t0, int32_t winStart, int32_t winLen, uint32_t period){
  const int32_t rev = revTicks();
  const int32_t X = advTicks;
  // output angle = input angle + X
  int32_t base = winStart + X;
  int32_t k = (base + TICKS_PER_TOOTH - 1) / TICKS_PER_TOOTH;   // first output tooth >= base
  for (; k * TICKS_PER_TOOTH < base + winLen; k++){
    int32_t kk = k % cfg.teeth;
    if (kk >= cfg.teeth - cfg.missing) continue;                 // reproduce the gap
    int32_t d = k * TICKS_PER_TOOTH - base;
    int64_t te = t0 + ((int64_t)d * period) / TICKS_PER_TOOTH;
    qPush(te, PIN_CRANK_OUT, 1);
    qPush(te + period / 2, PIN_CRANK_OUT, 0);
  }
  if (cfg.camMode == 1 && camLearned){
    int32_t cyc = 2 * rev;
    int32_t cs = (revParity ? rev : 0) + winStart;
    for (uint8_t i = 0; i < camCount; i++){
      int32_t fireAt = ((camPos[i] - X) % cyc + cyc) % cyc;     // input angle at which to emit
      int32_t d = ((fireAt - cs) % cyc + cyc) % cyc;
      if (d < winLen){
        qPush(t0 + ((int64_t)d * period) / TICKS_PER_TOOTH, PIN_CAM_OUT, camLvl[i]);
      }
    }
  }
}

void IRAM_ATTR onCrank(){
  portENTER_CRITICAL_ISR(&mux);
  onCrankLocked();
  portEXIT_CRITICAL_ISR(&mux);
}
void IRAM_ATTR onCrankLocked(){
  int64_t now = esp_timer_get_time();
  uint32_t dt = (uint32_t)(now - lastToothT);
  lastToothT = now;
  if (dt < 20) return;                                           // noise
  uint32_t prev = toothPeriod;
  bool gap = prev > 0 && dt > prev + prev / 2;                   // > 1.5x previous
  teethThisRev++;

  if (gap){
    lastGapRatioX10 = prev ? (dt * 10 / prev) : 0;
    lastRevTeeth = teethThisRev - 1;
    if (synced && lastRevTeeth != (uint16_t)(cfg.teeth - cfg.missing)) loseSync();
    else if (!synced && toothIdx >= 0 && lastRevTeeth == (uint16_t)(cfg.teeth - cfg.missing)) synced = 1;
    teethThisRev = 1;
    toothIdx = 0;
    revParity ^= 1;
    toothPeriod = dt / (cfg.missing + 1);
    // ramp advance once per revolution, and apply relay request at the gap (quietest moment)
    if (advTicks < tgtTicks){ advTicks += degToTicks(cfg.rampHalfDegPerRev * 0.5f); if (advTicks > tgtTicks) advTicks = tgtTicks; }
    else if (advTicks > tgtTicks){ advTicks -= degToTicks(cfg.rampHalfDegPerRev * 0.5f); if (advTicks < tgtTicks) advTicks = tgtTicks; }
    if (synced && wantRelay && !relayOn){ digitalWrite(PIN_RELAY, HIGH); relayOn = 1; }
    if (relayOn && !wantRelay && advTicks == 0){ digitalWrite(PIN_RELAY, LOW); relayOn = 0; }
  } else {
    toothPeriod = prev ? (prev * 3 + dt) / 4 : dt;               // light smoothing
    if (toothIdx >= 0) toothIdx++;
    if (toothIdx >= cfg.teeth - cfg.missing){ if (synced) loseSync(); toothIdx = -1; }
  }

  if (!synced || toothIdx < 0) return;
  int32_t lastIdx = cfg.teeth - cfg.missing - 1;
  int32_t winLen = (toothIdx == lastIdx) ? (cfg.missing + 1) * TICKS_PER_TOOTH : TICKS_PER_TOOTH;
  scheduleWindow(now, toothIdx * TICKS_PER_TOOTH, winLen, toothPeriod);
}

void IRAM_ATTR onCam(){
  portENTER_CRITICAL_ISR(&mux);
  onCamLocked();
  portEXIT_CRITICAL_ISR(&mux);
}
void IRAM_ATTR onCamLocked(){
  int64_t now = esp_timer_get_time();
  uint8_t lvl = digitalRead(PIN_CAM_IN);
  if (cfg.camMode == 0 || !camLearned){ digitalWrite(PIN_CAM_OUT, lvl); }   // passthrough
  if (!synced || toothIdx < 0 || toothPeriod == 0) return;
  // lock parity so that the first rising cam edge we ever see is in parity 0
  if (!camParityLocked && lvl){ revParity = 0; camParityLocked = 1; }
  if (!camParityLocked) return;
  int32_t frac = (int32_t)((now - lastToothT) * TICKS_PER_TOOTH / toothPeriod);
  if (frac > TICKS_PER_TOOTH * (cfg.missing + 1)) frac = TICKS_PER_TOOTH * (cfg.missing + 1);
  int32_t pos = (revParity ? revTicks() : 0) + toothIdx * TICKS_PER_TOOTH + frac;
  const int32_t rev = revTicks(), cyc = 2 * rev, tol = 2 * TICKS_PER_TOOTH;
  auto dist = [&](int32_t a, int32_t b){ int32_t d = ((a - b) % cyc + cyc) % cyc; return d > rev ? cyc - d : d; };
  if (!camLearned){
    // record exactly one 720 deg cycle: stop when the first edge repeats
    if (camLearnBuf > 0 && camTmpLvl[0] == lvl && dist(pos, camTmpPos[0]) < tol){ camLearnDone = 1; return; }
    if (camLearnBuf < CAM_MAX){ camTmpPos[camLearnBuf] = pos; camTmpLvl[camLearnBuf] = lvl; camLearnBuf++; }
    else camLearnBuf = 0;                                       // too many edges: restart
    return;
  }
  // learned: if this edge matches a learned edge one revolution away, our parity slipped -> fix it
  int32_t best = cyc, bestShifted = cyc;
  for (uint8_t i = 0; i < camCount; i++){
    if (camLvl[i] != lvl) continue;
    int32_t a = dist(pos, camPos[i]), b = dist(pos + rev, camPos[i]);
    if (a < best) best = a;
    if (b < bestShifted) bestShifted = b;
  }
  if (bestShifted + tol < best) revParity ^= 1;
}

// ------------------------------ Non-ISR logic ------------------------------
volatile uint16_t g_rpm = 0; volatile uint8_t g_load = 0; volatile uint8_t g_gas = 0;
bool liveOn = false; uint32_t lastLive = 0;
int16_t testHalfDeg = -1;   // TEST mode fixed advance

uint8_t readLoadPct(){
  if (!cfg.loadSource) return 50;
  uint32_t mv = analogReadMilliVolts(PIN_LOAD_IN) * cfg.dividerX1000 / 1000;
  if (mv <= cfg.loadVmin_mV) return 0;
  if (mv >= cfg.loadVmax_mV) return 100;
  return (uint8_t)((mv - cfg.loadVmin_mV) * 100 / (cfg.loadVmax_mV - cfg.loadVmin_mV));
}

float lookupAdvance(uint16_t rpm, uint8_t load){
  auto idx = [](float v, const float* ax, int n, int& i, float& f){
    if (v <= ax[0]){ i = 0; f = 0; return; }
    if (v >= ax[n-1]){ i = n-2; f = 1; return; }
    for (i = 0; i < n-1; i++) if (v < ax[i+1]) break;
    f = (v - ax[i]) / (ax[i+1] - ax[i]);
  };
  float ra[RPM_BINS], la[LOAD_BINS];
  for (int i=0;i<RPM_BINS;i++) ra[i]=RPM_AXIS[i];
  for (int i=0;i<LOAD_BINS;i++) la[i]=LOAD_AXIS[i];
  int ri, li; float rf, lf;
  idx(rpm, ra, RPM_BINS, ri, rf); idx(load, la, LOAD_BINS, li, lf);
  float a = cfg.map[ri][li]*(1-lf) + cfg.map[ri][li+1]*lf;
  float b = cfg.map[ri+1][li]*(1-lf) + cfg.map[ri+1][li+1]*lf;
  return 0.5f * (a*(1-rf) + b*rf);
}

void control(){
  uint32_t p = toothPeriod;
  int64_t since = esp_timer_get_time() - lastToothT;
  if (since > 500000){ if (synced) { portENTER_CRITICAL(&mux); loseSync(); portEXIT_CRITICAL(&mux); } g_rpm = 0; }   // engine stopped
  else g_rpm = p ? (uint16_t)(60000000UL / ((uint32_t)p * cfg.teeth)) : 0;
  g_load = readLoadPct();
  g_gas = (digitalRead(PIN_GAS_IN) == (cfg.gasActiveHigh ? HIGH : LOW));

  // finish cam learning after one full 720 deg cycle of samples
  if (cfg.camMode == 1 && !camLearned && camLearnDone){
    portENTER_CRITICAL(&mux);
    camCount = camLearnBuf;
    for (uint8_t i=0;i<camCount;i++){ camPos[i]=camTmpPos[i]; camLvl[i]=camTmpLvl[i]; }
    camLearned = camCount >= 1;
    camLearnDone = 0; if (!camLearned) camLearnBuf = 0;
    portEXIT_CRITICAL(&mux);
  }

  float adv = 0;
  bool ok = cfg.enabled && synced && g_rpm >= cfg.minRpm && g_rpm <= cfg.maxRpm && g_gas;
  if (testHalfDeg >= 0 && synced) adv = testHalfDeg * 0.5f, ok = true;
  else if (ok) adv = lookupAdvance(g_rpm, g_load);
  float lim = cfg.maxAdvHalfDeg * 0.5f;
  if (adv > lim) adv = lim;
  if (adv < 0) adv = 0;
  bool camReady = (cfg.camMode == 0) || camLearned;
  tgtTicks = (ok && camReady) ? degToTicks(adv) : 0;
  // Processed path only on gas (or in TEST). On petrol the relay drops once advance has ramped to 0,
  // so the ECU sees the untouched factory signal.
  wantRelay = synced && cfg.enabled && camReady && (g_gas || testHalfDeg >= 0);
  digitalWrite(PIN_LED, relayOn ? HIGH : (synced ? (millis()/250)%2 : LOW));
}

// ------------------------------ Persistence ------------------------------
void saveCfg(){ prefs.begin("cngopt", false); prefs.putBytes("cfg", &cfg, sizeof(cfg)); prefs.end(); }
void loadCfg(){
  prefs.begin("cngopt", true);
  if (prefs.getBytesLength("cfg") == sizeof(cfg)) prefs.getBytes("cfg", &cfg, sizeof(cfg));
  prefs.end();
}

// ------------------------------ Serial protocol ------------------------------
void printCfg(){
  Serial.printf("CFG teeth=%u missing=%u enabled=%u gasActiveHigh=%u camMode=%u minRpm=%u maxRpm=%u "
                "maxAdv=%.1f ramp=%.1f loadVmin=%u loadVmax=%u divider=%u loadSource=%u\n",
    cfg.teeth,cfg.missing,cfg.enabled,cfg.gasActiveHigh,cfg.camMode,cfg.minRpm,cfg.maxRpm,
    cfg.maxAdvHalfDeg*0.5f,cfg.rampHalfDegPerRev*0.5f,cfg.loadVmin_mV,cfg.loadVmax_mV,cfg.dividerX1000,cfg.loadSource);
  Serial.print("AXIS rpm"); for (auto r: RPM_AXIS) Serial.printf(" %u", r); Serial.println();
  Serial.print("AXIS load"); for (auto l: LOAD_AXIS) Serial.printf(" %u", l); Serial.println();
  for (int r=0;r<RPM_BINS;r++){ Serial.printf("MAP %d", r); for (int c=0;c<LOAD_BINS;c++) Serial.printf(" %.1f", cfg.map[r][c]*0.5f); Serial.println(); }
  Serial.println("END");
}

bool setKey(const String& k, float v){
  if (k=="teeth" && v>=4 && v<=120) cfg.teeth=v;
  else if (k=="missing" && v>=1 && v<=4) cfg.missing=v;
  else if (k=="enabled") cfg.enabled=v!=0;
  else if (k=="gasActiveHigh") cfg.gasActiveHigh=v!=0;
  else if (k=="camMode") { cfg.camMode=v!=0; camLearned=0; camLearnBuf=0; camLearnDone=0; camParityLocked=0; }
  else if (k=="minRpm") cfg.minRpm=v;
  else if (k=="maxRpm") cfg.maxRpm=v;
  else if (k=="maxAdv" && v>=0 && v<=20) cfg.maxAdvHalfDeg=v*2;
  else if (k=="ramp" && v>=0.5 && v<=5) cfg.rampHalfDegPerRev=v*2;
  else if (k=="loadVmin") cfg.loadVmin_mV=v;
  else if (k=="loadVmax") cfg.loadVmax_mV=v;
  else if (k=="divider") cfg.dividerX1000=v;
  else if (k=="loadSource") cfg.loadSource=v!=0;
  else return false;
  return true;
}

void handleLine(String s){
  s.trim(); if (!s.length()) return;
  int sp = s.indexOf(' ');
  String c = sp<0 ? s : s.substring(0,sp); c.toUpperCase();
  String rest = sp<0 ? "" : s.substring(sp+1);
  if (c=="INFO") Serial.printf("INFO fw=%s board=esp32 rpmBins=%d loadBins=%d\n", FW_VERSION, RPM_BINS, LOAD_BINS);
  else if (c=="GET") printCfg();
  else if (c=="SET"){
    int s2 = rest.indexOf(' ');
    if (s2>0 && setKey(rest.substring(0,s2), rest.substring(s2+1).toFloat())) Serial.println("OK");
    else Serial.println("ERR bad key/value");
    if (rest.startsWith("teeth")||rest.startsWith("missing")) { portENTER_CRITICAL(&mux); loseSync(); portEXIT_CRITICAL(&mux); }
  }
  else if (c=="MAP"){
    int r, cc; float d;
    if (sscanf(rest.c_str(), "%d %d %f", &r, &cc, &d)==3 && r>=0 && r<RPM_BINS && cc>=0 && cc<LOAD_BINS && d>=0 && d<=20){
      cfg.map[r][cc] = (uint8_t)(d*2+0.5f); Serial.println("OK");
    } else Serial.println("ERR map r c deg");
  }
  else if (c=="SAVE"){ saveCfg(); Serial.println("OK saved"); }
  else if (c=="LOAD"){ loadCfg(); Serial.println("OK loaded"); }
  else if (c=="DEFAULTS"){ cfg = Config(); Serial.println("OK defaults (not saved)"); }
  else if (c=="LIVE"){ liveOn = rest!="off"; Serial.println("OK"); }
  else if (c=="SCAN"){
    uint16_t seen = lastRevTeeth, ratio = lastGapRatioX10;
    int miss = ratio ? (ratio + 5) / 10 - 1 : -1;
    Serial.printf("SCAN teethSeen=%u gapRatio=%.1f guessMissing=%d guessWheel=%d-%d\n",
                  seen, ratio/10.0f, miss, miss>0 ? seen+miss : 0, miss);
  }
  else if (c=="TEST"){
    if (rest=="off") testHalfDeg=-1; else testHalfDeg=(int16_t)(constrain(rest.toFloat(),0.0f,cfg.maxAdvHalfDeg*0.5f)*2);
    Serial.println("OK");
  }
  else if (c=="CAMRELEARN"){ portENTER_CRITICAL(&mux); camLearned=0; camLearnBuf=0; camLearnDone=0; camParityLocked=0; portEXIT_CRITICAL(&mux); Serial.println("OK"); }
  else Serial.println("ERR unknown command");
}

String lineBuf;
void serviceSerial(){
  while (Serial.available()){
    char ch = Serial.read();
    if (ch=='\n'||ch=='\r'){ handleLine(lineBuf); lineBuf=""; }
    else if (lineBuf.length()<200) lineBuf+=ch;
  }
}

// ------------------------------ Setup / loop ------------------------------
void setup(){
  pinMode(PIN_RELAY, OUTPUT); digitalWrite(PIN_RELAY, LOW);      // fail-safe first
  pinMode(PIN_CRANK_OUT, OUTPUT); pinMode(PIN_CAM_OUT, OUTPUT);
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_CRANK_IN, INPUT); pinMode(PIN_CAM_IN, INPUT); pinMode(PIN_GAS_IN, INPUT);
  analogReadResolution(12);
  Serial.begin(115200);
  loadCfg();
  attachInterrupt(digitalPinToInterrupt(PIN_CRANK_IN), onCrank, RISING);
  attachInterrupt(digitalPinToInterrupt(PIN_CAM_IN), onCam, CHANGE);
  Serial.printf("INFO fw=%s ready\n", FW_VERSION);
  xTaskCreatePinnedToCore(serviceTask, "svc", 6144, nullptr, 1, nullptr, 0);
}

// Control, serial and live telemetry run on core 0 so they never delay edge output.
void serviceTask(void*){
  for(;;){
    control(); serviceSerial();
    uint32_t ms = millis();
    if (liveOn && ms - lastLive >= 100){
      lastLive = ms;
      Serial.printf("LIVE rpm=%u load=%u gas=%u sync=%u relay=%u adv=%.1f tgt=%.1f teeth=%u gap=%.1f cam=%u err=%lu\n",
        g_rpm, g_load, g_gas, synced, relayOn, advTicks*360.0f/revTicks(), tgtTicks*360.0f/revTicks(),
        lastRevTeeth, lastGapRatioX10/10.0f, camLearned, (unsigned long)syncErrors);
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

// loop() runs on core 1 and spins: it is the precise edge scheduler (~1-2 us jitter).
void loop(){
  for(;;){
    portENTER_CRITICAL(&mux);
    bool fired = false;
    if (qTail != qHead && esp_timer_get_time() >= q[qTail].t){
      digitalWrite(q[qTail].pin, q[qTail].level);
      qTail = (qTail + 1) % QN; fired = true;
    }
    portEXIT_CRITICAL(&mux);
    if (!fired) return;
  }
}
