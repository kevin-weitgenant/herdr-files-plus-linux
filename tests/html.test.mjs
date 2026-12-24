import test from 'node:test';
import assert from 'node:assert/strict';
import {openLinuxBrowser, previewHtml} from '../mods/files-plus-linux/html.js';
import {clickKind} from '../mods/files-plus-linux/kinds.js';

test('plain HTML uses a local pane in the original tab without shell interpolation', async () => {
  const rel = 'some files/<hello>.HTM'; assert.equal(clickKind(rel), 'html'); assert.equal(clickKind('demo.html'), 'html');
  const ctx={root:'/my work',rel,tab:'t1',space:'s1'};const calls=[];
  const api={appHome:()=>'/app',readTextFile:async p=>p.endsWith('config.json')?JSON.stringify({host:'/tools/herdr-chat-host',node:'/bin/node'}):'helper',hc:async args=>{calls.push(args);return {code:0}}};
  await previewHtml(ctx,api);assert.deepEqual(calls[0].slice(-4),['/bin/node','/tools/herdr-chat-preview.mjs','/my work',rel]);assert.ok(calls[0].includes('herdr.tab=t1'));
  await assert.rejects(previewHtml({...ctx,on:'remote'},api));await assert.rejects(previewHtml({...ctx,rel:'../outside.html'},api));assert.equal(calls.length,1);
});
test('desktop action uses default browser rather than MIME editor, with a quoted URI',async()=>{
  const calls=[];await openLinuxBrowser('/game development/file#1%.html',async (cmd,args)=>{calls.push([cmd,args]);return {code:0,stdout:'my-browser.desktop\n'}});
  assert.deepEqual(calls[1],['gtk-launch',['my-browser.desktop','file:///game%20development/file%231%25.html']]);
});
