import test from 'node:test';
import assert from 'node:assert/strict';
import {openLinuxBrowser, previewHtml, zoomPreview} from '../mods/files-plus-linux/html.js';
import {clickKind} from '../mods/files-plus-linux/kinds.js';

test('plain HTML uses a local pane in the original tab without shell interpolation', async () => {
  const rel = 'some files/<hello>.HTM'; assert.equal(clickKind(rel), 'html'); assert.equal(clickKind('demo.html'), 'html');
  const ctx={root:'/my work',rel,tab:'t1',space:'s1'};const calls=[];
  const api={appHome:()=>'/app',readTextFile:async p=>p.endsWith('config.json')?JSON.stringify({host:'/tools/herdr-chat-host',node:'/bin/node'}):'helper',hc:async args=>{calls.push(args);return {code:0,stdout:'{"address":"term1"}'}}};
  await previewHtml(ctx,api);assert.deepEqual(calls[0].slice(-4),['/bin/node','/tools/herdr-chat-preview.mjs','/my work',rel]);assert.ok(calls[0].includes('herdr.tab=t1'));
  await assert.rejects(previewHtml({...ctx,on:'remote'},api));await assert.rejects(previewHtml({...ctx,rel:'../outside.html'},api));assert.equal(calls.length,1);
});
test('waits for the matching pane, then focuses and zooms exactly once', async () => {
  let tick=0; const calls=[];
  await zoomPreview('t1','tab',{focused:()=>({tab:'tab'}),panes:()=>tick ? [{tab:'tab',pane:'p1',terminal:'t1',zoomed:tick>1}] : [],run:(cmd,{pane})=>calls.push([cmd,pane]),sleep:async()=>{tick++;}});
  assert.deepEqual(calls,[['pane.focus','p1'],['pane.zoom','p1']]);
});
test('does not steal focus after switching tabs', async () => {
  let tab='start'; await zoomPreview('t1',tab,{focused:()=>({tab}),panes:()=>[],run:()=>assert.fail('unexpected action'),sleep:async()=>{tab='other';}});
});
test('desktop action uses default browser rather than MIME editor, with a quoted URI',async()=>{
  const calls=[];await openLinuxBrowser('/game development/file#1%.html',async (cmd,args)=>{calls.push([cmd,args]);return {code:0,stdout:'my-browser.desktop\n'}});
  assert.deepEqual(calls[1],['gtk-launch',['my-browser.desktop','file:///game%20development/file%231%25.html']]);
});
