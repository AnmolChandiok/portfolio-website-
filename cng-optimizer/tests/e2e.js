// End-to-end + unit tests for CNG Tune Lab pages. Run: node cng-optimizer/tests/e2e.js
// Uses the pre-installed Playwright Chromium. Pages run in demo mode (no hardware).
const {chromium}=require('playwright');
const path=require('path');
const base='file://'+path.resolve(__dirname,'..');
let pass=0,fail=0;
function ok(cond,name,extra=''){if(cond){pass++;console.log('  ✓',name)}else{fail++;console.log('  ✗',name,extra)}}
const wait=ms=>new Promise(r=>setTimeout(r,ms));

(async()=>{
  const b=await chromium.launch();

  /* ---------------- Unit: parsing helpers in the calibrator ---------------- */
  console.log('Unit tests (OBD parsing, DTC decoding, suggestion logic)');
  let p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(base+'/calibrator.html');
  const u=await p.evaluate(()=>({
    rpm:obdParse('0C','41 0C 1A F8'),
    rpmNoSpace:obdParse('0C','410C1AF8'),
    stft:obdParse('06','41 06 8A'),
    timing:obdParse('0E','41 0E 94'),
    nodata:obdParse('0C','NO DATA'),
    canDtc:parseDtcResponse('43 02 01 71 03 01',true),
    legacyDtc:parseDtcResponse('43 01 71 03 01 00 00',false),
    noneDtc:parseDtcResponse('43 00',true),
    cDtc:decodeDtc('4123'),
  }));
  ok(u.rpm===1726,'RPM PID 0C decodes (0x1AF8/4 = 1726)',u.rpm);
  ok(u.rpmNoSpace===1726,'RPM decodes with spaces off');
  ok(Math.abs(u.stft-7.81)<0.01,'STFT PID 06 decodes (+7.8%)',u.stft);
  ok(u.timing===10,'Timing PID 0E decodes (10°)',u.timing);
  ok(u.nodata===null,'NO DATA returns null');
  ok(JSON.stringify(u.canDtc)==='["P0171","P0301"]','CAN DTC response skips count byte',JSON.stringify(u.canDtc));
  ok(JSON.stringify(u.legacyDtc)==='["P0171","P0301"]','Legacy (K-line) DTC response',JSON.stringify(u.legacyDtc));
  ok(u.noneDtc.length===0,'No stored codes');
  ok(u.cDtc==='C0123','Chassis code prefix decodes',u.cDtc);
  const s=await p.evaluate(()=>{
    st.map=PRESETS.typical.map(r=>r.slice());st.cfg.maxAdv=12;obd.cells=obdGrid();
    const set=(r,c,pt,ct,trim)=>{const x=obd.cells[r][c];x.pn=10;x.pt=pt*10;x.cn=10;x.ct=ct*10;x.tn=10;x.ts=trim*10};
    set(4,3,20,16,0);   // ECU pulled 4° on CNG -> knock
    set(2,1,25,25,1);   // no retard, good trims -> add
    set(5,2,22,22,15);  // lean on CNG -> hold, fix fuel
    return{knock:suggestion(4,3),add:suggestion(2,1),fuel:suggestion(5,2),none:suggestion(0,0)};
  });
  ok(s.knock.why==='knock'&&s.knock.sug===1,'Knock retard of 4° cuts the cell from 5° to 1°',JSON.stringify(s.knock));
  ok(s.add.why==='add'&&s.add.sug===s.add.cur+1,'No retard: suggests +1°',JSON.stringify(s.add));
  ok(s.fuel.why==='fuel'&&s.fuel.sug===s.fuel.cur,'Lean trims: holds advance',JSON.stringify(s.fuel));
  ok(s.none.sug===null,'Too few samples: no suggestion');
  await p.close();

  /* ---------------- E2E: calibrator with demo optimizer + demo car ECU ---------------- */
  console.log('E2E: optimizer calibrator + OBD-II');
  p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto(base+'/calibrator.html');
  await p.click('#bDemo');await wait(1200);
  ok((await p.textContent('#conn')).includes('Demo'),'Demo optimizer connects');
  ok((await p.inputValue('[data-k=teeth]'))==='60','Settings read from device');
  await p.click('#bScan');await wait(400);
  ok((await p.innerText('#scanRes')).includes('60-2'),'Auto-detect reports 60-2 wheel');
  await p.selectOption('#preset','typical');await p.click('#bWriteMap');await wait(3500);
  const dmap=await p.evaluate(()=>st.demo.map[4].join(','));
  ok(dmap==='8,8,7,5,4','Map written to device and read back',dmap);
  await p.fill('[data-k=maxAdv]','10');await p.click('#bWriteCfg');await wait(800);
  ok(await p.evaluate(()=>st.demo.cfg.maxAdv)===10,'Settings write reaches device');
  await p.fill('#testDeg','5');await p.click('#bTest');await wait(1500);
  ok(Math.abs(await p.evaluate(()=>+st.live.adv)-5)<0.6,'Timing-light test holds 5°');
  await p.click('#bTestOff');
  await p.uncheck('#demoGas');await wait(2500);
  ok(await p.evaluate(()=>st.live.tgt==='0.0'&&st.live.relay==='0'),'Petrol: target 0° and relay in bypass');
  await p.check('#demoGas');

  await p.click('#bObdDemo');await wait(2500);
  ok((await p.textContent('#obdConn')).includes('Demo car ECU'),'Demo car ECU connects over OBD');
  ok(await p.evaluate(()=>obd.live['0C']>0&&obd.live['0E']!=null),'ECU RPM and timing read');
  await wait(3000);
  ok((await p.innerText('#obdChecks')).includes('matches ECU RPM'),'Cross-check: optimizer RPM matches ECU');
  await p.click('#bObdDtc');await wait(1500);
  ok((await p.innerText('#obdDtcBox')).includes('none stored'),'ECU fault codes read');

  // calibration drive: petrol baseline then CNG, fast-forward demo time
  await p.evaluate(()=>{st.demo.stop();st.demo.timer=setInterval(()=>{for(let i=0;i<3;i++)st.demo.tick()},100)});
  await p.selectOption('#obdFuel','petrol');await p.uncheck('#demoGas');await p.click('#bObdRec');await wait(25000);
  await p.selectOption('#obdFuel','auto');await p.check('#demoGas');await wait(30000);await p.click('#bObdRec');
  const sug=await p.evaluate(()=>{const o={knock:0,add:0,fuel:0,hold:0};document.querySelectorAll('#sugWrap td[data-why]').forEach(td=>o[td.dataset.why]++);return o});
  console.log('    suggestion cells:',JSON.stringify(sug));
  ok(sug.knock>0,'Detects knock retard on CNG at high load');
  ok(sug.add>0,'Finds cells safe to add advance');
  const checks=await p.innerText('#obdChecks');
  ok(checks.includes('matches ECU RPM'),'RPM cross-check stays correct during the drive',checks.slice(0,160));
  ok(checks.includes("doesn't match the ECU's MAP"),'Load-input mismatch against ECU MAP detected',checks.slice(0,200));
  // demo ECU MAP = 25+0.7*load% -> expected 0% at 20 kPa = 400-7.1*41 = 107 mV, 100% at 100 kPa = 4774 mV
  await p.click('#bApplyLoad');await wait(800);
  const lc=await p.evaluate(()=>[+st.demo.cfg.loadVmin,+st.demo.cfg.loadVmax]);
  ok(Math.abs(lc[0]-107)<150&&Math.abs(lc[1]-4774)<150,'Load calibration applied from ECU MAP fit',JSON.stringify(lc));
  const before=await p.evaluate(()=>st.map.map(r=>r.join(',')).join('|'));
  await p.click('#bApplySug');
  const after=await p.evaluate(()=>st.map.map(r=>r.join(',')).join('|'));
  ok(before!==after,'Apply suggestions changes the map');
  ok(await p.evaluate(()=>st.map.flat().every(v=>v>=0&&v<=10)),'Map stays within 0…max advance');
  await p.click('#bObdDisc');await wait(500);
  ok((await p.textContent('#obdConn')).includes('not connected'),'OBD disconnects cleanly');
  if(process.env.SHOT_DIR)await p.screenshot({path:path.join(process.env.SHOT_DIR,'calibrator-e2e.png'),fullPage:true});
  await p.close();

  /* ---------------- E2E: fuel-trim analyzer ---------------- */
  console.log('E2E: OBD-II fuel-trim analyzer');
  p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
  await p.goto(base+'/index.html');await p.evaluate(()=>localStorage.clear());await p.reload();
  await p.click('#btnDemo');await wait(1500);
  await p.fill('#minSamples','3');await p.click('#btnRec');await wait(20000);
  await p.click('[data-fuel=cng]');await wait(20000);
  const corr=await p.$$eval('#mapCorr td:not(.empty)',t=>t.length);
  ok(corr>0,'Correction map computed',corr);
  ok((await p.innerText('#findings')).includes('Lean at high RPM'),'Diagnosis flags lean at high load');
  await p.click('#btnReadDtc');await wait(1500);
  ok((await p.innerText('#dtcBox')).includes('P0171'),'CAN fault code decoded as P0171');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#btnCsv')]);
  ok(dl.suggestedFilename()==='cng-correction-map.csv','CSV export downloads');
  await p.close();

  ok(errs.length===0,'No JavaScript errors on any page',errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail?1:0);
})();
