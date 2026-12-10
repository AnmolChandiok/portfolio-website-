#include "Arduino.h"
int64_t simNow=0; std::vector<WriteRec> writes; int pinState[64]; SerialT Serial;
#include "../cng_optimizer/cng_optimizer.ino"
// physical engine
double RPM0=2500, ACC=0;
double rpmAt(double t){ return RPM0 + ACC*t; }
int main(int argc,char**argv){
  if(argc>1) RPM0=atof(argv[1]); if(argc>2) ACC=atof(argv[2]);
  std::string sc=argc>3?argv[3]:"normal";
  const double X=7.5; const int N=(sc=="362")?36:60,M=2; const double DEG=360.0/N;
  setup(); pinState[PIN_GAS_IN]=(sc=="gasoff")?0:1;
  if(sc=="362"){cfg.teeth=36;cfg.missing=2;}
  if(sc=="wrongcfg"){cfg.teeth=36;cfg.missing=1;}
  for(int r=0;r<RPM_BINS;r++)for(int c=0;c<LOAD_BINS;c++)cfg.map[r][c]=(uint8_t)(X*2);
  cfg.maxAdvHalfDeg=40; cfg.minRpm=500;
  // generate physical edges over 60 revs (120 cycles of 360)
  struct In{double t;int kind;int lvl;double ang;}; std::vector<In> ev;
  double ang=0,t=0,dt=1e-6; // integrate angle
  double nextAng=0; int revs=60;
  // crank teeth at k*6 deg, k=0..57 (teeth 58,59 missing); cam rising at 100 deg, falling at 280 deg of 720 cycle
  std::vector<std::pair<double,int>> camEdges={{100,1},{280,0}};
  double total=revs*360.0; double a=0; t=0;
  while(a<total){
    double rpm=std::max(300.0,rpmAt(t)); double da=rpm*6.0*dt; double na=a+da;
    for(double k=ceil(a/DEG)*DEG; k<na; k+=DEG){ int idx=((int)llround(k/DEG))%N; if(idx<N-M) ev.push_back({t*1e6,0,1,fmod(k,360)}); }
    for(auto&ce:camEdges){ double base=floor(a/720)*720; for(double c=base+ce.first;c<na;c+=720) if(c>=a) ev.push_back({t*1e6,1,ce.second,fmod(c,720)}); }
    a=na; t+=dt;
  }
  std::sort(ev.begin(),ev.end(),[](const In&x,const In&y){return x.t<y.t;});
  // map time->physical angle for analysis
  auto physAng=[&](int64_t tu){ // linear interpolate using crank events
    auto it=std::lower_bound(ev.begin(),ev.end(),(double)tu,[](const In&e,double v){return e.t<v;});
    return it; };
  int64_t lastCtl=0; double cutT=ev.back().t*0.7;
  bool sawRelayOn=false;
  for(auto&e:ev){
    if(sc=="dropout"&&e.t>cutT) break;
    sawRelayOn|=relayOn;
    while(qTail!=qHead && q[qTail].t<=(int64_t)e.t){ simNow=q[qTail].t; loop(); }
    simNow=(int64_t)e.t;
    if(simNow-lastCtl>=10000){ control(); lastCtl=simNow; }
    if(e.kind==0) onCrank(); else { pinState[PIN_CAM_IN]=e.lvl; onCam(); }
  }
  if(sc=="dropout"){ for(int i=0;i<100;i++){ simNow+=10000; control(); } }
  if(sc!="normal"&&sc!="362"){
    bool pass = sc=="gasoff"   ? (!sawRelayOn && !relayOn && advTicks==0) :
                sc=="wrongcfg" ? (!synced && !sawRelayOn && !relayOn) :
                sc=="dropout"  ? (sawRelayOn && !relayOn && !synced) : false;
    printf("scenario=%s relayEverOn=%d relayNow=%d synced=%d adv=%.2f syncErrors=%lu -> %s\n",sc.c_str(),sawRelayOn,relayOn,synced,
      advTicks*360.0/revTicks(),(unsigned long)syncErrors,pass?"PASS":"FAIL");
    return pass?0:1;
  }
  // analysis: physical cumulative angle at a time from crank events list (only kind 0)
  std::vector<std::pair<double,double>> ca; double cum=0,prevA=-1; 
  for(auto&e:ev) if(e.kind==0){ if(prevA>=0){ double d=e.ang-prevA; if(d<=0) d+=360; cum+=d;} prevA=e.ang; ca.push_back({e.t,cum}); }
  auto cumAt=[&](double tu){ auto it=std::lower_bound(ca.begin(),ca.end(),tu,[](auto&p,double v){return p.first<v;}); if(it==ca.begin()||it==ca.end()) return -1.0; auto p=it-1; return p->second+(it->second-p->second)*(tu-p->first)/(it->first-p->first); };
  // offset: first crank event angle
  double ang0=0; for(auto&e:ev) if(e.kind==0){ang0=e.ang;break;}
  // collect output crank rising edges in the last 10 revs
  double tStart=ev.back().t*0.8; std::vector<double> outT;
  for(auto&w:writes) if(w.pin==PIN_CRANK_OUT&&w.lvl==1&&w.t>tStart) outT.push_back(w.t);
  // find output gaps and check: teeth per rev, and physical angle of output tooth 0
  int teethSince=-1; double sumErr=0,maxErr=0; int n=0, badRev=0, revsChecked=0;
  for(size_t i=1;i<outT.size();i++){
    double p=outT[i]-outT[i-1], pp= i>1? outT[i-1]-outT[i-2]:p;
    if(p>1.5*pp){ if(teethSince>=0){ revsChecked++; if(teethSince!=N-M) badRev++; } teethSince=1;
      double phys=fmod(cumAt(outT[i])+ang0,360); double expect=360-X; double err=phys-expect; if(err>180)err-=360; if(err<-180)err+=360;
      sumErr+=err; maxErr=std::max(maxErr,fabs(err)); n++; }
    else if(teethSince>=0) teethSince++;
  }

  // cam check
  int camN=0; double camErrMax=0;
  for(auto&w:writes) if(w.pin==PIN_CAM_OUT&&w.lvl==1&&w.t>tStart){ double phys=fmod(cumAt(w.t)+ang0,720); double err=phys-(100-X); camErrMax=std::max(camErrMax,fabs(err)); camN++; }
  printf("rpm=%.0f acc=%.0f rpm/s | relay=%d synced=%d adv=%.2f deg | revs checked=%d wrongToothCount=%d | crank advance err mean=%.3f max=%.3f deg | cam edges=%d maxErr=%.3f deg | syncErrors=%lu -> %s\n",
    RPM0,ACC,relayOn,synced,advTicks*360.0/revTicks(),revsChecked,badRev,n?sumErr/n:0,maxErr,camN,camErrMax,(unsigned long)syncErrors,(relayOn&&synced&&badRev==0&&revsChecked>5&&maxErr<0.3&&camN>0&&camErrMax<0.3)?"PASS":"FAIL");
  return (relayOn&&synced&&badRev==0&&revsChecked>5&&maxErr<0.3&&camN>0&&camErrMax<0.3)?0:1;
}
