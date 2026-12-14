// Render the web score to PCM assets for offline native playback.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/audio.js'), 'utf8');
const { cues, progression } = vm.runInNewContext(source.slice(source.indexOf('const cues'), source.indexOf('class GameAudio')) + '({ cues, progression })');
const dir = path.join(root, 'flutter_app/assets/audio');
fs.mkdirSync(dir, {recursive:true});
const rate = 22050;
function render(name, notes, loopSeconds) {
  const seconds = loopSeconds || Math.max(...notes.map(([, , d, , , at=0]) => d+at));
  const samples = new Float32Array(Math.ceil(seconds*rate));
  for (const [from,to,duration,gain,type='triangle',offset=0] of notes) {
    let phase = 0;
    const attack = Math.min(.017,duration*.2);
    for(let i=0;i<duration*rate;i++) {
      const t=i/rate;
      phase += 2*Math.PI*from*(to/from)**(t/duration)/rate;
      const sine=Math.sin(phase);
      const wave=type==='sine'?sine:2/Math.PI*Math.asin(sine);
      const amplitude=t<attack?.0001*(gain/.0001)**(t/attack):gain*(.0001/gain)**((t-attack)/(duration-attack));
      samples[(Math.round(offset*rate)+i)%samples.length]+=wave*amplitude;
    }
  }
  const bytes=Buffer.alloc(44+samples.length*2);
  bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40);
  samples.forEach((s,i)=>bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,s))*32767),44+2*i));
  fs.writeFileSync(path.join(dir,name+'.wav'),bytes);
}
for(const [name,notes] of Object.entries(cues))render(name,notes);
[215,243,267,286,320].forEach((p,i)=>render('bite'+i,[[p*1.38,p*.78,.071,.14,'sine']]));
const notes=[];
progression.forEach((m,bar)=>m.forEach((_,beat)=>{
  const at=(bar*8+beat)*.3;
  if(!beat)notes.push([m[0],m[0],1.42,.21,'sine',at]);
  if(beat!==3 && beat!==6){const p=m[1+beat%7];notes.push([p,p,.47,beat%2?.085:.14,'triangle',at],[p*2,p*2,.45,.028,'sine',at+.12]);}
}));
render('music',notes,progression.length*8*.3);
