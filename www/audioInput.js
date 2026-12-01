/* FretForge – Mikrofon-Zugriff
   Einzige Stelle, die das Mikrofon öffnet. Kennt weder Tonerkennung noch UI.
   Liefert einen MediaStreamAudioSourceNode im AudioContext des Aufrufers.

   Klassisches Script (kein ES-Modul), damit es auch per file:// und in der Capacitor-WebView ohne Build läuft.
   Global: window.FFAudioInput

   Capacitor/Android: Die WebView fragt RECORD_AUDIO über Capacitor an (Manifest: RECORD_AUDIO, MODIFY_AUDIO_SETTINGS).
   Soll später die Android-Quelle UNPROCESSED (sonst VOICE_RECOGNITION) genutzt werden, braucht es ein natives Plugin.
   Das wird HIER eingehängt; die Schnittstelle start()/stop() bleibt gleich, Tonerkennung und UI merken nichts davon. */
(function(){
  'use strict';
  /* Kein Sprach-Processing: das drückt gehaltene Töne weg oder lässt sie pumpen. */
  const CONSTRAINTS={audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}};
  let stream=null,source=null,tok=0; // tok: jeder start()/stop() zählt hoch; ein überholter start() gibt sein Mikrofon sofort wieder frei

  const supported=()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);

  /* Fehler auf feste Codes abbilden, damit die UI nicht Browser-Fehlernamen kennen muss:
     'denied' | 'nomic' | 'busy' | 'unsupported' | 'failed'
     'aborted': start() wurde von stop() oder einem neueren start() überholt (kein echter Fehler, UI ignoriert ihn) */
  function code(e){
    const n=e&&e.name;
    if(n==='NotAllowedError'||n==='SecurityError'||n==='PermissionDeniedError')return 'denied';
    if(n==='NotFoundError'||n==='OverconstrainedError'||n==='DevicesNotFoundError')return 'nomic';
    if(n==='NotReadableError'||n==='TrackStartError'||n==='AbortError')return 'busy';
    return 'failed';
  }
  function fail(c,cause){const e=new Error('audioInput: '+c);e.code=c;e.cause=cause;return e}

  /* ctx: AudioContext des Aufrufers. Ihn VOR dem Aufruf synchron in der Nutzergeste anlegen/fortsetzen,
     nach dem await von getUserMedia ist die Geste weg. */
  async function start(ctx){
    if(source&&source.context===ctx)return {source,sampleRate:ctx.sampleRate,settings:settings()};
    stop();const my=++tok;
    if(!supported())throw fail('unsupported');
    let s;
    try{s=await navigator.mediaDevices.getUserMedia(CONSTRAINTS)}
    catch(e){if(my!==tok)throw fail('aborted',e);throw fail(code(e),e)}
    if(my!==tok){s.getTracks().forEach(t=>t.stop());throw fail('aborted')}   // inzwischen gestoppt oder neu gestartet
    stream=s;
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    source=ctx.createMediaStreamSource(stream);
    return {source,sampleRate:ctx.sampleRate,settings:settings()};
  }
  function stop(){
    tok++;
    try{source&&source.disconnect()}catch(e){}
    if(stream)stream.getTracks().forEach(t=>t.stop());
    stream=source=null;
  }
  /* Was der Browser tatsächlich eingestellt hat (manche ignorieren die Wünsche). Für Diagnose. */
  function settings(){
    const t=stream&&stream.getAudioTracks()[0];
    try{return t&&t.getSettings?t.getSettings():{}}catch(e){return {}}
  }

  window.FFAudioInput={start,stop,supported,settings,CONSTRAINTS,get active(){return !!stream}};
})();
