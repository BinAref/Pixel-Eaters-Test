// Run from any directory after updating the web catalogs or artwork.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const app = path.join(root, 'flutter_app');
const assets = path.join(app, 'assets');
const { boardFor, campaignDifficulty } = require('../js/engine');
const sandbox = { window: {} };
for (const name of ['campaign','levels','challenge-names']) {
  vm.runInNewContext(fs.readFileSync(path.join(root,'js',name+'.js'),'utf8'),sandbox);
}
const { PIXEL_CAMPAIGN: campaign, PIXEL_LEVELS: challenges, PIXEL_CHALLENGE_NAMES: names } = sandbox.window;
function write(file, data) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,JSON.stringify(data));
}
const trace = {};
for (const [i,level] of [...campaign,...challenges].entries()) {
  if (i < campaign.length) level.difficulty = campaignDifficulty(i+1);
  else level.name = [names[level.code] ?? level.name, level.name];
  const board = boardFor(level);
  const bytes = Buffer.alloc(board.left*2);
  const heads = [0,0,0,0];
  let cursor = 0;
  for (const [step,lane] of level.solution.entries()) {
    const [color,count] = level.queues[lane][heads[lane]++];
    const x = (((step*7+lane)%6+.5)/6)*board.width-.5;
    for (let j=0;j<count;j++) {
      const picked = board.biteWithPath(color,{x,gap:1});
      if (!picked) throw new Error(level.code+' invalid solution');
      bytes.writeUInt16LE(picked[0],cursor);
      cursor += 2;
    }
  }
  if (board.left) throw new Error(level.code+' incomplete solution');
  trace[level.source+'/'+level.code] = bytes.toString('base64');
}
write(path.join(assets,'data','levels.json'),{campaign,challenges});
write(path.join(app,'test','fixtures','bites.json'),trace);
for (const dir of ['campaign','openmoji','twemoji','fonts']) {
  fs.cpSync(path.join(root,'assets',dir),path.join(assets,dir),{recursive:true});
}
fs.cpSync(path.join(root,'assets/interface/ui'),path.join(assets,'ui'),{recursive:true});
fs.copyFileSync(path.join(root,'assets/interface/character-frames.png'),path.join(assets,'ui','character-frames.png'));
fs.copyFileSync(path.join(root,'LICENSES.txt'),path.join(assets,'LICENSES.txt'));
console.log(campaign.length+' campaign stages and '+challenges.length+' challenges exported with exact bite traces.');
