// Local HTML launchers. Inject the Herdr API so both dispatch paths can be tested without opening a window.
export async function previewHtml({root, rel, on, tab, space}, {appHome, readTextFile, hc}) {
  if (on || !tab || !space || [tab, space].some(id => id.includes('/'))) throw new Error('HTML preview needs a local Herdr tab');
  if (!root?.startsWith('/') || !rel || rel.startsWith('/') || rel.split('/').includes('..') || !/\.html?$/i.test(rel)) throw new Error('Expected an HTML file inside the Files folder');
  const config = JSON.parse(await readTextFile(`${appHome()}/mods/chat/config.json`) || '{}');
  if (!config.host?.startsWith('/')) throw new Error('Install Herdr Chat with HTML preview support, or choose Open in default browser');
  const helper = config.host.replace(/[^/]+$/, 'herdr-chat-preview.mjs');
  if (await readTextFile(helper) == null) throw new Error('Update Herdr Chat to install the HTML preview helper');
  const r = await hc(['run','--bg','--json','--no-parent','--cwd',root,'--label',`herdr.space=${space}`,'--label',`herdr.tab=${tab}`,'--label','files-plus.preview=1','--',config.node || 'node',helper,root,rel]);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim() || 'Could not open the HTML preview pane');
}

export async function openLinuxBrowser(path, exec) {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Expected a local absolute path');
  const uri = 'file://' + path.split('/').map(encodeURIComponent).join('/');
  // An HTML file's MIME handler can be an editor. Use the user's web browser instead.
  const setting = await exec('xdg-settings', ['get','default-web-browser']);
  const desktop = setting.stdout?.trim();
  if (setting.code !== 0 || !/^[\w][\w.\-]*\.desktop$/.test(desktop || '')) throw new Error('No default web browser is configured');
  const r = await exec('gtk-launch', [desktop, uri]);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim() || 'Could not open the default browser');
}
