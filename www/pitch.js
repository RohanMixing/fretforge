/* FretForge – Pitch-Detection, gemeinsam für Stimmgerät und spätere Tonerkennung.
   Kennt weder Mikrofon noch UI: bekommt einen AudioNode und meldet Frequenzen in Hz.
   Kammerton, Stimmung und Notennamen rechnet der Aufrufer.

   Klassisches Script (kein ES-Modul), global: window.FFPitch
   Vorgaben (CLAUDE.md): McLeod (MPM) statt FFT-Spitze, ca. 85 ms Fenster, Anschlag ignorieren,
   Noise Gate + Mindest-Clarity + Median. Keine EQ-Korrektur pro Gerät. */
(function(){
  'use strict';
  const DEF={
    win:4096,          // Messfenster: 4096 Samples = 85 ms bei 48 kHz (93 ms bei 44,1 kHz). Für Bass später größer.
    fmin:60,fmax:1400, // Suchbereich: unter tiefem E (auch Drop D) bis über Bund 12 der hohen e-Saite
    k:.93,             // MPM: erster Gipfel mit mind. 93 % des höchsten gewinnt (gegen Oktavfehler)
    gateOpen:.008,     // Noise Gate mit Hysterese: öffnet erst ab RMS .008 (ca. −42 dBFS) ...
    gateClose:.004,    // ... und schließt erst unter .004 (ca. −48 dBFS). Kein Flattern an der Schwelle.
    clarity:.9,        // Mindest-Sicherheit, bevor überhaupt etwas gemeldet wird
    attack:100,        // ms nach einem Anschlag ignorieren (gezupfte Saite ist kurz zu hoch)
    onset:1.8,         // Pegelsprung um diesen Faktor = neuer Anschlag ...
    onsetWin:1024,     // ... gemessen über die letzten 1024 Samples (ca. 21 ms), nicht das ganze Fenster:
                       //     sonst geht ein neuer Anschlag unter, solange die alte Saite noch laut klingt.
                       //     NUR ein Pegelsprung zählt als Anschlag. Ein abklingender Ton erzeugt nie einen.
    stable:150,        // ms, die die Tonhöhe nach dem Anschlag-Fenster stabil sein muss, bis „stable“ gesetzt wird ...
    stableTol:35,      // ... innerhalb von ±35 Cent
    jump:50,           // Tonhöhensprung > 50 Cent (2 Messungen in Folge): Median neu beginnen (Stimmgerät zieht
                       //     schneller nach). Das ist KEIN neuer Anschlag.
    med:5,medMin:3,    // Median über die letzten 5 Messungen, frühestens ab 3
    step:35            // ms zwischen zwei Messungen
  };

  /* McLeod Pitch Method: normierte Autokorrelation (NSDF), Gipfel wählen, parabolisch verfeinern.
     Reine Funktion, testbar ohne Audio. Gibt {f, clarity} oder null. */
  let nsdf=null,sq=null;
  function mpm(x,sr,o){
    o=o||DEF;
    const n=x.length,minL=Math.max(2,Math.floor(sr/o.fmax)),maxL=Math.min(n>>1,Math.ceil(sr/o.fmin));
    if(!nsdf||nsdf.length<maxL+2)nsdf=new Float32Array(maxL+2);
    if(!sq||sq.length<n+1)sq=new Float64Array(n+1);
    for(let i=0;i<n;i++)sq[i+1]=sq[i]+x[i]*x[i];
    for(let t=0;t<=maxL+1;t++){
      let r=0;const e=n-t;for(let j=0;j<e;j++)r+=x[j]*x[j+t];
      const m=sq[e]+(sq[n]-sq[t]);nsdf[t]=m>0?2*r/m:0;
    }
    const peaks=[];let pos=false,best=-1,bi=-1;
    for(let t=1;t<=maxL;t++){
      const a=nsdf[t-1],b=nsdf[t];
      if(!pos&&a<=0&&b>0){pos=true;best=-1;bi=-1}
      if(pos&&b>best){best=b;bi=t}
      if(pos&&a>0&&b<=0){if(bi>=minL)peaks.push(bi);pos=false}
    }
    if(pos&&bi>=minL&&bi<maxL)peaks.push(bi);
    if(!peaks.length)return null;
    let top=-1;for(const p of peaks)if(nsdf[p]>top)top=nsdf[p];
    const t=peaks.find(p=>nsdf[p]>=o.k*top);
    const a=nsdf[t-1],b=nsdf[t],c=nsdf[t+1],den=a-2*b+c;
    const sh=den?(a-c)/(2*den):0;
    return {f:sr/(t+sh),clarity:Math.min(1,b-(a-c)*sh/4)};
  }
  function median(a){const s=[...a].sort((x,y)=>x-y),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2}

  /* Hängt sich an einen AudioNode (z. B. von FFAudioInput) und ruft onPitch auf:
     {f, clarity, rms, pluck, at, stable} bei Ton, null bei Stille (Gate zu). Während des Anschlags kommt nichts.
     pluck:  laufende Nummer des Anschlags, zu dem die Messung gehört. Zählt NUR bei einem Pegelsprung hoch.
     at:     Zeitpunkt dieses Anschlags (performance.now()-Zeitbasis). Der Aufrufer kann damit alles verwerfen,
             was vor einem bestimmten Moment angeschlagen wurde (z. B. vor Ende einer Pause), und die
             Antwortzeit ab dem Anschlag statt ab der Erkennung messen.
     stable: Tonhöhe seit mind. `stable` ms innerhalb ±`stableTol` Cent. Bewertungen nur damit, das Stimmgerät
             zeigt auch die Messungen davor.
     Gibt {stop, plucks, lastOnset} zurück. */
  function attach(node,onPitch,opts){
    const o=Object.assign({},DEF,opts),ctx=node.context;
    const an=ctx.createAnalyser();an.fftSize=o.win;
    const buf=new Float32Array(o.win);
    node.connect(an);
    let raf=0,last=0,env=0,onset=-1e9,plucks=0,hist=[],silent=false,jumps=0,open=false,stRef=0,stSince=0;
    const cents=(a,b)=>1200*Math.log2(a/b);
    const resetNote=()=>{hist=[];jumps=0;stRef=0};
    function frame(now){
      raf=requestAnimationFrame(frame);
      if(now-last<o.step)return;last=now;
      an.getFloatTimeDomainData(buf);
      let ss=0,ssS=0;const n=buf.length,from=n-Math.min(o.onsetWin,n);
      for(let i=0;i<n;i++){const v=buf[i]*buf[i];ss+=v;if(i>=from)ssS+=v}
      const rms=Math.sqrt(ss/n),rmsS=Math.sqrt(ssS/(n-from));
      if(rmsS>o.gateOpen&&rmsS>env*o.onset){onset=now;plucks++;resetNote()}   // neuer Anschlag (nur Pegelsprung)
      env=Math.max(rmsS,env*.85);
      /* Noise Gate mit Hysterese */
      if(!open&&rms>=o.gateOpen)open=true;
      else if(open&&rms<o.gateClose)open=false;
      if(!open){resetNote();if(!silent){silent=true;onPitch(null)}return}
      silent=false;
      if(now-onset<o.attack)return;                       // Anschlag abwarten, letzte Anzeige bleibt stehen
      const p=mpm(buf,ctx.sampleRate,o);
      if(!p||p.clarity<o.clarity||p.f<o.fmin||p.f>o.fmax)return;
      if(hist.length>=o.medMin&&Math.abs(cents(p.f,median(hist)))>o.jump){
        if(++jumps<2)return;                              // einzelner Ausreißer: ignorieren
        resetNote();                                      // Tonhöhe hat sich verändert: Median/Stabilität neu
      }else jumps=0;
      /* Stabilität: seit wann bleibt die Tonhöhe innerhalb ±stableTol? */
      if(!stRef||Math.abs(cents(p.f,stRef))>o.stableTol){stRef=p.f;stSince=now}
      hist.push(p.f);if(hist.length>o.med)hist.shift();
      if(hist.length>=o.medMin)onPitch({f:median(hist),clarity:p.clarity,rms,pluck:plucks,at:onset,stable:now-stSince>=o.stable});
    }
    raf=requestAnimationFrame(frame);
    onPitch(null);silent=true;
    return {stop(){cancelAnimationFrame(raf);try{node.disconnect(an)}catch(e){}},
      get plucks(){return plucks},get lastOnset(){return onset}};
  }

  window.FFPitch={attach,mpm,DEFAULTS:DEF};
})();
