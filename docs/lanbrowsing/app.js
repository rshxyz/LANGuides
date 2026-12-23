'use strict';
// Give a bottom-aligned native picker enough room on short screens.
if(CSS.supports('appearance:base-select')&&CSS.supports('selector(::picker(select))')){
 const fitMenu=event=>{
  const select=event.target;
  if(!(select instanceof HTMLSelectElement)||select.matches(':open'))return;
  if(event.type==='keydown'&&!['Enter',' ','ArrowUp','ArrowDown','F4'].includes(event.key))return;
  const room=Math.min(224,innerHeight*.54,select.querySelectorAll('option:not([hidden])').length*38+24);
  const offset=select.getBoundingClientRect().bottom+room-innerHeight;
  if(offset>0)window.scrollBy({top:Math.ceil(offset),behavior:'instant'});
 };
 document.addEventListener('pointerdown',fitMenu,true);
 document.addEventListener('keydown',fitMenu,true);
}
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>n.toLocaleString('en-US'),opts=a=>a.map(([v,n])=>'<option value="'+esc(v)+'">'+esc(n)+'</option>').join(''),jstr=v=>JSON.stringify(v,null,2);
// Cell 1 stores the managed-only measurement. Cell 5 shows the selected LANBrowsing configuration.
const lanIndex=5;
const providerKey='default_search_provider_data.template_url_data';
const names=['Chrome','LANBrowsing','Trivalent','Brave Origin','Helium','LANBrowsing'],setMap=new Map(D.settings.map(r=>[r.key,r])),reviewMap=new Map(D.review.map(r=>[r.key,r]));
const data={};for(const mode of ['reg','disk']){
 data[mode]=D[mode].map(([key,cells,parent])=>{let link=D.mapping[parent||key],s=setMap.get(link),rev=reviewMap.get(parent||key);return {key,cells,parent,link,s,rev,cat:key.split('.')[0],title:rev?.title||s?.title||'',why:D.purpose[key]||rev?.why||s?.why||''}});
}
const regMap=new Map(data.reg.map(r=>[r.key,r])),diskMap=new Map(data.disk.map(r=>[r.key,r]));
const invModes={'all-settings':'all','created-files':'created','inventory':'reg','browser-registry':'browserReg','preferences':'disk','local-files':'browserDisk'};
const isRegister=m=>m==='reg'||m==='browserReg';
const fileMode=m=>['disk','browserDisk'].includes(m);
const routesByMode=Object.fromEntries(Object.entries(invModes).map(([k,v])=>[v,k]));
const inventoryCSV={all:'All-settings-inventory',created:'Files-created',browserDisk:'Local-State-on-disk',browserReg:'Registered-Local-State',reg:'Registered-preferences',disk:'Preferences-on-disk'};
const invFilename=m=>m==='browserDisk'?'Local State file':m==='browserReg'?'Registered browser-wide values':m==='reg'?'Registered profile values':'Preferences file';
function transferNote({key}){
 const note=D.transfer[key];
 return note?'<span class="transfer">'+esc(note)+'</span>':'';
}
function makeInventory(){
 for(const m of ['browserReg','browserDisk']){
  data[m]=D[m].map(([key,cells,link,title,why])=>{
   const s=setMap.get(link);
   for(const cell of cells){
    if(!cell||cell[1]<0)continue;
    const v=cell[3]==='false'?'Off':cell[3]==='true'?'On':cell[3];
    cell[0]=stateLabel(key,v);
    if(key==='performance_tuning.high_efficiency_mode.state'&&v==='2')cell[0]='On';
   }
   return {key,cells,link,s,title,why,cat:key.split('.')[0],scope:m};
  });
 }
}
function familyCount(){return data[mode]?.filter(r=>isBravePath(r.key)).length||0}
function inspectBrowserValue(r){
 const disk=r.scope==='browserDisk',peer=disk?'browserReg':'browserDisk',other=data[peer].find(o=>o.key===r.key);
 $('modalTitle').textContent=r.title||invFilename(r.scope);
 let x='<code>'+esc(r.key)+'</code><p>'+esc(r.why)+'</p>'+actionMarkup(inventoryInfo(r),true);
 if(r.s)x+='<button class="link" data-setting="'+esc(r.s.key)+'">'+esc(r.s.title)+' ›</button>';
 x+=detailsTable(r,disk);
 if(other&&other.cells.some(Boolean))x+='<h3>Related view</h3>'+jump(r.key,peer);
 else if(!disk)x+='<p>This key had no saved value in the Local State files examined.</p>';
 if(r.s?.kind==='Managed profile')x+=managedChoiceLink(r.s.key);
 if(D.localAudit.some(v=>v.key===r.key))x+=stateLink(r.key);
 $('detail').innerHTML=x;if(!$('modal').open)$('modal').showModal();$('detail').scrollTop=0;
}
function managedChoiceLink(key){
 return '<p><button class="link" data-recommendation="'+esc(key)+'">View managed recommendation for '+esc(key)+' ›</button></p>';
}
// A helper selection uses the measured profile and Local State defaults together.
const appliedBy={managed:'Managed profile',initial:'Python helper · Preferences',local:'Python helper · Local State'};
const setupLabels={
 'Managed profile':appliedBy.managed,'Managed policy':appliedBy.managed,
 'Initial preferences file':appliedBy.initial,'Initial file':appliedBy.initial,'Initial preference':appliedBy.initial,
 'Local State':appliedBy.local,'Local State template':appliedBy.local
};
const setupLabel=source=>setupLabels[source]||source;
const inputs={managed:1,helper:2|4};
let mix=inputs.managed|inputs.helper;
const hasPolicy=()=>Boolean(mix&inputs.managed),hasHelper=()=>Boolean(mix&inputs.helper);
const mixLabel=()=>[hasPolicy()&&appliedBy.managed,hasHelper()&&'Python helper'].filter(Boolean).join(' + ')||'Chrome defaults';
const mixSlug=()=>[hasPolicy()&&'managed',hasHelper()&&'python-helper'].filter(Boolean).join('-')||'chrome-defaults';
const scopeName={reg:'Profile',browserReg:'Local State',disk:'Preferences file',browserDisk:'Local State file',created:'File'};
const originalCells=new Map();
function filePurpose(key){
 if(key==='Data/Default/Preferences')return 'Chrome creates this file for each profile. The Python helper updates selected preferences in the chosen profile.';
 if(key==='Data/Local State')return 'Chrome creates this file for all profiles sharing a data directory. The Python helper updates selected browser-wide values.';
 if(key.endsWith('Secure Preferences'))return 'Protected profile settings and integrity data. Inspect settings through the browser.';
 if(key.endsWith('/Preferences'))return 'Saved state for an internal browser profile, separate from the regular user profile.';
 if(key.endsWith('/First Run'))return 'Marker that records first-run setup.';
 if(key.includes('/Variations'))return 'Feature rollout configuration or recovery data. File presence alone does not show whether rollouts are enabled.';
 if(key.endsWith('/Last Version'))return 'Version of the browser that last used this data directory.';
 if(/-journal$|-wal$|\.journal$/.test(key))return 'Database journal for pending writes and recovery.';
 if(/\/(LOG(\.old)?|LOCK|CURRENT|MANIFEST-.+|.+\.log|.+\.ldb)$/.test(key))return 'Internal database file for the named storage area. It can hold records, a lock, a log or database metadata.';
 if(key.includes('/Code Cache/'))return 'Cache for code the browser has processed.';
 if(/GPUCache|GraphiteCache|WebGPUCache/.test(key))return 'Graphics cache created by the rendering system.';
 if(key.startsWith('Cache/'))return 'Cache data or an index under the browser’s cache directory.';
 if(/\/Cookies$/.test(key))return 'Cookie database. An empty database can exist on a new profile.';
 if(/\/History$/.test(key))return 'Browsing and download history database.';
 if(/\/Login Data/.test(key))return 'Sign-in storage. The file may exist even with password saving disabled.';
 if(/Web Data/.test(key))return 'Browser form and account data store. Its presence does not establish what is saved.';
 if(/Sessions/.test(key))return 'Session and tab recovery data.';
 if(/Local Storage|Session Storage|WebStorage|Service Worker/.test(key))return 'Storage and metadata for sites or background web services.';
 if(/Favicons|Top Sites|Shortcuts/.test(key))return 'Local records used by navigation, icons and frequently visited sites.';
 if(/Extension|extensions_/.test(key))return 'Extension state or installation cache, including built-in components.';
 if(/Network|Reporting and NEL|Trust Tokens|Certificate/.test(key))return 'Network, reporting or certificate state initialized by the browser.';
 return 'Browser-created file. Its exact contents were not inspected.';
}
function fileCell(key,pair,seed){
 const [a,b]=pair;
 if(!a&&!b)return null;
 const origin=key==='Data/Local State'&&seed?appliedBy.local:key==='Data/Default/Preferences'&&seed?appliedBy.initial:'Browser-created';
 const count=Math.max(a,b)>1?' · '+a+' → '+b:'';
 return [(a&&b?'Both launches':a?'First launch only':'After restart only')+count,JSON.stringify(pair),origin,JSON.stringify(pair),1];
}
function prepareCatalog(){
 for(const [key,purpose] of Object.entries(auditPurposes)){
  const row=regMap.get(key);
  if(row)row.why=purpose;
 }
 for(const [k,rows] of Object.entries(D.samples.extra)){
  for(const [key,why] of rows){
   const r={key,why,cells:Array(6).fill(null),cat:key.split('.')[0],title:'',scope:k==='browserDisk'?k:undefined};
   data[k].push(r);if(k==='disk')diskMap.set(key,r);
  }
 }
 for(const [k,measurements] of Object.entries(D.samples.sources)){
  for(const row of data[k]){row.store=k;originalCells.set(row,row.cells)}
  for(const [index,pool,ids] of measurements){
   const row=data[k][index];
   if(k==='browserReg'||k==='browserDisk'){
    for(const cell of pool){
     if(!cell||cell[1]<0||!cell[3])continue;
     const raw=cell[3]==='true'?'On':cell[3]==='false'?'Off':cell[3];
     cell[0]=stateLabel(row.key,raw,cell[0]);
    }
   }
   row.runs=Array.from(ids,c=>pool[Number(c)]);
  }
 }
 data.created=D.samples.files.map(([key,counts])=>{
  const cell=(i)=>fileCell(key,counts[i],Boolean((key==='Data/Local State'?4:key==='Data/Default/Preferences'?2:0)&i)&&i<8);
  return {key,cat:key.startsWith('Cache/')?'Cache directory':key.startsWith('Data/Default/')?'Profile directory':key.startsWith('Data/System Profile/')?'System profile':'Browser data directory',store:'created',why:filePurpose(key),cells:[cell(0),cell(1),cell(8),cell(9),cell(10),cell(7)],runs:Array.from({length:8},(_,i)=>cell(i))};
 });
 const localKeys=new Set(data.browserReg.map(r=>r.key));
 data.all=[...data.reg,...data.browserReg,...data.disk.filter(r=>!regMap.has(r.key)),...data.browserDisk.filter(r=>!localKeys.has(r.key))];
 const examples=['bookmark_bar.show_on_all_tabs','hardware_acceleration_mode.enabled','dns_over_https.mode','credentials_enable_service','session.restore_on_startup'];
 const rank=r=>examples.includes(r.key)?examples.indexOf(r.key):examples.length;
 data.all.sort((a,b)=>rank(a)-rank(b)||a.key.localeCompare(b.key)||a.store.localeCompare(b.store));
}
function selectSample(active){
 for(const [r,old] of originalCells){
  if(!active){r.cells=old;continue}
  r.cells=old.slice();
  if(r.runs){r.cells[0]=r.runs[0];r.cells[lanIndex]=r.runs[mix]}
  classifyRun(r);
 }
 for(const r of data.created)r.cells[lanIndex]=r.runs[mix];
}
const helperNote='The comparison shows what the helper targets. The tests used matching templates in fresh profiles. Preview the helper to see which missing sections it will skip.';
for(const p of document.querySelectorAll('[data-helper-note]'))p.textContent=helperNote;
function drawMix(){
 $('mixLabel').textContent=mixLabel();
 $('mixLegend').textContent=mix===0?'LANBrowsing uses the same run as Chrome.':'The LANBrowsing column follows the selected configuration. Open a row for its source and saved value.';
}
const mixViews=new Set(['inventory','review','compare','sites','configuration-audit']);
const isSelected=kind=>kind==='Managed profile'?hasPolicy():hasHelper()&&['Initial preferences file','Local State'].includes(kind);
const browserRows=new Map();
const inactivePurpose={
 DownloadRestrictions:'Controls additional restrictions on downloaded files.',
 NTPOutlookCardVisible:'Controls the Outlook card on the new tab page.'
};
function comparisonRow(base){
 const {key,kind,localPath}=base;
 const isPolicy=kind==='Managed profile';
 const field=localPath?browserRows.get(localPath):regMap.get(base.mk||base.fields[0]);
 const cell=field?.runs?.[mix];
 const selected=isSelected(kind);
 let source='Chrome default',index=0,raw='',note='',jsonKey=key;
 if(isPolicy&&selected){
  source=appliedBy.managed;index=lanIndex;raw=JSON.stringify(base.raw);
 }else if(cell?.[2]==='Local State template'){
  source=appliedBy.local;index=lanIndex;raw=cell[3];jsonKey=localPath;
  if(isPolicy)note='The Python helper sets this editable Local State default. The managed profile is unchecked.';
 }else if(kind==='Initial preferences file'&&selected){
  source=appliedBy.initial;index=lanIndex;raw=cell?.[3]||JSON.stringify(base.raw);
 }else if(cell?.[2]==='Managed policy'){
  source=appliedBy.managed;index=1;raw=cell[3];
  note='The cookie policy also switched this profile preference off in the managed run.';
 }else if(!isPolicy){
  raw=cell?.[3]||'';
 }
 const vals=base.vals.slice(),sts=base.sts.slice();
 vals[lanIndex]=base.vals[index];sts[lanIndex]=base.sts[index];
 let why=selected?base.why:inactivePurpose[key]||base.why;
 if(key===providerKey&&!selected)why='Chrome reported Google before first-run choices. The profile controls the search engine and New Tab page.';
 let observedNote=note||(selected?base.note:'');
 if(!hasHelper()&&localIndex.get(localPath)?.seed&&isPolicy&&selected){
  observedNote='The managed profile enforces this setting even when the Python helper is unchecked.';
 }
 if(!hasPolicy()){
  if(key==='optimization_guide.on_device_foundational_model_user_settings'){
   why='Sets the user preference for Chrome’s on-device foundation model.';
   observedNote=selected?'The editable default starts off. No managed model block is selected.':'Both the managed profile and the Python helper are unchecked.';
  }
  if(key==='media_router.media_remoting.enabled')why='Lets a compatible receiver play media remotely.';
  if(key==='automated_password_change_enabled'&&selected)observedNote='The password manager switch starts off without an enforcing policy.';
 }

 return {...base,vals,sts,why,note:observedNote,selection:{source,raw,jsonKey,selected}};
}
function updateMix(){
 mix=Array.from($('mixControls').querySelectorAll('input:checked')).reduce((mask,b)=>mask|inputs[b.value],0);
 selectSample(true);drawMix();
 if(view==='sites'){renderSiteAudit();return}
 if(view==='configuration-audit'){configAudit.refresh();return}
 filterOptions($('source').value,$('group').value);
 render();
}
$('mixControls').addEventListener('change',updateMix);

$('catalogView').onchange=()=>go(routesByMode[$('catalogView').value]);
function inventoryHeader(){
 $('catalogView').value=mode;
 $('query').placeholder=mode==='created'?'Search relative paths or file purposes':'Search settings, policies or paths';
 const hint={all:'Five examples first, then A–Z',browserReg:'Shared across profiles',browserDisk:'Saved in Local State',reg:'One profile',disk:'Saved in Preferences',created:'First close → after restart'}[mode];
 $('catalogView').title=hint;
 $('modehelp').textContent=mode==='created'?hint:'';
 $('fileTools').hidden=mode!=='browserDisk';
 $('group').setAttribute('aria-label',mode==='created'?'Directory':'Preference prefix');

}
function inventorySource(r,i){
 const c=r.cells?.[i];if(!c)return '';
 let source=c[2];
 if(r.store==='created')return source;
 if(source==='Saved')return 'Saved file';
 if(source==='Built-in')return i===0||i===lanIndex?'Chrome default':names[i]+' default';
 if(source==='Managed')return 'Browser-managed';
 if(i===lanIndex&&setupLabels[source])return setupLabel(source);
 if(source==='Profile')return fileMode(r.store)?'Browser-written':c[4]?'Saved profile':'Profile';
 return source;
}
function catalogNote(r,i){
 const z=r.cells[i];if(!z)return '';
 const origin=inventorySource(r,i);
 if(r.store==='created'||fileMode(r.store))return origin;
 if(origin===appliedBy.managed&&i===lanIndex&&hasHelper()&&r.store==='browserReg'&&data.browserDisk.some(a=>a.key===r.key&&a.cells[i]?.[2]==='Local State template'))return appliedBy.managed+' · also targeted by '+appliedBy.local;
 if(i===lanIndex&&r.auditInfo?.coverage===appliedBy.managed&&origin!==appliedBy.managed){
  const override=regMap.get(r.s?.mk)?.runs?.[mix];
  if(override&&r.s.mk!==r.key)return origin+' · separate policy field = '+override[0];
  return origin+' · set by policy';
 }
 return origin+((z[4]&&!['Saved profile','Browser-written'].includes(origin))?' · saved':'');
}
function catalogDescription(r){
 if(r.store==='created')return r.cat;
 if(fileMode(r.store))return scopeName[r.store]+(mode==='all'?' · saved field':'');
 return scopeName[r.store];
}
function showFileDetails(r){
 $('modalTitle').textContent='Files created';
 const link=r.key==='Data/Default/Preferences'?'preferences':r.key==='Data/Local State'?'local-files':'';
 let text=code(r.key)+'<p>'+esc(r.why)+'</p><div class="scroll"><table class="mini"><thead><tr><th>Browser</th><th>First close</th><th>After restart</th><th>Source</th></tr></thead><tbody>';
 for(const i of cols()){
  const z=r.cells[i],counts=z?JSON.parse(z[3]):[0,0];
  text+='<tr><td>'+esc(names[i])+'</td><td>'+counts[0]+'</td><td>'+counts[1]+'</td><td>'+esc(z?.[2]||'Not observed')+'</td></tr>';
 }
 text+='</tbody></table></div><p>Counts cover regular files under the test data and cache directories. Generated names are grouped. An empty database can appear before its feature is used.</p>';
 if(link)text+='<button class="link" data-catalog="'+link+'">Inspect saved values ›</button>';
 $('detail').innerHTML=text;$('modal').showModal();$('detail').scrollTop=0;
}
function fileCSV(){
 const columns=cols().map(i=>[i,i===lanIndex?'LANBrowsing ('+mixLabel()+')':names[i]]);
 const files=mode==='created';
 const head=['Path','Scope','Related setting','Purpose',...(files?[]:['LANBrowsing coverage','Uncovered Trivalent default difference',...auditFields]),...columns.flatMap(([i,name])=>[name,name+' source',...(files?[name+' files at first close',name+' files after restart']:[name+' JSON',name+' saved on disk']),...(i===2?[]:[name+' vs Trivalent'])])];
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 const body=filtered.map(r=>[r.key,catalogDescription(r),r.s?.key||r.link||'',r.why,...(files?[]:[r.auditInfo.coverage||(r.auditInfo.present?'Unconfigured':'No LANBrowsing entry'),isRegister(r.store)?r.auditInfo.gap?'Yes':'No':'',...auditValues(r.auditInfo.generated,inventoryInfo(r))]),...columns.flatMap(([i])=>{
  const z=r.cells[i];
  return [value(r,i),inventorySource(r,i),...(files?JSON.parse(z?.[3]||'[0,0]'):[z?.[3]||'',z?z[4]?'Yes':'No':'']),...(i===2?[]:[fieldStatus(status(r,i))])];
 })]);
 return '\uFEFF'+[head,...body].map(a=>a.map(quote).join(',')).join('\r\n');
}

const topics={
install:['Install','For Google Chrome on Linux, use these two files for new and existing profiles.'],
'configuration-audit':['Configuration audit','Compare profile preferences and shared Local State. Clear both checkboxes for Chrome defaults.'],
local:['Local State','The Python helper updates Local State for all profiles in the same Chrome data directory.'],
sites:['Site settings audit','Select a settings address to copy it, then paste it into Chrome’s address bar.'],
compare:['LANBrowsing','LANBrowsing is Google Chrome on Linux with a machine-wide managed profile.\nA Python script adds or updates settings in the selected profile’s Preferences file and the shared Local State file.'],
'local-files':['All settings','Browser-wide values saved after restart. Select a path for details. Sensitive or variable values are withheld.'],
preferences:['All settings','Compare the Preferences files saved in fresh profiles after restart. Select a path to check the registered value.'],
'all-settings':['All settings','Compare the managed profile and Python helper together or separately. Clear both for Chrome defaults.'],
'created-files':['All settings','Browser data and cache files at first close and after restart. Generated names are grouped.'],
inventory:['All settings','Profile values and sources reported by each browser. Defaults and overrides can apply without a saved entry.'],
'browser-registry':['All settings','Values reported for this data directory. Profile and browser-wide keys can share a name and still have different values.'],
review:['User review','Check what could interrupt browsing and when to change a setting.'],
managed:['Managed profile','These policies apply across Chrome profiles. Review flags deprecated policies and other notices.'],
initial:['Initial preferences','The Python helper updates Preferences in the selected profile. The optional JSON template contains the same defaults.']};
let view='compare',mode='reg',relation='All',page=0,size=60,filtered=[],list=[];
const bravePathStorage='browser-report-hide-brave-paths';
const isBravePath=key=>/(^|\.)brave(?:[_.]|$)/i.test(key)||/^p3a(?:\.|$)/.test(key);

let hideBravePaths=true;
try{hideBravePaths=localStorage.getItem(bravePathStorage)!=='false'}catch{}
function setBravePathsHidden(hidden){
 hideBravePaths=hidden;
 try{localStorage.setItem(bravePathStorage,String(hidden))}catch{}
}
$('bravePaths').onclick=()=>{setBravePathsHidden(!hideBravePaths);render()};
function syncBravePaths(){
 const disk=view==='inventory'&&mode!=='created',button=$('bravePaths');
 const braveDiskCount=familyCount();
 button.hidden=!disk;
 if(!disk)return;
 button.textContent=hideBravePaths?'Show Brave paths':'Hide Brave paths';
 button.dataset.hidden=String(hideBravePaths);
 button.title=(hideBravePaths?'Show ':'Hide ')+braveDiskCount+' Brave paths, including Shields, Sync and integrity records. Other rows keep their Brave values.';
 const group=$('group');
 for(const option of group.options)option.hidden=hideBravePaths&&isBravePath(option.value);
 if(group.selectedOptions[0]?.hidden)group.value='';
 $('modehelp').textContent=fmt(braveDiskCount)+' Brave paths '+(hideBravePaths?'hidden':'included');
}
const optionalBrowsers=[3,4];
const columnStorage={inventory:'browser-report-hidden-inventory-columns',review:'browser-report-hidden-gap-columns',compare:'browser-report-hidden-compare-columns'};
const hiddenColumns=new Map();
for(const [tab,key] of Object.entries(columnStorage)){
 const hidden=new Set();
 try{
  const stored=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(stored))for(const id of optionalBrowsers)if(stored.includes(id))hidden.add(id);
 }catch{}
 hiddenColumns.set(tab,hidden);
}
function cols(){
 const hidden=hiddenColumns.get(view);
 return [0,2,lanIndex,...optionalBrowsers.filter(i=>!hidden?.has(i))];
}
function syncBrowserColumns(){
 const hidden=hiddenColumns.get(view);
 $('reviewColumns').hidden=!hidden;
 for(const button of $('reviewColumns').querySelectorAll('[data-browser]')){
  const id=Number(button.dataset.browser),off=hidden?.has(id)??false;
  button.textContent=(off?'Show ':'Hide ')+names[id];
  button.dataset.hidden=String(off);
  $('target').querySelector('option[value="'+id+'"]').hidden=off;
 }
 if(hidden?.has(Number($('target').value))){
  $('target').value=String(lanIndex);relation='All';
 }
}
$('reviewColumns').addEventListener('click',event=>{
 const button=event.target.closest('[data-browser]'),hidden=hiddenColumns.get(view);
 if(!button||!hidden)return;
 const id=Number(button.dataset.browser);
 if(hidden.has(id))hidden.delete(id);else hidden.add(id);
 try{localStorage.setItem(columnStorage[view],JSON.stringify([...hidden]))}catch{}
 render();
});
function browserHeader([name,subtitle]){
 return '<th scope="col">'+esc(name)+(subtitle?'<span>'+esc(subtitle)+'</span>':'')+'</th>';
}
const cmp=(z,t)=>!z&&!t?'Neither':!z||!t?'Missing':z[1]===-1||t[1]===-1?'Variable':z[1]===t[1]?'Same':'Different';
function status(r,i){if(r.sts)return r.sts[i];return i===2?(r.cells[2]?'Reference':'Missing'):cmp(r.cells[i],r.cells[2])}
const lanSources={'Built-in':'Chrome default','Managed':appliedBy.managed,...setupLabels};
function sourceLabel(r,i){
 if(view==='inventory'&&r.store)return inventorySource(r,i);
 const source=r.cells?.[i]?.[2]||'';
 if(i!==lanIndex)return source;
 if(r.vals)return (r.selection||comparisonRow(r).selection).source;
 return lanSources[source]||source;
}
function lanValueJSON(r){
 return (r.selection||comparisonRow(r).selection).raw;
}
function inventoryPurpose(r){
 if(r.scope&&r.link===r.key)return esc(r.why);
 const setting=r.s?.key||r.rev?.title;
 if(!setting)return esc(r.why);
 return '<code class="key lanValue">'+esc(setting)+'</code><span class="lanExplanation">'+esc(r.why)+'</span>';
}
function comparisonExplanation(r,i){
 const raw=lanValueJSON(r);
 const display=raw||(r.kind==='Managed profile'?'Policy unset':r.vals[i]);
 return valueWithExplanation(display,esc(r.why));
}
function valueWithExplanation(raw,explanationHTML){
 const value=raw.length>90
  ?'<details class="lanObject"><summary>View full JSON value</summary><code class="lanValue">'+esc(jstr(JSON.parse(raw)))+'</code></details>'
  :'<code class="lanValue">'+esc(raw||'No entry')+'</code>';
 return value+'<span class="lanExplanation">'+explanationHTML+'</span>';
}
function value(r,i){return r.vals?r.vals[i]:r.cells[i]?.[0]||(r.store==='created'?'Not observed':view==='inventory'&&fileMode(r.store||mode)?'No entry':'Absent')}
const chip=(s,c='')=>'<span class="chip '+c+'">'+esc(s)+'</span>',tag=st=>'<span class="cmp '+st+'">'+fieldStatus(st)+'</span>',code=k=>'<code class="key">'+esc(k)+'</code>';
const sourceInfo=r=>chip(setupLabel(r.kind),r.kind==='Managed profile'?'':'seed')+(['Deprecated','File only'].includes(r.audit)?chip(r.audit,'warn'):'');
const repoURL='https://github.com/secureblue/Trivalent/blob/3e4f72881417323d8f839ae96fd293d8fa8652a1/';
const openUrl=(u,label)=>'<a href="'+esc(u)+'" target="_blank" rel="noreferrer">'+esc(label)+'</a>';
const srcPatch=k=>{
 const z=advice.patches[k];if(!z)return '';
 return openUrl(repoURL+z[0]+'#L'+z[1]+'-L'+z[2],z[0].includes('/vanadium/')?'Vanadium patch':'Trivalent patch');
};
const initialFiles=Object.fromEntries(D.files.map(f=>[f.id,JSON.parse(f.content)]));
const currentManaged=initialFiles.managed;
const prefAt=(file,k)=>k.split('.').reduce((p,key)=>p?.[key],initialFiles[file]);
const bname={chrome:names[0],trivalent:names[2],recommended:names[lanIndex],'brave-origin':names[3],helium:names[4]};

const policyList=D.settings.filter(r=>r.kind==='Managed profile').map(r=>({title:r.title,key:r.key,reason:advice.managed[r.key],why:r.why,audit:r.audit,baseline:r.vals[0],trivalent:r.vals[2],now:r.vals[lanIndex],statusNow:r.sts[lanIndex],statusBase:r.sts[0],source:r}));
const commonPolicies=new Set(["CookiesAllowedForUrls","DefaultCookiesSetting","DefaultJavaScriptJitSetting","DefaultJavaScriptOptimizerSetting","DefaultJavaScriptSetting","Disable3DAPIs","ExtensionSettings","JavaScriptJitAllowedForSites","JavaScriptOptimizerAllowedForSites"]);
const prefList=D.settings.filter(r=>r.kind==='Initial preferences file').map(r=>({
 key:r.key,title:r.title,why:r.why,source:r,reason:advice.starter[r.key]
}));

let rRel='All',rRows=[],rFields=[],rHeaders=[];
const special=v=>v==='managed'||v==='initial';
// A blank provider record does not identify the engine reported by Settings.
const providerIndex={chrome:0,trivalent:2,'brave-origin':3,helium:4,recommended:lanIndex};
function word(v,key,id){
 if(key===providerKey)return setMap.get(key).vals[providerIndex[id]];
 if(key==='optimization_guide.contextual_cueing_setting_state')return ['No choice yet','On','Off'][v]??'Unset';
 if(v===undefined)return 'Unset';
 if(typeof v==='boolean')return v?'On':'Off';
 return ({1:'Allow',2:'Block',3:'Ask',4:'Delete on exit'})[v]||String(v);
}
function auditStatus(r,id){
 if(r.key===providerKey)return r.source.sts[providerIndex[id]];
 if(id==='trivalent')return 'Reference';
 const val=prefAt(id,r.key);
 return val===undefined?'Unset':JSON.stringify(val)===JSON.stringify(prefAt('trivalent',r.key))?'Same':'Different';
}
function pStatus(r,id){
 if(id==='trivalent')return 'Reference';
 return id==='chrome'?r.statusBase:r.statusNow;
}
function policyValue(r,id){
 if(id==='chrome')return r.baseline;
 if(id==='trivalent')return r.trivalent;
 return r.now;
}
const lifecycle={"AutofillAddressEnabled":"Deprecated","AutofillCreditCardEnabled":"Deprecated","AutofillPredictionSettings":"Deprecated","DefaultMediaStreamSetting":"Deprecated","PrivacySandboxAdMeasurementEnabled":"Deprecated","PrivacySandboxAdTopicsEnabled":"Deprecated","PrivacySandboxPromptEnabled":"Deprecated","PrivacySandboxSiteEnabledAdsEnabled":"Deprecated","privacy_sandbox.first_party_sets_enabled":"Policy retired","RemoteDebuggingAllowed":"File only"};
const deprecationSources={"AutofillAddressEnabled":[156,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/Miscellaneous/AutofillAddressEnabled.yaml#4"],"AutofillCreditCardEnabled":[156,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/Miscellaneous/AutofillCreditCardEnabled.yaml#4"],"AutofillPredictionSettings":[157,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/GenerativeAI/AutofillPredictionSettings.yaml#4"],"DefaultMediaStreamSetting":[25,"https://chromium.googlesource.com/chromium/src/+/refs/tags/25.0.1364.172/chrome/app/policy/policy_templates.json#2068"],"PrivacySandboxAdMeasurementEnabled":[144,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/PrivacySandbox/PrivacySandboxAdMeasurementEnabled.yaml#10"],"PrivacySandboxAdTopicsEnabled":[144,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/PrivacySandbox/PrivacySandboxAdTopicsEnabled.yaml#10"],"PrivacySandboxPromptEnabled":[149,"https://chromium.googlesource.com/chromium/src/+/refs/tags/149.0.7827.155/components/policy/resources/templates/policy_definitions/PrivacySandbox/PrivacySandboxPromptEnabled.yaml#3"],"PrivacySandboxSiteEnabledAdsEnabled":[144,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/PrivacySandbox/PrivacySandboxSiteEnabledAdsEnabled.yaml#10"],"privacy_sandbox.first_party_sets_enabled":[144,"https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.58/components/policy/resources/templates/policy_definitions/RelatedWebsiteSets/RelatedWebsiteSetsEnabled.yaml#13"]};
function choiceReason(key,text){
 const entry=deprecationSources[key];
 if(!entry)return esc(text);
 const [version,url]=entry,versionText='Chrome '+version;
 return esc(text).replace(versionText,()=>openUrl(url,versionText));
}
function recommendationValue(r,pol){
 return JSON.stringify(pol?currentManaged[r.key]:prefAt('recommended',r.key));
}
function noticeFor(k){return lifecycle[k]||''}
function noticeBadge(k){return noticeFor(k)?chip(noticeFor(k),'warn'):''}
// Each preview and its download use the same embedded file.
function setupFile(id){
 if(id==='helper')return {name:'apply-profile.py',content:D.helper,path:'Run as the Chrome profile owner',setup:'Python helper',type:'text/x-python;charset=utf-8'};
 const file=D.files.find(f=>f.id===id);
 const path=file.where;
 const setup={managed:'Managed profile',recommended:'Initial preferences',local:'Local State'}[id];
 return {name:file.file,content:file.content,path,setup,link:file.link};
}
function downloadChoice(id){
 const file=setupFile(id);
 save(file.name,file.content,file.type||'application/json');
}
function fileDetails(file){
 const reference=file.link?' · '+openUrl(file.link,'Reference'):'';
 return '<div class="previewPath"><span><strong>'+esc(file.setup)+'</strong>'+reference+'</span><code>'+esc(file.path)+'</code></div>';
}
function recommendationSummary(id,count,description){
 return '<p>'+esc(description)+'</p>'+fileDetails(setupFile(id))+'<strong>'+esc(count)+'</strong>';
}
function previewChoice(id){
 const file=setupFile(id);
 $('modalTitle').textContent=file.name;
 const container=$('detail');
 container.innerHTML='<div class="rulePane filePreview">'+
  '<div class="previewBar">'+fileDetails(file)+'<div class="row">'+
  '<button type="button" data-copy-code="'+(id==='helper'?'Python':'JSON')+'">Copy '+(id==='helper'?'Python':'JSON')+'</button>'+
  '<button type="button" class="primary" data-get="'+esc(id)+'">Download</button></div></div>'+
  '<span class="ruleStatus small" role="status"></span>'+
  '<pre tabindex="0" aria-label="'+esc(file.name)+'"></pre></div>';
 container.querySelector('pre').textContent=file.content;
 $('modal').showModal();
 container.scrollTop=0;
}
function choiceSetup(){
 const pol=view==='managed';
 const id=pol?'managed':'recommended';
 $('recSummary').innerHTML=recommendationSummary(id,
  pol?policyList.length+' policies':prefList.length+' profile preferences',
  pol?'Frequently changed settings are grouped last. OriginKeyedProcessesEnabled worked as mandatory in Chrome 159 despite its recommended-only definition.':'Chrome reads this template for the first profile in a new data directory. The helper lists skipped settings.');
 $('recButtons').innerHTML='<button type="button" aria-haspopup="dialog" data-preview="'+id+'">View JSON</button>';
 const counted=(filter,label,n)=>n?[filter,label+' · '+n]:null;
 const origins=prefList.map(r=>advice.patches[r.key]?.[0]||'');
 $('rShow').innerHTML=opts((pol?[
  counted('','All settings',policyList.length),

  counted('moves','Tested in initial preferences',policyList.filter(r=>D.transfer[r.key]?.startsWith('Initial preferences · Tested as')).length),
  counted('common','Frequently changed',policyList.filter(r=>commonPolicies.has(r.key)).length),
  counted('dep','Deprecated',policyList.filter(r=>r.audit==='Deprecated').length),
  counted('direct','No preference mapping',policyList.filter(r=>r.source?.fields.length===0&&!r.source?.localPath).length)
 ]:[
  counted('','All settings',prefList.length),
  counted('t','Trivalent patches',origins.filter(p=>p.startsWith('patches/trivalent/')).length),
  counted('v','Vanadium patches',origins.filter(p=>p.includes('/vanadium/')).length),
  counted('other','Different from Trivalent',prefList.filter(r=>auditStatus(r,'recommended')==='Different').length)
 ]).filter(Boolean));
 $('rAgainst').innerHTML=opts([[pol?'current':'recommended',names[lanIndex]],['chrome',names[0]]]);
 $('rExplain').innerHTML=pol?'Matches compare settings. “No override” means the policy is unset.':'<b>'+prefList.filter(r=>auditStatus(r,"recommended")==="Same").length+' of '+prefList.length+'</b> match Trivalent. '+openUrl(repoURL+'build/trivalent.spec#L334-L341','How patches are applied');
 $('rSearch').value='';rRel='All';drawChoices()
}
function drawChoices(){
 const pol=view==='managed';
 const all=pol?policyList:prefList,by=$('rAgainst').value,kind=$('rShow').value;
 const q=searchWords($('rSearch'));
 const compare=pol?pStatus:auditStatus;
 const set=all.filter(r=>{
  const path=advice.patches[r.key]?.[0]||'';
  if(kind&&!(kind==='moves'&&D.transfer[r.key]?.startsWith('Initial preferences · Tested as')||kind==='dep'&&r.audit==='Deprecated'||kind==='direct'&&r.source?.fields.length===0&&!r.source?.localPath||kind==='common'&&commonPolicies.has(r.key)||kind==='t'&&path.startsWith('patches/trivalent/')||kind==='v'&&path.includes('/vanadium/')||kind==='other'&&auditStatus(r,'recommended')==='Different'))return false;
  const text=[r.key,r.title,r.why,r.reason,D.transfer[r.key],r.audit,recommendationValue(r,pol),r.source?.fields.join(' '),r.source?.localPath,path,r.now,noticeFor(r.key)].join(' ').toLowerCase();
  return q.every(w=>text.includes(w))
 });
 const stats={All:set.length,Same:0,Different:0};for(const r of set){let x=compare(r,by);stats[x]=(stats[x]||0)+1}
 filterButtons('rRelations','rrel',rRel,['All','Same','Different','Partial','Unset'].filter(k=>k in stats||k===rRel).map(k=>[k,k,stats[k]||0]));
 rRows=set.filter(r=>rRel==='All'||compare(r,by)===rRel);
 rFields=['chrome','trivalent',pol?'current':'recommended','review'];
 const headers={recommended:[names[lanIndex],'Selected profile'],review:['Review','Notices'],trivalent:['Trivalent','secureblue · reference'],chrome:[names[0]],current:[names[lanIndex],'All profiles']};
 rHeaders=rFields.map(id=>headers[id][0]);
 $('rCount').innerHTML='<strong>'+rRows.length+' of '+all.length+'</strong> &nbsp; · &nbsp; Select a setting for details.';
 const table=$('rMatrix');
 table.tHead.innerHTML='<tr><th scope="col">Setting<span>'+(pol?'Policy name':'Preference path')+'</span></th>'+rFields.map(id=>browserHeader(headers[id])).join('')+'<th scope="col">Why this choice<span>LANBrowsing value shown first</span></th></tr>';
 table.tBodies[0].innerHTML=rRows.map((r,index)=>{
  const firstCommon=pol&&commonPolicies.has(r.key)&&!commonPolicies.has(rRows[index-1]?.key);
  const heading=firstCommon?'<tr class="commonGroup"><th colspan="6" scope="colgroup">Frequently changed settings <span>A–Z by policy key</span></th></tr>':'';
  let body=heading+'<tr><th scope="row"><button class="cellbtn" data-rdetail="'+index+'">'+esc(r.title)+'</button>'+code(r.key)+'</th>';
  for(const id of rFields){
   if(id==='review'){
    body+=noticeFor(r.key)?'<td>'+noticeBadge(r.key)+'</td>':'<td aria-label="No change"></td>';
    continue;
   }
   const label=pol?policyValue(r,id):word(prefAt(id,r.key),r.key,id);
   const origin=id==='current'||id==='recommended'?appliedBy[view]:'';
   const st=compare(r,id);
   body+='<td><strong>'+esc(label)+'</strong>'+(st==='Unset'?'<span class="orig">Uses default</span>':tag(st))+(origin?'<span class="orig lanOrigin">'+origin+'</span>':'')+(!pol&&id==='trivalent'&&advice.patches[r.key]?'<span class="patch">'+srcPatch(r.key)+'</span>':'')+'</td>';
  }
  body+='<td>'+valueWithExplanation(recommendationValue(r,pol),choiceReason(r.key,r.reason))+transferNote(r)+'</td></tr>';
  return body
 }).join('')||'<tr><td class="empty" colspan="'+(2+rFields.length)+'">No matching settings. <button class="link" data-rclear="yes">Reset filters</button></td></tr>';
 $('rBox').scrollTop=0;$('rBox').scrollLeft=0;
}
function explainChoice(r){
 const pol=view==='managed';
 $('modalTitle').textContent=r.title;
 let x='<code>'+esc(r.key)+'</code><p>'+esc(r.why)+'</p><div class="notice">'+choiceReason(r.key,r.reason)+'</div>';
 x+=transferNote(r);
 if(noticeFor(r.key))x+='<p>'+noticeBadge(r.key)+' '+esc(r.audit==='Deprecated'?'Retained until Chrome removes it.':r.key==='RemoteDebuggingAllowed'?'Omitted only from live inspection.':'The related policy ended at Chrome 152. The saved preference is separate.')+'</p>';
 if(pol){
  x+='<p>'+policyLink(r.key)+' · '+esc(r.audit)+'</p>';
  if(r.key==='SafeBrowsingProtectionLevel')x+='<p>'+openUrl('https://support.google.com/chrome/answer/9890866?hl=en','Google’s guide to Safe Browsing protection levels')+'</p>';

  x+='<h3>Current policy entry</h3><pre>'+esc(jstr({[r.key]:currentManaged[r.key]}))+'</pre>'+pairButton(r.key);
  const paths=[r.source.mk,...r.source.fields].filter(Boolean);
  if(paths.length)x+='<h3>Inspect the current measurements</h3>'+paths.map(k=>jump(k)).join('<br>');
  else if(!r.source?.localPath)x+='<p>This policy has no corresponding profile field in the comparison.</p>';
  if(r.source?.localPath)x+=stateLink(r.source.localPath);
  x+='<p class="small">Included in the current LANBrowsing managed profile.</p>';
 }else{
  x+='<div class="scroll"><table class="mini"><thead><tr><th>Browser</th><th>Meaning</th><th>JSON value</th><th>vs Trivalent</th></tr></thead><tbody>'+['chrome','trivalent','recommended','brave-origin','helium'].map(id=>{
   const v=prefAt(id,r.key);
   return '<tr><td>'+esc(bname[id])+'</td><td>'+esc(word(v,r.key,id))+'</td><td><code>'+esc(v===undefined?'No entry':JSON.stringify(v))+'</code></td><td>'+tag(auditStatus(r,id))+'</td></tr>'
  }).join('')+'</tbody></table></div>';
  const t=advice.patches[r.key];x+='<h3>How Trivalent sets this value</h3>';
  if(r.key===providerKey)x+='<p>Chrome, Trivalent and Brave Origin reported Google before first-run choices. Helium and Chrome with the Python helper reported DuckDuckGo. Trivalent can ask for a provider during setup. Empty JSON records do not identify the active engine.</p>';
  else if(r.key==='enable_do_not_track') x+='<p>LANBrowsing explicitly starts with Do Not Track off. Trivalent enables it through an imported '+openUrl(repoURL+'patches/third_party/vanadium/0132-enable-dubious-Do-Not-Track-feature-by-default.patch','Vanadium patch')+'.</p>';
  else if(r.key==='download.prompt_for_download') x+='<p>Chrome and LANBrowsing save without prompting. Trivalent asks for a location. '+openUrl(repoURL+'patches/trivalent/set-browser-defaults.patch#L74-L77','Trivalent patch')+'</p>';
  else if(t) x+='<p>Chrome reports <b>'+esc(word(prefAt('chrome',r.key),r.key))+'</b>. The '+srcPatch(r.key)+' changes the registered default to <b>'+esc(word(prefAt('trivalent',r.key),r.key))+'</b>.'+(r.key==='privacy_sandbox.first_party_sets_enabled'?' Trivalent also has a saved value for this field.':' The Trivalent profile labeled it built-in.')+'</p><p><code>'+esc(t[0])+'</code></p>';
  else x+='<p>Trivalent reports <b>'+esc(word(prefAt('trivalent',r.key),r.key))+'</b>. This '+(auditStatus(r,'recommended')==='Same'?'matches':'differs from')+' the LANBrowsing initial value. No specific source patch was verified.</p>';
  x+='<h3>LANBrowsing initial preferences entry</h3><p>The Python helper targets this key in the selected profile’s Preferences file.</p><pre>'+esc(jstr(r.key.split('.').reduceRight((v,k)=>({[k]:v}),prefAt('recommended',r.key))))+'</pre>'+pairButton(r.key)+jump(r.key);
 }
 $('detail').innerHTML=x;$('modal').showModal();$('detail').scrollTop=0
}
function exportChoices(){
 const pol=view==='managed',csvValue=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 const columns=rFields.map((id,i)=>({id,title:rHeaders[i],reference:id==='trivalent'}));
 const header=['Setting','Key','Decision',...columns.flatMap(({title,reference})=>[title,title+' JSON',...(reference?[]:[title+' vs Trivalent'])]),'Applied by','What it does','Reason','Source','Status','Can this move?'];
 const rows=rRows.map(r=>[r.title,r.key,'Keep',...columns.flatMap(({id,reference})=>{
  if(id==='review')return [noticeFor(r.key),'',''];
  const v=pol?(id==='current'?currentManaged[r.key]:undefined):prefAt(id,r.key);
  const entry=[pol?policyValue(r,id):word(v,r.key,id),JSON.stringify(v)];
  if(!reference)entry.push(pol?pStatus(r,id):auditStatus(r,id));
  return entry;
 }),appliedBy[view],r.why,r.reason,pol?'https://chromeenterprise.google/policies/#'+r.key:advice.patches[r.key]?repoURL+advice.patches[r.key][0]+'#L'+advice.patches[r.key][1]+'-L'+advice.patches[r.key][2]:'Clean profile',r.audit||'Editable default',D.transfer[r.key]]);
 return '\uFEFF'+[header,...rows].map(line=>line.map(csvValue).join(',')).join('\r\n')
}
function resetChoices(){
 $('rAgainst').selectedIndex=0; $('rShow').value='';$('rSearch').value='';rRel='All';drawChoices()
}
$('rSearch').oninput=drawChoices;
for(const k of ['rShow','rAgainst'])$(k).onchange=()=>{rRel='All';drawChoices()};
$('rClear').onclick=resetChoices;
function handleSpecial(d){
 if(d.rrel){rRel=d.rrel;drawChoices()}
 if(d.rclear)resetChoices();
 if(d.rdetail!==undefined)explainChoice(rRows[Number(d.rdetail)]);
 if(d.get)downloadChoice(d.get);
 if(d.preview)previewChoice(d.preview);
}

// Review decisions are keyed by the registered store and path. Inputs are unchanged.
const auditChoices={"browserReg":{"auth.basic_over_http_enabled":["Managed policy · BasicAuthOverHttpEnabled = false","Require HTTPS for Basic authentication? Check older routers and other devices that still use HTTP before blocking it.","https://chromeenterprise.google/policies/basic-auth-over-http-enabled/"],"variations_restrictions_by_policy":["Managed policy · ChromeVariations = 1","Limit Chrome to critical fixes? This skips experiments and gradual rollouts. Trivalent’s value of 2 also blocks critical fixes through this channel.","https://support.google.com/chrome/a/answer/9805991?hl=en"],"browser.disk_cache_dir":["Managed policy · DiskCacheDir + Linux tmpfs","Use a private tmpfs folder for the HTTP cache? It uses memory and may use swap. In Chrome use DiskCacheDir. Local State alone left the cache on disk.","https://chromeenterprise.google/policies/disk-cache-dir/"]},"reg":{"external_protocol_dialog.show_always_open_checkbox":["Managed policy · ExternalProtocolDialogShowAlwaysOpenCheckbox = false","Hide the option to remember opening links in external apps? Users may need to confirm recurring links more often.","https://chromeenterprise.google/policies/external-protocol-dialog-show-always-open-checkbox/"],"history.saving_disabled":["Managed policy · SavingBrowserHistoryDisabled = true","Stop saving new browsing history? Test how this affects reopening pages and continuing sessions before adopting it.","https://chromeenterprise.google/policies/saving-browser-history-disabled/"],"browser.clear_data.browsing_data_lifetime":["Managed policy · BrowsingDataLifetime","Keep recent history for a limited time? Choose a retention period only if history stays enabled. Test the rule with browsing history alone to preserve site data exceptions.","https://chromeenterprise.google/policies/browsing-data-lifetime/"],"hide_web_store_icon":["Initial preferences · true","Hide the Web Store shortcut as Trivalent does? This only changes the interface. Extension installation rules stay the same.","https://chromeenterprise.google/policies/hide-web-store-icon/"],"ntp.personal_shortcuts_visible":["Initial preferences · test false","Hide personal shortcuts on new tabs when sharing a screen? Check the visible shortcuts in a fresh profile before adopting this."],"omnibox.show_google_lens_shortcut":["Initial preferences · test false","Hide the Lens shortcut in the address bar? Check whether it still appears with the current search sharing policy. Hiding the shortcut alone would only change the interface."]}},auditPurposes={"external_protocol_dialog.show_always_open_checkbox":"Controls whether users can remember their choice to open a link in an external app.","history.saving_disabled":"When turned on, this stops Chrome from saving new browsing history.","browser.clear_data.browsing_data_lifetime":"Sets retention periods for selected types of browsing data.","ntp.personal_shortcuts_visible":"Controls the visibility of personal shortcuts on the new tab page.","omnibox.show_google_lens_shortcut":"Controls the Google Lens shortcut in the address bar where available."};
const auditFields=['Browser-generated','Worth reviewing','Where to change','Decision to consider','Reference'];
const auditValues=(generated,choice)=>[generated?'Yes':'No',choice?'Yes':'No',choice?.[0]||'',choice?.[1]||'',choice?.[2]||''];
const choiceAt=(store,key)=>auditChoices[store]?.[key]||null;
function actionMarkup(choice,links=false){
 if(!choice)return '';
 const [where,question,url]=choice;
 const link=links&&url?' <a href="'+esc(url)+'" target="_blank" rel="noreferrer">Policy reference ↗</a>':'';
 return '<div class="auditDecision"><strong>'+esc(where)+'</strong>'+esc(question)+link+'</div>';
}
const auditHints={
 unconfigured:'The selected configuration leaves these settings to Chrome. Most need no action.',
 generated:'Chrome saved these values in a clean run without a mapped input. The exact cause may be unknown.',
 worth:'Optional decisions, including settings where Chrome and Trivalent agree. No changes have been applied.',
 gaps:'Trivalent and Chrome have different built-in defaults. LANBrowsing leaves these paths unconfigured.',
 absentLan:'The selected LANBrowsing run has no entry here. Another browser does.',
 ours:'Includes mapped policies that control a separate field. The underlying preference can still show Chrome default.'
};
const localIndex=new Map(D.localAudit.map(r=>[r.key,r]));
// Only classify entries present in the selected Chrome run. Saved fields are
// counted by their own provenance, not by policy on the registered parent.
function coverageOf(row,bits){
 const cell=row.runs?.[bits];
 if(!cell)return '';
 if(row.store==='reg'&&(bits&inputs.managed)&&row.s?.kind==='Managed profile')return appliedBy.managed;
 if(row.store==='browserReg'){
  const a=localIndex.get(row.key);
  if((bits&inputs.managed)&&a?.policy)return appliedBy.managed;
  if((bits&inputs.helper)&&a?.seed)return appliedBy.local;
 }
 return setupLabels[cell[2]]||'';
}
function isGenerated(z,coverage){
 return !coverage&&!!z?.[4]&&['Profile','Browser-written'].includes(z[2]);
}
function isGap(chrome,tri,coverage){
 return !coverage&&chrome?.[2]==='Chrome default'&&tri?.[2]==='Built-in'&&cmp(chrome,tri)==='Different';
}
function classifyRun(row){
 const z=row.runs?.[mix],coverage=coverageOf(row,mix);
 const present=!!z,unconfigured=present&&!coverage;
 const choice=unconfigured&&isRegister(row.store)?choiceAt(row.store,row.key):null;
 const gap=unconfigured&&isRegister(row.store)&&isGap(row.runs[0],row.cells[2],coverage);
 row.auditInfo={coverage,present,unconfigured,choice,gap,generated:isGenerated(z,coverage)};
}
const fieldStatus=v=>view==='inventory'?({Missing:'Absent in one',Neither:'Absent in both'}[v]||v):v;
const inventoryInfo=r=>r.auditInfo?.choice||null;
function inventoryHint(src){
 if(mode==='created')return 'Select a file for details.';
 if(['Missing','Neither'].includes(relation))return 'Absent refers to the two browsers being compared. Coverage refers to the selected LANBrowsing inputs.';
 if(mode==='all'&&filtered.length){
  const totals={reg:0,browserReg:0,extra:0};
  for(const r of filtered)totals[isRegister(r.store)?r.store:'extra']++;
  const series=[[totals.reg,'profile'],[totals.browserReg,'browser-wide'],[totals.extra,totals.extra===1?'extra saved field':'extra saved fields']];
  const suffix=({worth:'Optional decisions only.',unconfigured:'No mapped input.',generated:'Saved without a mapped input.',gaps:'Unconfigured differences in built-in defaults.',absentLan:'Absent from the selected run.'})[src];
  return [...series.filter(([n])=>n).map(([n,label])=>fmt(n)+' '+label),suffix].filter(Boolean).join(' · ');
 }
 if(fileMode(mode)&&src==='ours')return 'These saved values come from selected LANBrowsing inputs.';
 return auditHints[src]||'Select a path for details.';
}

const searchWords=input=>input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
function filterButtons(id,key,active,items){
 const group=$(id);
 const focused=group.contains(document.activeElement)?document.activeElement.dataset[key]:null;
 const buttons=items.map(([value,label,total])=>{
  const b=document.createElement('button'),count=document.createElement('b');
  b.type='button';
  b.dataset[key]=value;
  b.setAttribute('aria-pressed',String(value===active));
  count.textContent=fmt(total);
  b.append(label+' ',count);
  return b;
 });
 group.replaceChildren(...buttons);
 if(focused)buttons.find(b=>b.dataset[key]===focused)?.focus({preventScroll:true});
}
// Both audits and Local State have the same two browser choices.
function trivalentComparison(prefix,status,refresh){
 const picker=$(prefix+'Against'),buttons=prefix+'Relations';
 picker.innerHTML=opts([['lan',names[lanIndex]],['chrome',names[0]]]);
 let selected='All';
 picker.onchange=()=>{selected='All';refresh()};
 $(buttons).onclick=event=>{
  const button=event.target.closest('button');
  if(!button)return;
  selected=button.dataset.match;
  refresh();
 };
 return {
  reset(){picker.value='lan';selected='All'},
  matches(row){return selected==='All'||status(row,picker.value)===selected},
  count(rows){
   const counts={All:rows.length,Same:0,Different:0};
   for(const r of rows){
    const key=status(r,picker.value);
    counts[key]=(counts[key]||0)+1;
   }
   const choices=['All','Same','Different','Variable','Absent in Trivalent'];
   filterButtons(buttons,'match',selected,choices.filter(k=>prefix==='audit'||k in counts||k===selected).map(k=>[k,k,counts[k]||0]));
  }
 };
}
// Identical paths in the two stores can have different values.
const configAudit=(()=>{
 const limit=60,rows=[];
 const titles={
  'browser.clear_data.browsing_data_lifetime':'Browsing data retention',
  'external_protocol_dialog.show_always_open_checkbox':'Remember choices for links to external apps',
  hide_web_store_icon:'Hide the Chrome Web Store shortcut',
  'history.saving_disabled':'Disable browsing history',
  'ntp.personal_shortcuts_visible':'Personal shortcuts on new tabs',
  'omnibox.show_google_lens_shortcut':'Google Lens shortcut in the address bar'
 };
 const scope=$('auditScope'),filter=$('auditFind'),coverage=$('auditCoverage');
 let page=0,visible=[],gapsOnly=false,loadedMix;
 const refresh=()=>{page=0;render()};
 const comparison=trivalentComparison('audit',(r,by)=>r[by].status,refresh);
 const source=z=>({'Built-in':'Trivalent default','Profile':z?.[4]?'Saved profile':'Profile','Managed':'Browser-managed'}[z?.[2]]||setupLabel(z?.[2])||'');
 const groups=[
  ['all','All settings',()=>true],
  ['worth','Worth reviewing',r=>!!r.choice],
  ['set','Configured',r=>!!r.coverage],
  ['unconfigured','Unconfigured',r=>!r.coverage],
  ['generated','Browser-generated',r=>r.generated]
 ];
 const hints={
  ...auditHints,
  all:'Select a setting for details. Matching paths in different scopes are separate settings.',
  set:'Settings covered by the selected LANBrowsing configuration.',
  gaps:'Chrome and Trivalent have different defaults for these settings. LANBrowsing leaves them unconfigured.'
 };
 function add(row){
  row.scope=row.local?'Local State':'Profile preferences';
  row.search=[row.scope,row.key,row.title,row.label,row.separate,row.coverage||'Unconfigured',row.why,row.note,
   row.choice?.[0],row.choice?.[1],row.generated?'Browser-generated':'',...[row.chrome,row.tri,row.lan].flatMap(c=>[c.text,c.source])].join(' ').toLowerCase();
  rows.push(row);
 }
 function profileCell(z,tri){
  return {text:!z?'Not registered':z[1]===-1?'Withheld':z[0],raw:z&&z[1]>=0?z[3]:'',source:source(z),status:tri?cmp(z,tri):'Absent in Trivalent'};
 }
 coverage.innerHTML=opts(groups);
 function loadRuns(){
  rows.length=0;
  for(const row of data.reg){
   const chrome=row.runs?.[0],lan=row.runs?.[mix],tri=row.cells[2];
   if(!chrome||!lan)continue;
   const policy=hasPolicy()&&row.s?.kind==='Managed profile'?row.s:null;
   const coverage=coverageOf(row,mix);
   const label=policy?.key||'',separate=policy?.mk&&policy.mk!==row.key?policy.mk:'';
   const secondary=separate?regMap.get(separate)?.runs?.[mix]:null;
   let note='';
   if(secondary)note='The policy sets '+separate+' to '+secondary[0]+'. This row shows the underlying preference.';
   else if(policy&&lan[2]==='Profile')note='Chrome saved this value in response to '+label+'.';
   add({key:row.key,title:row.s?.title||row.rev?.title||titles[row.key]||'',why:row.why,coverage,label,separate,note,
    chrome:profileCell(chrome,tri),tri:profileCell(tri,tri),lan:profileCell(lan,tri),profile:{chrome,tri,lan},
    gap:isGap(chrome,tri,coverage),generated:isGenerated(lan,coverage),choice:coverage?null:choiceAt('reg',row.key)});
  }
  for(const base of D.localAudit){
   const r=localRun(base);
   const cell=(v,source='')=>({text:stateLabel(r.key,v),raw:stateRaw(v),status:stateMatch(r,v),source});
   add({key:r.key,title:r.title||r.key,local:r,why:'',note:r.note,label:r.policy,separate:'',
    chrome:cell(r.chrome),tri:cell(r.tri),lan:cell(r.lan,stateSource(r)),coverage:stateUnconfigured(r)?'':stateSource(r),
    gap:stateTrivalentGap(r),generated:stateGenerated(r),choice:stateChoice(r)});
  }
  rows.sort((a,b)=>a.key.localeCompare(b.key)||a.scope.localeCompare(b.scope));
  loadedMix=mix;
  $('auditMode').textContent=mixLabel();
 }
 function cell(c,reference=false){
  return '<td><strong>'+esc(c.text)+'</strong>'+(reference?'':tag(c.status))+(c.source?'<span class="orig">'+esc(c.source)+'</span>':'')+'</td>';
 }
 function render(){
  if(loadedMix!==mix)loadRuns();
  const store=scope.value;
  const base=rows.filter(r=>store==='all'||(store==='local')===!!r.local);
  const words=searchWords(filter);
  const found=base.filter(r=>words.every(w=>r.search.includes(w)));
  const category=coverage.value;
  const inGroup=groups.find(g=>g[0]===category)[2];
  const matches=found.filter(comparison.matches);
  const gaps=matches.filter(r=>r.gap);
  $('auditGaps').setAttribute('aria-pressed',String(gapsOnly));
  $('auditGapCount').textContent=fmt(gaps.filter(inGroup).length);
  const candidates=gapsOnly?gaps:matches;
  for(const [i,[,label,test]] of groups.entries()){
   coverage.options[i].textContent=label+' · '+fmt(candidates.filter(test).length);
  }
  comparison.count(found.filter(r=>inGroup(r)&&(!gapsOnly||r.gap)));
  visible=candidates.filter(inGroup);
  const pages=Math.max(1,Math.ceil(visible.length/limit));
  page=Math.max(0,Math.min(page,pages-1));
  const start=page*limit,display=visible.slice(start,start+limit);
  const hint=gapsOnly?hints.gaps:store==='local'&&category==='all'?stateSummaryText:hints[category];
  $('auditTotal').textContent=(pages>1?fmt(start+1)+'–'+fmt(start+display.length)+' of ':'')+fmt(visible.length)+(visible.length===1?' result':' results')+' · '+hint;
  $('auditPaging').hidden=pages===1;
  $('auditBack').disabled=page===0;$('auditNext').disabled=page===pages-1;
  $('auditPage').textContent=(page+1)+' / '+pages;
  $('auditMatrix').tBodies[0].innerHTML=display.map((r,i)=>{
   const named=r.title&&r.title!==r.key;
   const title='<button class="cellbtn '+(named?'':'path')+'" data-auditdetail="'+(start+i)+'">'+esc(named?r.title:r.key)+'</button>'+(named?code(r.key):'')+'<span class="orig">'+r.scope+'</span>';
   const finding=actionMarkup(r.choice)||((r.label?code(r.label):'')+esc(r.why||r.note)+(r.why&&r.note?'<span class="orig">'+esc(r.note)+'</span>':''));
   return '<tr><th scope="row">'+title+'</th>'+cell(r.chrome)+cell(r.tri,true)+cell(r.lan)+'<td>'+finding+'</td></tr>';
  }).join('')||'<tr><td colspan="5" class="empty">No matching settings. <button type="button" class="link" data-auditclear>Reset filters</button></td></tr>';
  $('auditScroll').scrollTop=0;$('auditScroll').scrollLeft=0;
 }
 function details(r){
  if(r.local)return stateDetails(r.local);
  $('modalTitle').textContent=r.title||'Profile preference';
  let t=code(r.key)+'<p>'+esc(r.why)+'</p>'+actionMarkup(r.choice,true);
  if(r.note)t+='<p class="notice">'+esc(r.note)+'</p>';
  t+='<div class="scroll"><table class="mini"><thead><tr><th>Browser</th><th>Registered value</th><th>Reported source</th><th>On disk?</th></tr></thead><tbody>';
  for(const [label,z] of [[names[0],r.profile.chrome],[names[2],r.profile.tri],[names[lanIndex],r.profile.lan]]){
   const raw=z&&z[1]>=0&&z[3]&&z[3]!==z[0]?code(z[3]):'';
   t+='<tr><td>'+esc(label)+'</td><td>'+(z?z[1]<0?'Withheld':esc(z[0])+raw:'Not registered')+'</td><td>'+esc(source(z)||'—')+'</td><td>'+(z?z[4]?'Yes':'No':'—')+'</td></tr>';
  }
  t+='</tbody></table></div>';
  if(r.label)t+=managedChoiceLink(r.label);
  if(r.coverage===appliedBy.initial)t+='<p><button class="link" data-initial-choice="'+esc(r.key)+'">View initial preference recommendation ›</button></p>';
  if(r.separate)t+='<p>Managed field · '+jump(r.separate)+'</p>';
  t+='<p>All settings · '+jump(r.key)+'</p><p class="small">All settings uses the same LANBrowsing configuration as this audit.</p>';
  $('detail').innerHTML=t;$('modal').showModal();$('detail').scrollTop=0;
 }
 function open(local=false,path=''){
  scope.value=local?'local':'all';coverage.value='all';gapsOnly=false;
  filter.value=path;comparison.reset();refresh();
  $('foot').textContent='Profile preferences apply to one profile. Local State is shared by profiles in the same data directory. Withheld values are excluded from matches.';
 }
 function csv(){
  const header=['Scope','Path','Setting','Chrome','Chrome source','Chrome vs Trivalent','Trivalent','Trivalent source','LANBrowsing','LANBrowsing source','LANBrowsing vs Trivalent','Coverage','Managed policy','Managed field','Uncovered Trivalent default difference','Chrome raw field','Trivalent raw field','LANBrowsing raw field','Purpose','Finding','In Local State file','Also registered per profile','Chrome Settings API',...auditFields];
  const flag=v=>v?'Yes':'No';
  const lines=visible.map(r=>[r.scope,r.key,r.title,r.chrome.text,r.chrome.source,r.chrome.status,r.tri.text,r.tri.source,r.lan.text,r.lan.source,r.lan.status,r.coverage||'Unconfigured',r.label,r.separate,flag(r.gap),r.chrome.raw,r.tri.raw,r.lan.raw,r.why,r.note,...(r.local?[flag(r.local.seed),flag(r.local.profile),flag(r.local.api)]:['','','']),...auditValues(r.generated,r.choice)]);
  return '\uFEFF'+[header,...lines].map(line=>line.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 }
 $('auditBack').onclick=()=>{page--;render()};
 $('auditNext').onclick=()=>{page++;render()};
 $('auditGaps').onclick=()=>{gapsOnly=!gapsOnly;refresh()};
 $('auditReset').onclick=()=>open();
 scope.onchange=filter.oninput=coverage.onchange=refresh;
 $('configAudit').addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d)return;
  if(d.auditclear!==undefined)open();
  if(d.auditdetail!==undefined)details(visible[Number(d.auditdetail)]);
 });
 return {open,csv,refresh};
})();

const stateReview=D.localAudit.filter(r=>r.seed).sort((a,b)=>a.key.localeCompare(b.key));
let stateRows=[];
const stateMatch=(r,v=r.lan)=>[r.tri,v].includes('Withheld')?'Variable':[r.tri,v].includes('Absent')?'Absent in Trivalent':r.tri===v?'Same':'Different';
const stateUnconfigured=r=>!r.seed&&!r.policy;
const stateGenerated=r=>stateUnconfigured(r)&&stateSource(r)==='Browser-written';
const stateChoice=r=>stateUnconfigured(r)?choiceAt('browserReg',r.key):null;
const stateTrivalentGap=r=>stateUnconfigured(r)&&stateMatch(r,r.chrome)==='Different';
const stateDefaults=D.localAudit.map(r=>stateMatch(r,r.chrome)).filter(v=>v==='Same'||v==='Different');
const stateEqual=stateDefaults.filter(v=>v==='Same').length;
const stateSummaryText='Chrome and Trivalent match on '+stateEqual+' of '+stateDefaults.length+' comparable defaults ('+(100*stateEqual/stateDefaults.length).toFixed(1)+'%).';
function stateLabel(key,v,fallback){
 const enums={
  'devtools.remote_debugging.allowed':{On:'Allowed',Off:'Blocked'},
  'auth.basic_over_http_enabled':{On:'Allowed',Off:'Blocked'},
  variations_restrictions_by_policy:['All variations','Critical fixes only','Disabled'],
  device_variations_restrictions_by_policy:['All variations','Critical fixes only','Disabled'],
  'performance_tuning.high_efficiency_mode.state':{0:'Off',2:'On'},
  'performance_tuning.high_efficiency_mode.aggressiveness':{1:'Balanced'},
  'performance_tuning.battery_saver_mode.state':{1:'Below battery threshold'},
  'optimization_guide.gen_ai_local_foundational_model_settings':['Allowed','Blocked'],
  'dns_over_https.mode':{'"automatic"':'Automatic','"off"':'Off'},
  'browser.disk_cache_dir':{'""':'Default directory'},
  'downgrade.snapshot_retention_limit':{3:'3 snapshots'},
  'proxy':{'{"mode":"system"}':'System proxy'}
 };
 const label=enums[key]?.[v];
 if(label)return label;
 if(fallback!==undefined)return fallback;
 if(v==='[]')return 'Empty list';
 if(v==='{}')return 'Empty object';
 if(v==='""')return 'Empty';
 if(v==='Absent')return 'Not registered';
 if(v.startsWith('"'))return JSON.parse(v);
 return v;
}
function stateValue(r,v,origin=''){
 const label=stateLabel(r.key,v);
 return '<td><strong>'+esc(label)+'</strong>'+tag(stateMatch(r,v))+(origin?'<span class="orig">'+esc(origin)+'</span>':'')+'</td>';
}
// Use the selected measurement, keeping audit redactions for variable fields.
function localRun(base){
 const runs=browserRows.get(base.key).runs,cell=runs[mix];
 const policy=hasPolicy()?base.policy:'',seed=hasHelper()&&base.seed;
 const lan=!mix?base.chrome:cell===runs[7]?base.lan:cell===runs[0]?base.chrome:'Withheld';
 let note=base.note;
 if(base.policy&&!policy)note='Managed profile is unchecked. Chrome uses its default for '+base.policy+'.';
 if(!hasPolicy()&&base.key==='optimization_guide.on_device_foundational_model_user_settings')
  note='Sets the user preference for Chrome’s on-device foundation model.';
 return {...base,lan,policy,seed,source:cell[2],note};
}
function stateSource(r){
 if(r.key==='internal_only_uis_enabled')return 'Test launch';
 if(r.policy)return r.seed?appliedBy.managed+' + '+appliedBy.local:appliedBy.managed;
 return r.seed?appliedBy.local:r.source;
}
function stateRaw(v){
 return v==='Off'?'false':v==='On'?'true':v;
}
const stateComparison=trivalentComparison('state',(r,by)=>stateMatch(r,r[by]),renderState);
function openState(){
 stateComparison.reset();
 $('stateSummary').innerHTML=recommendationSummary('local',stateReview.length+' shared settings',
  'Use this optional template only in a new data directory. The helper lists skipped settings.');
 $('stateSearch').value='';
 $('stateMatrix').tHead.innerHTML='<tr><th scope="col">Setting<span>Local State path</span></th><th scope="col">Chrome</th><th scope="col">Trivalent<span>secureblue · reference</span></th><th scope="col">LANBrowsing<span>Current value and source</span></th><th scope="col">Review<span>Notices</span></th><th scope="col">Why this choice<span>Current LANBrowsing value first</span></th></tr>';
 $('foot').textContent='Never replace an existing Local State file. Use Install for the helper and instructions.';
 renderState();
}
function renderState(){
 const q=searchWords($('stateSearch'));
 const found=stateReview.filter(r=>q.every(w=>[r.key,r.title,r.note,r.reason,D.transfer[r.key],r.policy,stateSource(r),...['chrome','tri','lan'].map(k=>stateLabel(r.key,r[k]))].join(' ').toLowerCase().includes(w)));
 stateComparison.count(found);
 stateRows=found.filter(stateComparison.matches);
 $('stateCount').textContent=stateRows.length+' of '+stateReview.length+' · The helper and Local State template use the same values.';
 $('stateMatrix').tBodies[0].innerHTML=stateRows.map((r,n)=>{
  const key='<button class="cellbtn '+(r.title?'':'pathOnly')+'" data-stateitem="'+n+'">'+esc(r.title||r.key)+'</button>'+(r.title?code(r.key):'');
  return '<tr><th scope="row">'+key+'</th>'+stateValue(r,r.chrome)+'<td><strong>'+esc(stateLabel(r.key,r.tri))+'</strong></td>'+stateValue(r,r.lan,appliedBy.local)+'<td aria-label="No change"></td><td>'+valueWithExplanation(stateRaw(r.lan),esc(r.reason))+transferNote(r)+'</td></tr>';
 }).join('')||'<tr><td class="empty" colspan="6">No matching settings. <button class="link" data-stateclear="yes">Reset filters</button></td></tr>';
 $('stateBox').scrollTop=0;$('stateBox').scrollLeft=0;
}
function stateDetails(r){
 $('modalTitle').textContent=r.title||'Local State entry';
 let x='<code>'+esc(r.key)+'</code>'+'<p>'+esc(r.note)+'</p>'+actionMarkup(stateChoice(r),true)+'<div class="scroll"><table class="mini"><thead><tr><th>Browser</th><th>Value</th><th>Recorded value</th></tr></thead><tbody>';
 for(const [title,v] of [[names[0],r.chrome],['Trivalent',r.tri],['LANBrowsing',r.lan]]){
  x+='<tr><td>'+esc(title)+'</td><td>'+esc(stateLabel(r.key,v))+'</td><td><code>'+esc(v==='On'?'true':v==='Off'?'false':v)+'</code></td></tr>';
 }
 x+='</tbody></table></div><p>LANBrowsing source · <b>'+esc(stateSource(r))+'</b></p>';
 if(r.policy)x+='<p>Managed policy · <code>'+esc(r.policy)+'</code> · '+policyLink(r.policy)+'</p>';
 if(r.seed){
  const value=prefAt('local',r.key);
  x+='<h3>In the Local State download</h3><p>'+esc(r.reason)+'</p><pre>'+esc(jstr(r.key.split('.').reduceRight((o,k)=>({[k]:o}),value)))+'</pre>';
 }
 if(view==='local')x+=transferNote(r);
 x+='<h3>Registered browser-wide value</h3>'+jump(r.key,'browserReg');
 if(r.profile)x+='<p>The profile also registers a separate preference with this name.</p>'+jump(r.key);
 if(r.api)x+='<p>Chrome’s Settings API exposes this name. A visible control may depend on the platform or other settings.</p>';
 $('detail').innerHTML=x;$('modal').showModal();$('detail').scrollTop=0;
}
$('stateSearch').oninput=renderState;
$('stateReset').onclick=openState;
$('statePanel').addEventListener('click',e=>{
 const d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.stateclear)openState();
 if(d.stateitem!==undefined)stateDetails(stateRows[Number(d.stateitem)]);
});
function exportState(){
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 const head=['Setting','Local State path','Chrome','Chrome vs Trivalent','Trivalent','LANBrowsing','LANBrowsing vs Trivalent','Source','LANBrowsing value','Managed policy','In Local State file','Applied by','Review','Proposed JSON','Why this choice','Can this move?'];
 const body=stateRows.map(r=>[r.title||r.key,r.key,stateLabel(r.key,r.chrome),stateMatch(r,r.chrome),stateLabel(r.key,r.tri),stateLabel(r.key,r.lan),stateMatch(r),stateSource(r),stateRaw(r.lan),r.policy,'Yes',appliedBy.local,'','',r.reason,D.transfer[r.key]]);
 return '\uFEFF'+[head,...body].map(row=>row.map(quote).join(',')).join('\r\n');
}

const siteMatch=(r,v)=>v===r.tri||r.id==='pdfDocuments'&&v==='Open in Chrome'&&r.tri==='Open in Trivalent'?'Same':'Different';
let missingSitesOnly=false;
function siteRows(){
 return D.siteAudit.map(r=>{
  const policy=r.kind==='Managed profile',initial=r.kind==='Initial preferences file';
  const enabled=isSelected(r.kind);
  const source=enabled?setupLabel(r.kind):'Chrome default';
  const missing=r.key.split(' | ').some(k=>!(hasPolicy()&&Object.hasOwn(currentManaged,k))&&!(hasHelper()&&prefAt('recommended',k)!==undefined));
  const active=r.values[enabled?(policy?1:2):0];
  let finding=r.note;
  if(!enabled&&(policy||initial)){
   const file=policy?'Managed profile':'Python helper';
   const proposed=r.values[policy?1:2];
   finding=proposed===active?file+' would explicitly set the same value.':file+' would change this to '+proposed+'.';
  }
  if(r.id==='cookies'){
   finding=hasPolicy()?'Third-party cookies are blocked.':'Chrome allows third-party cookies in regular windows by default.';
   if(hasPolicy())finding+=' The three managed exceptions can also allow cookies when those sites are embedded elsewhere.';
  }
  if(r.id==='performance'&&!hasPolicy())finding='The list of sites kept active is empty. Page preloading follows Chrome’s default.';
  if(r.id==='site-data'&&!hasPolicy())finding='Sites can keep data after exit. No site-data exceptions are supplied.';
  return {...r,source,missing,active,finding};
 });
}

const siteComparison=trivalentComparison('site',(r,by)=>siteMatch(r,by==='chrome'?r.values[0]:r.active),renderSiteAudit);
let filteredSites=[];
function resetSiteFilters(){
 missingSitesOnly=false;
 siteComparison.reset();
 $('siteSearch').value=$('siteGroup').value='';
 renderSiteAudit();
}
$('siteGroup').innerHTML=opts([['','All sections'],...Array.from(new Set(D.siteAudit.map(r=>r.group)),g=>[g,g])]);
$('siteSearch').oninput=$('siteGroup').onchange=renderSiteAudit;
$('siteReset').onclick=resetSiteFilters;
$('siteMissing').onclick=()=>{missingSitesOnly=!missingSitesOnly;renderSiteAudit()};
function renderSiteAudit(){
 const words=searchWords($('siteSearch')),group=$('siteGroup').value;
 const found=siteRows().filter(r=>{
  if(group&&r.group!==group)return false;
  const text=[r.label,r.path,r.group,r.key,r.source,r.active,r.values[0],r.tri,r.triPath,r.triLabel,r.finding].join(' ').toLowerCase();
  return words.every(w=>text.includes(w));
 });
 const missing=found.filter(r=>r.missing);
 $('siteMissing').setAttribute('aria-pressed',String(missingSitesOnly));
 $('missingCount').textContent=fmt(missing.filter(siteComparison.matches).length);
 const candidates=missingSitesOnly?missing:found;
 siteComparison.count(candidates);
 filteredSites=candidates.filter(siteComparison.matches);
 $('siteHint').textContent=filteredSites.length+' of '+D.siteAudit.length+' settings · Missing shows controls without a LANBrowsing rule. Empty site lists are included.';
 $('siteBox').scrollTop=0;
 $('siteBox').scrollLeft=0;
 $('siteMode').textContent=mixLabel();

 $('siteMatrix').tBodies[0].innerHTML=filteredSites.map(r=>
  '<tr><th scope="row">'+esc(r.label)+'<button type="button" class="siteAddress" title="Copy address" aria-label="Copy '+esc(r.path)+'">'+esc(r.path)+'</button></th>'+
  '<td><strong>'+esc(r.values[0])+'</strong>'+tag(siteMatch(r,r.values[0]))+'</td>'+
  '<td><strong>'+esc(r.tri)+'</strong>'+(r.triLabel?'<span class="orig">'+esc(r.triLabel)+'</span>':'')+'</td>'+
  '<td><strong>'+esc(r.active)+'</strong>'+tag(siteMatch(r,r.active))+'<span class="orig">'+esc(r.source)+'</span></td>'+
  '<td><code>'+esc(r.key).replace(' | ','</code><br><code>')+'</code></td><td>'+esc(r.finding)+'</td></tr>'
 ).join('')||'<tr><td class="empty" colspan="6">No matching settings. <button type="button" class="link" data-siteclear>Reset filters</button></td></tr>';
}
let siteCopyTimer;
$('siteMatrix').addEventListener('click',async event=>{
 if(event.target.closest('[data-siteclear]')){resetSiteFilters();return}
 const address=event.target.closest('.siteAddress');
 if(!address)return;
 const status=$('siteCopyStatus');
 clearTimeout(siteCopyTimer);
 try{
  await navigator.clipboard.writeText(address.textContent);
  status.textContent='Address copied';
 }catch{
  const range=document.createRange();
  range.selectNodeContents(address);
  const selection=window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  status.textContent='Address selected. Press Ctrl+C to copy.';
 }
 siteCopyTimer=setTimeout(()=>{status.textContent=''},2200);
});
function exportSiteAudit(){
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 const head=['Section','Chrome site setting','Chrome settings page','Chrome','Trivalent','LANBrowsing ('+mixLabel()+')','LANBrowsing source','Missing','Policy or preference','Trivalent preference','Trivalent menu label','Chrome vs Trivalent','LANBrowsing vs Trivalent','Finding'];
 const body=filteredSites.map(r=>[r.group,r.label,r.path,r.values[0],r.tri,r.active,r.source,r.missing?'Yes':'No',r.key,r.triPath,r.triLabel||r.label,siteMatch(r,r.values[0]),siteMatch(r,r.active),r.finding]);
 const filename='Site-settings-'+(missingSitesOnly?'missing-':'audit-')+mixSlug()+'.csv';
 save(filename,'\uFEFF'+[head,...body].map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}

// A note describes the current selection, including when the rule is absent.
const noPolicyReview={
 'profile.default_content_setting_values.cookies':['Keep site data between sessions?','Without the managed policy, Chrome normally keeps data. Choose a different default at chrome://settings/content/siteData.'],
 'profile.content_settings.exceptions.cookies':['Which sites should keep data?','No managed exceptions apply. Review personal entries at chrome://settings/content/siteData.'],
 'profile.default_content_setting_values.javascript_optimizer':['Is a site slow?','Chrome normally allows optimization. Check personal settings at chrome://settings/content/v8.'],
 'profile.content_settings.exceptions.javascript_optimizer':['Which sites need an exception?','The vault.example rule needs the managed file. Check personal entries at chrome://settings/content/v8.'],
 'profile.default_content_setting_values.javascript_jit':['Does a site need JIT?','The managed file is unchecked. Chrome allows JIT by default. The optimization editor controls a different permission.'],
 'profile.content_settings.exceptions.javascript_jit':['Which sites can use JIT?','Without the managed file, Chrome allows JIT by default. The bank.example rule applies only when managed policy is selected.'],


 'safebrowsing.enabled':['Want warnings about suspicious sites and files?','Chrome’s standard checks are on. Selecting the managed profile turns them off and prevents users from turning them back on.'],
 'webrtc.ip_handling_policy':['Do your calls work with normal routing?','Chrome can use direct UDP. The managed profile restricts it. Check call quality and network privacy before changing this.'],
};
function selectedReview(q){
 let row={...q};
 if(!hasHelper()&&q.managedOnly&&reviewDestination(q)!=='Managed profile'){
  Object.assign(row,q.managedOnly);
 }
 if(!hasHelper()&&q.key===providerKey){
  row.why='The profile controls the search engine. Its provider can supply a New Tab page.';
  row.decision='Which search engine and New Tab page do you want?';
  row.act='Choose a search engine at chrome://settings/search. Select Python helper above to preview DuckDuckGo.';
 }
 if(!hasPolicy()&&noPolicyReview[q.key]){
  [row.decision,row.act]=noPolicyReview[q.key];

  if(q.key==='webrtc.ip_handling_policy')row.why='Controls whether browser calls may use direct UDP connections.';
 }

 return row;
}
function reviewRow(q){
 const reg=regMap.get(q.key);
 const r={...reg,...selectedReview(q),cat:'Review',cells:reg.cells.slice()};
 const managed=r.s?.mk&&regMap.get(r.s.mk);
 if(managed&&r.s.kind==='Managed profile'){
  r.cells=reg.cells.map((cell,i)=>{
   const override=managed.cells[i];
   if(!['Managed','Managed policy'].includes(override?.[2])||override[3]==='0'){
    return cell;
   }
   return [r.s.vals[i],override[1],override[2],override[3],override[4]];
  });
  r.sts=r.s.sts.slice();
  if(!hasPolicy())r.sts[lanIndex]=r.sts[0];
  r.effective=hasPolicy();
 }
 if(q.key==='profile.default_content_setting_values.javascript_jit'&&r.cells[2]){
  r.cells[2]=[r.s.vals[2],...r.cells[2].slice(1)];
  r.effective=true;
 }
 if(q.key===providerKey){
  const active=comparisonRow(r.s);
  r.cells=r.cells.map((c,i)=>c&&[active.vals[i],...c.slice(1)]);
  r.sts=active.sts;
  r.effective=true;
 }
 if(q.key===pairByKey.get(q.key)?.exceptionKey)r.cells=r.cells.map(c=>c?.[3]==='{}'?['No exceptions',...c.slice(1)]:c);
 if(pairByKey.has(q.key)){
  r.cells=r.cells.map(cell=>cell?[cell[0].replace(/ · [0-9]+$/,''),...cell.slice(1)]:cell);
 }
 return r;
}

function reviewDestination(q){
 return q.s?.kind||setMap.get(D.mapping[q.key])?.kind||'';
}
// Read paired defaults and exceptions from the same JSON that powers the downloads.
const exceptionPairs=[
 ['javascript_optimizer','JavaScript optimization'],
 ['javascript_jit','JavaScript JIT'],
 ['cookies','On-device site data']
].map(([id,title])=>({id,title,
 defaultKey:'profile.default_content_setting_values.'+id,
 exceptionKey:'profile.content_settings.exceptions.'+id}));
const pairByKey=new Map(exceptionPairs.flatMap(p=>[p.defaultKey,p.exceptionKey].map(k=>[k,p])));
const providerRule={id:'search',title:reviewMap.get(providerKey).title};
pairByKey.set(providerKey,providerRule);
const pairById=new Map([...exceptionPairs,providerRule].map(p=>[p.id,p]));
function pairedJSON(p){
 if(p===providerRule)return {default_search_provider_data:initialFiles.recommended.default_search_provider_data};
 const keys=[D.mapping[p.defaultKey],D.mapping[p.exceptionKey]];
 return Object.fromEntries(keys.map(k=>[k,currentManaged[k]]));
}
for(const p of exceptionPairs)for(const k of [p.defaultKey,p.exceptionKey])pairByKey.set(D.mapping[k],p);
function pairButton(key){
 const p=pairByKey.get(key);
 if(!p)return '';
 return '<button type="button" class="ruleButton" data-rule="'+p.id+'" aria-haspopup="dialog" aria-label="View '+esc(p.title)+' settings as JSON"><span aria-hidden="true">{ }</span> View JSON</button>';
}
function rulePane(p){
 const file=p===providerRule?'Python helper · Preferences':D.files.find(f=>f.id==='managed').file;
 return '<div class="rulePane"><div class="between"><code>'+file+'</code><button type="button" data-copy-code="JSON" class="ruleCopy">Copy JSON</button></div><pre tabindex="0">'+esc(jstr(pairedJSON(p)))+'</pre><span class="ruleStatus small" role="status"></span></div>';
}
function showRule(p){
 if(p===providerRule){
  const item=reviewMap.get(providerKey);
  $('modalTitle').textContent=item.title;
  $('detail').innerHTML='<p>'+esc(hasHelper()||!mixViews.has(view)?item.why:'Python helper is unchecked. This JSON shows the recommended profile setting.')+'</p>'+rulePane(p)+'<p>'+esc(item.act)+'</p><p class="small">'+esc(item.observed)+'</p>';
  if(!$('modal').open)$('modal').showModal();
  $('detail').scrollTop=0;return;
 }
 const desc=reviewMap.get(p.exceptionKey);
 const effect=p.id==='javascript_jit'?'JIT is blocked except for bank.example and its subdomains.':p.id==='cookies'?'4 clears ordinary site data on exit. The listed sites may keep data.':'Optimization is blocked except for vault.example.';
 let x='<div class="ruleHead">'+chip('Managed profile','policy')+' '+esc(effect)+'</div>';
 if(!hasPolicy()&&mixViews.has(view))x+='<p class="notice">Managed profile is unchecked. The JSON shows the recommendation.</p>';
 x+='<h3>Review the rule</h3><p>'+esc(desc.act)+'</p><h3>How LANBrowsing sets it</h3>'+rulePane(p);
 x+='<p class="small">These rules apply to every Chrome profile. Edit the managed JSON to change the exceptions.</p>';
 $('modalTitle').textContent=p.title+' · Default and exceptions';
 $('detail').innerHTML=x;
 if(!$('modal').open)$('modal').showModal();
 $('detail').scrollTop=0;
}
async function copyCode(button){
 const label=button.dataset.copyCode;
 const pane=button.closest('.rulePane'),pre=pane.querySelector('pre'),status=pane.querySelector('.ruleStatus');
 try{await navigator.clipboard.writeText(pre.textContent);status.textContent=label+' copied.'}
 catch{const range=document.createRange();range.selectNodeContents(pre);const sel=window.getSelection();pre.focus();sel.removeAllRanges();sel.addRange(range);status.textContent=label+' selected. Press Ctrl+C to copy.'}
}

function filterOptions(selectedSource='',selectedGroup=''){
 let ops=[];
 if(view==='compare'){
  list=D.settings.map(comparisonRow);
  ops=[['','All sources'],['policy',appliedBy.managed],['seed',appliedBy.initial],['local',appliedBy.local],['chromeDefault','Chrome default'],['deprecated','Deprecated'],['direct','No preference mapping']];
 }else if(view==='inventory'){
  list=data[mode];ops=[['','All paths'],['linked','Mapped to comparison'],['unmapped','No mapped setting'],['common','In all visible browsers'],['one','In one visible browser only'],['review','On User review list'],['usable','Exclude variable values']];
  ops.push(['defaultLan','Chrome default in LANBrowsing'],['locked',appliedBy.managed],['initialLan',appliedBy.initial]);
  if(['reg','all'].includes(mode))ops.push(['profileLan','Saved profile in LANBrowsing'],['saved','Saved in LANBrowsing'],['nosave','No disk entry in LANBrowsing'],['var','Variable values']);
  if(mode==='browserReg'||mode==='browserDisk'){
   ops=ops.filter(([k])=>!['initialLan','review','profileLan'].includes(k)&&!(mode==='browserDisk'&&['locked','defaultLan'].includes(k)));
   ops.push(['helperLocal',appliedBy.local],['var','Variable values']);
   if(mode==='browserReg')ops.push(['saved','Saved in LANBrowsing'],['nosave','No disk entry in LANBrowsing']);
  }
  if(mode==='all')ops.push(['helperLocal',appliedBy.local]);
  if(mode==='created')ops=[['','All files'],['common','In all visible browsers'],['one','In one visible browser only'],['saved','Present in LANBrowsing'],['first','Present at first close in LANBrowsing'],['restart','Appeared after restart in LANBrowsing']];
  else {
   const auditFilters=[['ours','Configured'],['unconfigured','Unconfigured'],['generated','Browser-generated']];
   if(!fileMode(mode))auditFilters.push(['worth','Worth reviewing'],['gaps','Absent in LANBrowsing']);
   auditFilters.push(['absentLan','Absent from selected run'],['custom','LANBrowsing differs from Chrome']);
   ops.splice(1,0,...auditFilters);
  }
 }else if(view==='review'){
  list=D.review.map(reviewRow);
  ops=[['','All review notes'],['policy',appliedBy.managed],['seed',appliedBy.initial],['chromeDefault','Chrome default']];
 }else return;
 const sourceFilters={policy:appliedBy.managed,seed:appliedBy.initial,local:appliedBy.local,chromeDefault:'Chrome default',
  locked:appliedBy.managed,initialLan:appliedBy.initial,helperLocal:appliedBy.local,defaultLan:'Chrome default',profileLan:'Saved profile'};
 const sources=new Set(list.map(row=>sourceLabel(row,lanIndex)));
 ops=ops.filter(([key])=>!sourceFilters[key]||sources.has(sourceFilters[key]));
 if(view==='inventory'&&mode!=='created'){
  if(!mix)ops=ops.filter(([key])=>!['ours','custom'].includes(key));
  else if(!list.some(row=>row.auditInfo?.coverage))ops=ops.filter(([key])=>key!=='ours');
 }
 $('source').innerHTML=opts(ops);
 if(selectedSource){
  if(ops.some(([key])=>key===selectedSource))$('source').value=selectedSource;
  else relation='All';
 }
 const cats=Array.from(new Set(list.map(r=>r.cat))).sort((a,b)=>a.localeCompare(b));
 $('group').innerHTML=opts([['',view==='inventory'?(mode==='created'?'All directories':'All path prefixes'):'All categories'],...cats.map(c=>[c,c])]);
 if(selectedGroup&&cats.includes(selectedGroup))$('group').value=selectedGroup;
 $('source').setAttribute('aria-label',view==='review'?'LANBrowsing source':'Source or coverage');$('group').hidden=view==='review';$('switcher').hidden=$('catalogTools').hidden=view!=='inventory';
 if(view==='inventory')inventoryHeader();
}
function setView(v,path=''){
 const target=$(v);
 const section=target?.matches('#about,#about h3[id],#comparison,#technical>section,#chrome-cache')?target:null;
 if(section&&view==='compare'&&!$('about').hidden){
  section.scrollIntoView();
  return;
 }
 const localAudit=v==='configuration-audit/local';
 if(localAudit)v='configuration-audit';
 if(!Object.hasOwn(topics,v))v='compare';
 const route=v,inv=Object.hasOwn(invModes,route);
 // Keep the picker in place when the description or file controls change height.
 const catalogTop=inv&&view==='inventory'&&!path?$('catalogView').getBoundingClientRect().top:null;
 if(inv){mode=invModes[route];v='inventory'}
 view=v;selectSample(mixViews.has(v));if(!inv)$('query').placeholder='Search settings, policies or paths';
 $('configAudit').hidden=v!=='configuration-audit';
 $('siteAudit').hidden=v!=='sites';
 $('statePanel').hidden=v!=='local';
 for(let e of document.querySelectorAll('header button[data-view]'))e.setAttribute('aria-current',e.dataset.view===(inv?'all-settings':route));

 const table=['compare','inventory','review'].includes(v);$('choicesView').hidden=!special(v);
 $('mixControls').hidden=!mixViews.has(v);if(mixViews.has(v))drawMix();$('tables').hidden=!table;$('export').hidden=v==='install';
 $('export').lastChild.textContent='Export CSV';
 const comparing=v==='compare';
 for(const id of ['about','comparison','technical','jumpToTable'])$(id).hidden=!comparing;
 const controlsHost=comparing?$('comparison'):inv?$('switcher'):$('hero');
 if($('mixControls').parentElement!==controlsHost){
  if(inv)controlsHost.prepend($('mixControls'));
  else controlsHost.append($('mixControls'));
 }
 $('installPanel').hidden=v!=='install';
 $('heading').textContent=topics[route][0];$('intro').textContent=topics[route][1];
 $('foot').textContent=v==='compare'?'Local HTML · no remote scripts or data requests':'All statuses compare with Trivalent. Missing means a field was absent. Select a row name for details.';
 if($('modal').open)$('modal').close();
 if(v==='local')openState();
 if(v==='configuration-audit')configAudit.open(localAudit,path);
 if(v==='sites'){
  resetSiteFilters();
  $('siteCopyStatus').textContent='';
  $('foot').innerHTML='Chrome and Trivalent 159 on Linux · Performance covers sites kept active. Trivalent labels the optimizer control JavaScript JIT. <a href="https://support.google.com/chrome/answer/114662?hl=en" target="_blank" rel="noreferrer">Chrome Help</a>';
 }
 if(inv){
  $('foot').textContent=mode==='created'?'Data/ denotes the browser data directory. Cache/ denotes the corresponding cache directory. Presence alone cannot establish use.':fileMode(mode)?'No entry means this path was absent from the file. See All measured settings for defaults and overrides.':'Registered keys depend on the build. Some behavior has no preference. Withheld values are excluded from matches.';
 }
 if(table){$('query').value='';relation='All';filterOptions();render()}
 if(special(v)){
  $('foot').textContent=v==='managed'?'File only means RemoteDebuggingAllowed was omitted during inspection. Downloading the file does not install it.':'The helper skips missing parent sections by default. See Install for preview and backup instructions.';
  choiceSetup()
 }
 if(section)section.scrollIntoView();
 else if(catalogTop!==null)window.scrollBy(0,$('catalogView').getBoundingClientRect().top-catalogTop);
 else window.scrollTo(0,0);
}
// Review notes describe the selected LANBrowsing setup even if the comparison target changes.
function reviewValueJSON(q){
 if(q.key===providerKey)return JSON.stringify(comparisonRow(setMap.get(providerKey)).vals[lanIndex]);
 const setup=setMap.get(D.mapping[q.key]);
 if(setup&&isSelected(setup.kind))return JSON.stringify(setup.raw);
 return regMap.get(q.key)?.runs?.[mix]?.[3]||'';
}
function reviewNote(q,html=false){
 const {decision,act}=selectedReview(q);
 if(!html)return decision+' '+act;
 return valueWithExplanation(reviewValueJSON(q),'<strong class="reviewDecision">'+esc(decision)+'</strong>'+esc(act));
}
function render(reset=true){
 if(!['compare','inventory','review'].includes(view))return;
 if(reset)page=0;
 syncBrowserColumns();
 syncBravePaths();
 const c=cols(),j=lanIndex,a=Number($('target').value),src=$('source').value,group=$('group').value,q=searchWords($('query'));
 const hidePaths=view==='inventory'&&mode!=='created'&&hideBravePaths;
 const hits=list.filter(r=>{
  if(view==='inventory'&&!c.some(i=>r.cells[i]))return false;
  if(hidePaths&&isBravePath(r.key))return false;
  if(group&&group!==r.cat)return false;
  if(src)switch(src){
   case 'policy':if(sourceLabel(r,j)!==appliedBy.managed)return false;break;
   case 'seed':if(sourceLabel(r,j)!==appliedBy.initial)return false;break;
   case 'local':if(sourceLabel(r,j)!==appliedBy.local)return false;break;
   case 'chromeDefault':if(sourceLabel(r,j)!=='Chrome default')return false;break;
   case 'deprecated':if(r.audit!=='Deprecated')return false;break;
   case 'direct':if(r.fields.length||r.localPath)return false;break;
   case 'linked':if(!r.s)return false;break;
   case 'unmapped':if(r.s)return false;break;
   case 'common':if(!c.every(i=>r.cells[i]))return false;break;
   case 'one':if(c.filter(i=>r.cells[i]).length!==1)return false;break;
   case 'review':if(!r.rev)return false;break;

   case 'helperLocal':if(sourceLabel(r,j)!==appliedBy.local)return false;break;
   case 'ours':if(!r.auditInfo?.coverage)return false;break;
   case 'unconfigured':if(!r.auditInfo?.unconfigured)return false;break;
   case 'worth':if(!inventoryInfo(r))return false;break;
   case 'gaps':if(!r.auditInfo?.gap)return false;break;
   case 'absentLan':if(r.auditInfo?.present)return false;break;
   case 'custom':if(!['Different','Missing'].includes(cmp(r.cells[j],r.cells[0])))return false;break;
   case 'first':if(!r.cells[j]||!JSON.parse(r.cells[j][3])[0])return false;break;
   case 'restart':if(!r.cells[j]||JSON.parse(r.cells[j][3])[0])return false;break;
   case 'generated':if(!r.auditInfo?.generated)return false;break;
   case 'locked':if(sourceLabel(r,j)!==appliedBy.managed)return false;break;
   case 'defaultLan':if(sourceLabel(r,j)!=='Chrome default')return false;break;
   case 'initialLan':if(sourceLabel(r,j)!==appliedBy.initial)return false;break;
   case 'profileLan':if(sourceLabel(r,j)!=='Saved profile')return false;break;
   case 'saved':if(!r.cells[j]?.[4])return false;break;
   case 'nosave':if(!r.cells[j]||r.cells[j][4])return false;break;
   case 'usable':if(c.some(i=>r.cells[i]?.[1]===-1))return false;break;
   case 'var':if(!c.some(i=>r.cells[i]?.[1]===-1))return false;break;
  }
  if(q.length){
   const query=q.join(' ');
   const origin=sourceLabel(r,j).toLowerCase();
   if(query==='python helper')return origin.startsWith('python helper');
   if(['chrome default','managed profile','python helper · preferences','python helper · local state'].includes(query))return origin===query;
   const text=[r.title,r.key,r.cat,r.link,r.why,r.mk,r.store?catalogDescription(r):'',r.store?inventoryInfo(r)?.[0]:'',r.store?inventoryInfo(r)?.[1]:'',r.vals?lanValueJSON(r):view==='review'?reviewValueJSON(r):'',r.fields?.join(' '),r.localPath,r.note,r.observed,view==='review'?reviewNote(r):r.act,r.audit,r.kind,...c.map(i=>value(r,i)),...c.map(i=>sourceLabel(r,i))].join(' ').toLowerCase();
   if(!q.every(t=>text.includes(t)))return false;
  }
  return true;
 });
 const count={All:hits.length,Same:0,Different:0};
 for(const r of hits){const st=status(r,a);count[st]=(count[st]||0)+1}
 if(view==='review'){
  const rank={Different:0,Partial:1,Missing:2,Same:3};
  const reviewGroup=r=>r.key.replace('profile.content_settings.exceptions.','profile.default_content_setting_values.');
  const priority=new Map();
  for(const r of hits){
   const group=reviewGroup(r);
   priority.set(group,Math.min(priority.get(group)??4,rank[status(r,a)]??2));
  }
  hits.sort((left,right)=>priority.get(reviewGroup(left))-priority.get(reviewGroup(right)));
  const totals=[[count.Different,'difference','differences'],[count.Same,'match to review','matches to review'],[count.Missing,'missing field','missing fields']];
  const summary=totals.filter(([n])=>n).map(([n,one,many])=>n+' '+(n===1?one:many));
  $('intro').textContent='Check what could interrupt browsing and when to change a setting. '+names[a]+' vs Trivalent · '+(summary.join(' · ')||'No matching entries');
 }
 if(!(relation in count))count[relation]=0;
 filterButtons('pills','rel',relation,['All','Same','Different','Partial','Missing','Neither','Variable'].filter(k=>k in count).map(k=>[k,fieldStatus(k),count[k]||0]));
 filtered=hits.filter(r=>relation==='All'||status(r,a)===relation);
 size=view==='compare'?D.settings.length:view==='review'?Math.max(1,D.review.length):60;
 let pages=Math.max(1,Math.ceil(filtered.length/size));
 if(page>=pages)page=pages-1;
 let from=page*size,part=filtered.slice(from,from+size);
 $('pager').hidden=pages===1;$('page').textContent=(page+1)+' / '+pages;
 $('prev').disabled=!page;$('next').disabled=page===pages-1;
 $('count').innerHTML='<strong>'+(pages>1?fmt(from+1)+'–'+fmt(from+part.length)+' of ':'')+fmt(filtered.length)+' '+(filtered.length===1?'result':'results')+'</strong> &nbsp; · &nbsp; '+(view==='compare'?'The LANBrowsing column shows the selected value and its source.':(view==='review'?'The review notes follow your LANBrowsing configuration.':inventoryHint(src)));
 $('matrix').classList.toggle('inventory',view==='inventory');
 const isReview=view==='review';
 $('matrix').classList.toggle('reviewTable',isReview);
 $('matrix').classList.toggle('browserComparison',hiddenColumns.has(view));
 $('matrix').style.setProperty('--browser-count',c.length);
 const headers=[[names[0]],['LANBrowsing',mixLabel()],['Trivalent','secureblue · reference'],['Brave Origin'],['Helium']];
 const label=view==='inventory'?(mode==='created'?'File path':'Preference path'):'Setting';
 const hint=isReview?'Select for details':view==='inventory'?(mode==='created'?'Data or cache directory':'Name and scope'):'Recommendation and key';
 const tail=isReview?'<th scope="col">What it does<span>Effect on browsing</span></th><th scope="col">Review note<span>Current value and when to change it</span></th>':view==='inventory'?'<th scope="col">Purpose<span>'+(mode==='created'?'Select a file for counts':'Related setting or decision')+'</span></th>':'<th scope="col">What it does<span>LANBrowsing value shown first</span></th>';
 $('matrix').tHead.innerHTML='<tr><th scope="col">'+label+'<span>'+hint+'</span></th>'+c.map(id=>browserHeader(headers[id===j?1:id])).join('')+tail+'</tr>';
 $('matrix').tBodies[0].innerHTML=part.length?part.map((r,ix)=>{
  const inv=view==='inventory',label=inv?r.key:r.title;
  let first='<button class="cellbtn '+(inv?'path':'')+'" data-row="'+(ix+from)+'">'+esc(label)+'</button>';
  if(view==='compare')first+=code(r.key)+(r.selection.selected?sourceInfo(r):'');
  else if(inv)first+='<span class="storeName">'+esc(catalogDescription(r))+'</span>';
  else first+=code(r.key)+(r.s?.kind==='Managed profile'?code(r.s.key):'');
  const last=isReview?reviewNote(r,true)+pairButton(r.key):inv?(actionMarkup(inventoryInfo(r))||inventoryPurpose(r)):comparisonExplanation(r,j);
  return '<tr><th scope="row">'+first+'</th>'+c.map(i=>{
   const st=status(r,i),z=r.cells?.[i],v=value(r,i);
   const note=inv?catalogNote(r,i):sourceLabel(r,i);
   const comparison=inv&&st==='Missing'?'<span class="orig">'+(z?'Absent in Trivalent':'Present in Trivalent')+'</span>':tag(st);
   return '<td><strong class="'+(['Absent','Field absent','No entry','Withheld','Variable'].includes(v)?'muted':'')+'">'+esc(v)+'</strong>'+comparison+(note?'<span class="orig">'+esc(note)+'</span>':'')+'</td>'
  }).join('')+(isReview?'<td>'+esc(r.why)+'</td>':'')+'<td>'+last+'</td></tr>';
 }).join(''):'<tr><td class="empty" colspan="'+(c.length+(isReview?3:2))+'">No matching settings. <button class="link" id="emptyReset">Reset filters</button></td></tr>';
 $('grid').scrollTop=0;$('grid').scrollLeft=0;
}
function jump(k,m='reg'){return '<button class="link" data-jump="'+esc(k)+'" data-to="'+m+'">'+esc(k)+' ›</button>'}
function policyLink(k){return '<a target="_blank" rel="noreferrer" href="https://chromeenterprise.google/policies/#'+encodeURIComponent(k)+'">Chrome policy reference</a>'}
function stateLink(path){
 return '<h3>Local State</h3><button type="button" class="link" data-statejump="'+esc(path)+'">'+esc(path)+' ›</button>';
}
function inspect(r){
 if(r.store==='created')return showFileDetails(r);
 if(r.scope)return inspectBrowserValue(r);
 const isConf=!!r.vals,asDisk=view==='inventory'&&r.store==='disk',s=isConf?r:r.s,reviewItem=r.rev||reviewMap.get(r.key);
 const q=reviewItem?selectedReview(reviewItem):null;
 $('modalTitle').textContent=isConf||view==='review'?r.title:'Preference details';
 let x='<b><code>'+esc(r.key)+'</code></b>';
 if(isConf){
  if(mixViews.has(view)){
   if(!r.selection)r=comparisonRow(r);
   x+='<p class="notice">LANBrowsing · '+esc(mixLabel())+'<br><b>'+esc(r.vals[lanIndex])+'</b> · '+esc(r.selection.source)+'</p>';
  }
  x+='<p>'+(r.selection?.selected?'':'Full recommendation · ')+sourceInfo(r)+' '+esc(r.cat)+'</p><p>'+esc(r.why)+'</p>';
  if(r.note)x+='<p class="notice">'+esc(r.note)+'</p>';
  if(r.kind==='Managed profile')x+='<p>Policy status &nbsp; <b>'+esc(r.audit)+'</b> · '+policyLink(r.key)+'</p>'+(r.audit==='File only'?'<p>The policy inspection omitted this rule. Local State separately confirmed enforcement with the full file.</p>':'');
  else if(r.kind==='Local State')x+='<p>This setting applies across profiles in one Chrome data directory. The Python helper targets this key in Local State. Open Recommended → Local State → View JSON for the template.</p>';
  else x+='<p>The Python helper targets this key in Preferences. The template supplies the same value for the first profile in a new directory.</p>';
  const activeJSON=r.selection?r.selection.raw:JSON.stringify(r.raw);
  if(activeJSON)x+='<pre>'+esc(jstr({[r.selection?.jsonKey||r.key]:JSON.parse(activeJSON)}))+'</pre>';
  if(r.kind==='Initial preferences file'&&(!r.selection||r.selection.selected))x+='<p class="small">The path is shown in dotted form. Open Recommended → Initial preferences → View JSON for the nested file.</p>';
  if(r.kind==='Managed profile')x+=managedChoiceLink(r.key);
  if(r.localPath)x+=stateLink(r.localPath)+'<h3>Registered browser-wide value</h3>'+jump(r.localPath,'browserReg');
  else if(r.kind==='Managed profile'&&!r.fields.length)x+='<p class="notice">'+esc(r.key==='AudioSandboxEnabled'?'The audio service reads policy directly. The test recorded its requested launch mode.':'Only the policy entry is compared. Chrome no longer supports configuring the prompt.')+'</p>';
  if(r.mk)x+='<h3>Separate managed field</h3>'+jump(r.mk)+'<p>Chrome uses this policy path in addition to the normal profile field. A value in the normal field can persist underneath the policy.</p>';
  if(r.fields.length)x+='<h3>Related registered preferences</h3><div>'+r.fields.map(k=>jump(k)).join('<br>')+'</div>';
  if(r.fields.length===1&&!r.mk)x+=detailsTable(regMap.get(r.fields[0]),false);
 }else{
  if(s)x+='<p>Related setup entry · '+sourceInfo(s)+' <button class="link" data-setting="'+esc(s.key)+'">'+esc(s.title)+' ›</button></p>';
  if(r.why)x+='<p>'+esc(r.why)+'</p>';
  if(view==='inventory')x+=actionMarkup(inventoryInfo(r),true);
  if(s?.mk)x+='<p>Managed field &nbsp; '+jump(s.mk)+'</p>';
  if(s?.note&&isSelected(s.kind))x+='<p>Setup note · '+esc(s.note)+'</p>';
  if(r.parent&&r.parent!==r.key&&regMap.has(r.parent))x+='<p>Registered path &nbsp; '+jump(r.parent)+'</p>';
  if(r.effective&&r.key===providerKey)x+='<p>Values show the active engine in Settings. An empty JSON record means the browser supplies its own default.</p>';
  else if(r.effective&&r.key==='profile.default_content_setting_values.javascript_jit')x+='<p>Trivalent blocks JIT through its optimizer rule. The raw JIT field remains Allow (1). '+jump(r.key)+'</p>';
  else if(r.effective)x+='<p>The table includes the separate policy override. The editable preference underneath still holds Chrome’s default. '+jump(r.key)+'</p>';
  x+=detailsTable(r,asDisk);
  if(asDisk&&regMap.has(r.parent||r.key))x+='<h3>Registered profile value</h3>'+jump(r.parent||r.key);
  if(s?.kind==='Managed profile')x+=managedChoiceLink(s.key);
  if(!asDisk){
   const children=data.disk.filter(d=>(d.parent===r.key||d.key===r.key)&&cols().some(i=>d.cells[i]));
   if(children.length)x+='<h3>Saved paths · '+children.length+'</h3><div>'+children.map(d=>jump(d.key,'disk')).join('<br>')+'</div>';
   else x+='<p>No corresponding entry in any of the tested Preferences files. The browser can still supply a default or policy value.</p>';
  }
 }

 if(q)x+='<h3>Review · '+esc(q.title)+'</h3><div class="notice">'+reviewNote(q,true)+'</div><p>'+esc(q.observed)+'</p>'+(q.reference?'<p><a href="'+esc(q.reference)+'" target="_blank" rel="noreferrer">Chrome reference ↗</a></p>':'')+pairButton(q.key);
 $('detail').innerHTML=x;if(!$('modal').open)$('modal').showModal();$('detail').scrollTop=0;
}
function detailsTable(r,onDisk){
 if(!r)return '';
 let originNote='';
 if(onDisk&&(mix&1)&&r.key==='signin.allowed')originNote='BrowserSignin sets browser sign-in to Off. Chrome then saves this value in the profile.';
 if(onDisk&&mix&&r.key==='privacy_sandbox.first_party_sets_enabled')originNote=hasHelper()?'The helper targets Off in Preferences. The cookie policy also produced Off when tested on its own.':'Blocking third-party cookies through BlockThirdPartyCookies caused Chrome to save Off in the managed-only test.';
 const head=onDisk?'<th>Origin</th><th>Saved value</th>':'<th>Reported source</th><th>On disk?</th><th>'+(r.effective?'Effective value':'Registered value')+'</th>';
 return '<h3>'+(r.scope?invFilename(r.scope):onDisk?'Preferences file':r.effective?'Effective values':'Registered profile values')+'</h3><div class="scroll"><table class="mini"><thead><tr><th>Browser</th>'+head+'<th>vs Trivalent</th></tr></thead><tbody>'+cols().map(i=>{
  const a=r.cells[i],raw=a&&a[3],val=raw?esc(jstr(JSON.parse(raw))):'';
  return '<tr><td>'+esc(names[i])+(i===lanIndex?'<span class="orig">'+esc(mixLabel())+'</span>':'')+'</td>'+'<td>'+esc(sourceLabel(r,i)||'—')+'</td>'+(onDisk?'':'<td>'+(a?a[4]?'Yes':'No':'—')+'</td>')+'<td>'+(a?esc(a[0])+(raw&&a[0]!==raw?(r.effective?'<br><small>Raw field</small> ':'')+(val.length>135?'<details><summary>View JSON</summary><code>'+val+'</code></details>':'<br><code>'+val+'</code>'):!raw?' · value withheld':''):onDisk?'No entry':'Absent')+'</td><td>'+tag(status(r,i))+'</td></tr>'
 }).join('')+'</tbody></table></div><p class="small">'+(r.effective?'These values include the separate managed override where it applies.':'Comparisons here use the exact path and typed value. Source labels and policy enforcement can differ even on a match. A disk entry can be a nested field within the registered preference.')+'</p>'+(originNote?'<p class="notice">'+esc(originNote)+'</p>':'');
}
function save(name,bytes,type){
 if(name==='initial_preferences'||name==='Local State')type='application/octet-stream';
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function makeCSV(){
 const csv=v=>{let s=String(v??'');if(/^[=+@-]/.test(s)&&!/^-[0-9.]+$/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const c=cols(),isReview=view==='review';
 const fields=c.map(i=>({i,label:i===lanIndex?'LANBrowsing ('+mixLabel()+')':names[i]}));
 const head=['Key','Setting','Source or mapping','Policy status',view==='compare'||isReview?'LANBrowsing value':'Configuration value','What it does',isReview?'Review note':'Review','Related paths',...(isReview?['Recommendation file','Default and exceptions JSON','Test result']:[]),...fields.flatMap(({i,label})=>[label,label+' source',label+' raw field',...(i===2?[]:[label+' vs Trivalent'])])];
 const lines=filtered.map(r=>[r.key,r.title,setupLabel(r.kind)||r.link||'',r.audit||(isReview?r.s?.audit:''),r.vals?lanValueJSON(r):isReview?reviewValueJSON(r):'',r.why,isReview?reviewNote(r):(r.note||(r.rev?reviewNote(r.rev):'')),[...(r.fields||[]),r.mk,r.parent,r.localPath?'Local State · '+r.localPath:''].filter(Boolean).join(' | '),...(isReview?[setupLabel(reviewDestination(r)),pairByKey.has(r.key)?JSON.stringify(pairedJSON(pairByKey.get(r.key))):'',r.observed]:[]),...fields.flatMap(({i})=>[value(r,i),sourceLabel(r,i),r.vals&&i===lanIndex?lanValueJSON(r):r.cells?.[i]?.[3]||'',...(i===2?[]:[status(r,i)])])]);
 return '\uFEFF'+[head,...lines].map(line=>line.map(csv).join(',')).join('\r\n')
}
$('cacheExport').onclick=()=>save('Browser-cache-test.csv','\uFEFF'+D.cacheResults,'text/csv;charset=utf-8');
$('export').onclick=()=>{
 const csv=(name,body)=>save(name+'.csv',body,'text/csv;charset=utf-8');
 switch(view){
  case 'configuration-audit':return csv('Configuration-audit-'+mixSlug(),configAudit.csv());
  case 'inventory':return csv(inventoryCSV[mode]+'-'+mixSlug(),fileCSV());
  case 'local':return csv('Local-State-recommendations',exportState());
  case 'sites':return exportSiteAudit();
  case 'initial':return csv('Initial-preferences-recommendations',exportChoices());
  case 'managed':return csv('Managed-profile-recommendations',exportChoices());
  default:return csv('Browser-'+view+'-'+mixSlug(),makeCSV());
 }
};
function reset(){if(view==='inventory'&&mode!=='created')setBravePathsHidden(true);$('target').selectedIndex=0;relation='All';$('query').value='';$('group').value='';$('source').value='';render()}
function go(v){if(location.hash==='#'+v)setView(v);else location.hash=v}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.view)go(d.view);
 if(d.catalog){$('modal').close();go(d.catalog)}
 handleSpecial(d);
 if(d.rel){relation=d.rel;render()}
 if(d.row!==undefined)inspect(filtered[Number(d.row)]);
 if(d.rule)showRule(pairById.get(d.rule));
 if(d.copyCode)copyCode(b);
 if(d.setting)inspect(setMap.get(d.setting));
 if(d.initialChoice){
  $('modal').close();
  history.pushState(null,'','#initial');setView('initial');
  const item=prefList.find(r=>r.key===d.initialChoice);
  if(item){$('rSearch').value=item.key;drawChoices();explainChoice(item)}
 }
 if(d.recommendation){
  $('modal').close();
  history.pushState(null,'','#managed');setView('managed');
  const item=policyList.find(r=>r.key===d.recommendation);
  if(item){$('rSearch').value=item.key;drawChoices();explainChoice(item)}
 }
 if(d.statejump){
  history.pushState(null,'','#configuration-audit/local');
  setView('configuration-audit/local',d.statejump);
 }
 if(d.jump){
  if(isBravePath(d.jump))hideBravePaths=false;
  const v=routesByMode[d.to]||'inventory';history.pushState(null,'','#'+v);setView(v);$('query').value=d.jump;render();
  const r=data[mode].find(o=>o.key===d.jump);if(r)inspect(r)
 }
 if(['reset','emptyReset'].includes(b.id))reset()
});
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()};$('close').onclick=()=>$('modal').close();
$('prev').onclick=()=>{page--;render(false)};$('next').onclick=()=>{page++;render(false)};
for(let id of ['target','group','source'])$(id).onchange=()=>{
 const resetComparison=['compare','review'].includes(view)||view==='inventory'&&['ours','unconfigured','generated','worth','gaps','absentLan'].includes($('source').value);
 if(id==='target'||id==='source'&&resetComparison)relation='All';
 render();
};

$('query').oninput=()=>render();
const patchGroup={Trivalent:'Trivalent',Imported:'Vanadium import',Vanadium:'Vanadium',Subproject:'Vanadium subproject'};
const priority=['T61','T57','T60','I234','T47','T45','T58','T24','I205','I134','T33','T59','I233','I168','I110','T51','T62','T56','T31','T30','V129','V210','V240','V279','V9','V10','V12','V14','V233','V234','V205','V168','V134','V110','V251','V295','S4'];
const catalog=patchReport.rows.slice().sort((x,y)=>(priority.includes(x.id)?priority.indexOf(x.id):999)-(priority.includes(y.id)?priority.indexOf(y.id):999));
const patchNote={All:'One category per patch. A missing control does not prove a protection is absent.',Current:'Covered by the current managed profile plus the 27 profile defaults.',Extra:'An additional setting can reproduce the main choice. Some conflict with your setup.',Partial:'Related controls exist, but key behavior or enforcement differs.',Different:'Keep the network service sandbox on and Do Not Track off in LANBrowsing.',Code:'No direct route found in managed policy or initial preferences.',Android:'Platform changes that do not map directly to desktop Chrome.',Other:'Packaging, interface, tooling and compatibility work.'};
const testContext={
 ChromeVariations:'Disables variations, including critical-only delivery. Leave unchanged unless you need this restriction.',
 BlockExternalExtensions:'Current policy. Blocks external extension registration by other software.',
 UserFeedbackAllowed:'Current policy. Manual feedback reports to Google are off.',
 PrintingEnabled:'Managed. Printing, print preview and Save as PDF are disabled.',
 BrowserLabsEnabled:'Managed. Hides Chrome Labs.',
 DesktopSharingHubEnabled:'Managed. Hides the desktop sharing menu.',
 ShowFullUrlsInAddressBar:'Managed. The address bar shows full URLs. The Python helper leaves this setting to policy.',
 DnsOverHttpsMode:'LANBrowsing enforces Off. Automatic was a separate test.',
 HideWebStoreIcon:'Hides an icon. It does not restrict extension installs.',
 TranslateEnabled:'LANBrowsing enforces translation offers off.',
 AlwaysOpenPdfExternally:'LANBrowsing keeps PDFs in Chrome. The external viewer was a separate test.',
 ProtectedContentIdentifiersAllowed:'Controls use of device identifiers for protected media playback on supported platforms. Chrome 159 on Linux reported Unknown policy. Exclude it from the file.',
 IsolateOriginsShortlist:'Reported unreleased in the test build. Keep the existing isolation controls.',
 GeminiSettings:'Reported unreleased in this build. The individual AI controls remain separate.',
 GenAiDefaultSettings:'Chrome ignored this local setting because it required a cloud source.',
 TabGroupSharingSettings:'Chrome ignored this local setting because it required a cloud source.',
 ShowCastIconInToolbar:'The main casting policy is already disabled.',
 DefaultBrowserSettingEnabled:'Controls the default-browser check. This is a convenience choice.'};
let pMode='ledger',pKind='All',shownP=[],patchColumns=[],patchData=[];
function pCSV(){
 const cell=x=>{let v=String(x??'');if(/^[+=@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
 return '\uFEFF'+[patchColumns,...patchData].map(r=>r.map(cell).join(',')).join('\r\n')
}
$('patchExport').onclick=()=>save('Patch-'+pMode+'.csv',pCSV(),'text/csv;charset=utf-8');
pTab('ledger');
function pTab(tab){
 pMode=tab;
 for(const b of document.querySelectorAll('[data-pa]')){b.setAttribute('aria-pressed',b.dataset.pa===tab)}
 $('pLedger').hidden=tab!=='ledger';$('pAbout').hidden=tab!=='methods';$('pMeasured').hidden=!['prefs','pols'].includes(tab);$('patchExport').hidden=tab==='methods';
 if(tab==='ledger')return pDraw();
 if(tab==='methods')return;
 const isPol=tab==='pols';
 $('pMeasuredText').innerHTML=isPol?'<b>16 accepted · 2 cloud only · 2 unreleased · 1 unknown</b><br>The LANBrowsing column shows the managed JSON value. Test only means the policy is absent from the managed file.':'<b>All 12 trial values persisted after restart.</b> For the selected values see the recommendation tabs.';
 patchColumns=isPol?['Chrome policy','Test JSON','Policy page','LANBrowsing','Interpretation']:['Profile path',names[0],'Trivalent','LANBrowsing','Trial value','What the result means'];
 patchData=isPol?patchReport.policyTests.map(([k,v,s])=>[k,v,s,Object.hasOwn(currentManaged,k)?JSON.stringify(currentManaged[k]):'Test only',testContext[k]||'Chrome accepted this host policy. A Remote Desktop host was not installed or tested.']):patchReport.tests.map(([key,base,lan,ref,trial,why])=>[key,base,ref,lan,trial,why]);
 let t=$('pMatrix');t.className=isPol?'policies':'';
 t.tHead.innerHTML='<tr>'+patchColumns.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr>';
 t.tBodies[0].innerHTML=patchData.map(([k,...a])=>'<tr><th scope="row"><code>'+esc(k)+'</code><br>'+(isPol?policyLink(k):'<button class="link" data-jump="'+esc(k)+'" data-to="reg">Inspect profile field ›</button>')+'</th>'+a.map((v,i)=>'<td>'+(isPol&&i===1?chip(v,v==='OK'?'':'warn'):esc(v))+'</td>').join('')+'</tr>').join('');
 t.parentNode.scrollTop=0;t.parentNode.scrollLeft=0
}
function pChoose(r,set){
 if(set==='desktop')return ['Trivalent','Imported'].includes(r.group);
 if(set==='upstream')return ['Vanadium','Subproject'].includes(r.group);
 if(set==='unique')return !(r.group==='Vanadium'&&r.share==='Exact copy');
 return set==='all'||set===r.group
}
function pDraw(){
 const q=searchWords($('pFind')),scope=$('pScope').value;
 let rows=catalog.filter(r=>pChoose(r,$('pProject').value)&&(!scope||scope==='focus'&&priority.includes(r.id)||scope==='linked'&&r.controls.length||scope==='both'&&r.peer)&&q.every(w=>[r.id,r.group,r.title,r.area,r.path,r.controls.join(' '),r.reason,r.files.join(' '),r.share].join(' ').toLowerCase().includes(w)));
 const cnt={All:rows.length};
 for(let r of rows)cnt[r.kind]=(cnt[r.kind]||0)+1;
 filterButtons('pCounts','pkind',pKind,['All','Current','Extra','Partial','Code','Different','Android','Other'].filter(k=>cnt[k]||k===pKind||k==='All').map(k=>[k,patchReport.labels[k]||k,cnt[k]||0]));
 shownP=rows.filter(r=>pKind==='All'||pKind===r.kind);
 $('pN').innerHTML='<b>'+shownP.length+' '+(shownP.length===1?'patch':'patches')+'</b> · Select a name for evidence';
 $('pMeaning').textContent=patchNote[pKind];
 const colors={Current:'go',Extra:'seed',Different:'warn',Partial:'warn',Code:'codeOnly'};
 patchColumns=['ID','Project','Change','Topic','Coverage','Controls','Explanation','Relation','Source','Counterpart','SHA256'];
 patchData=shownP.map(r=>[r.id,patchGroup[r.group],r.title,r.area,patchReport.labels[r.kind],r.controls.join(' | '),r.reason,r.share,r.url,r.peer,r.sha]);
 $('pResult').tBodies[0].innerHTML=shownP.map((r,i)=>{
  let controls=r.controls.slice(0,2).map(k=>'<div class="route"><code>'+esc(k)+'</code><span class="orig">'+esc(patchReport.controls[k][0])+'</span></div>').join('')||'<span class="muted">No direct mapping</span>';
  if(r.controls.length>2)controls+='<button class="link" data-pdetail="'+i+'">+'+(r.controls.length-2)+' more</button>';
  return '<tr><th scope="row"><button class="cellbtn" data-pdetail="'+i+'">'+esc(r.area)+'</button><span class="key">'+esc(r.title)+'</span></th><td>'+esc(patchGroup[r.group])+'<span class="orig">'+r.id+(r.peer?' · '+r.share:'')+'</span></td><td>'+chip(patchReport.labels[r.kind],colors[r.kind]||'')+'</td><td>'+controls+'</td><td>'+esc(r.reason)+'</td></tr>'
 }).join('')||'<tr><td colspan="5" class="empty">No matching patches. <button data-pgo="reset" class="link">Reset filters</button></td></tr>';
 $('pScroll').scrollTop=0;$('pScroll').scrollLeft=0
}
function pDetail(r){
 $('modalTitle').textContent=r.area+' · '+r.id;
 let x='<b>'+esc(r.title)+'</b><p>'+esc(patchGroup[r.group])+' · '+chip(patchReport.labels[r.kind])+'</p><div class="notice">'+esc(r.reason)+'</div>';
 if(r.controls.length){
  x+='<h3>Related Chrome settings</h3><div class="scroll"><table class="mini"><thead><tr><th>Control</th><th>Source</th><th>Value</th><th>Check</th></tr></thead><tbody>';
  for(const k of r.controls){
   const [type,v,status]=patchReport.controls[k];
   x+='<tr><th><code>'+esc(k)+'</code><br>'+(type.toLowerCase().includes('preference')?jump(k):policyLink(k))+'</th><td>'+esc(type)+'</td><td>'+esc(v)+'</td><td>'+esc(status)+'</td></tr>'
   if(k==='ProtectedContentIdentifiersAllowed')x+='<tr><td colspan="4">'+esc(testContext[k])+'</td></tr>';
  }
  x+='</tbody></table></div><p class="small">OK means accepted in the policy page. Saved means observed after restart. Listed means recognized by Chrome but untested here. Related settings can cover only part of a patch.</p>'
 }
 x+='<h3>Source evidence</h3><p>'+openUrl(r.url,'Open patch at pinned revision')+(r.peer?' · '+openUrl(r.peer,r.share==='Exact copy'?'Identical patch in the other project':'Related adaptation or original'):'')+'</p><code>'+esc(r.path)+'</code>';
 x+='<p>'+r.fileCount+' source '+(r.fileCount===1?'file':'files')+' touched'+(r.fileCount>8?' · first eight shown':'')+'</p>'+r.files.map(k=>code(k)).join('')+'<p class="small">Patch SHA-256</p>'+code(r.sha);
 $('detail').innerHTML=x;$('modal').showModal();$('detail').scrollTop=0;
}
function pReset(focus=false){
 $('pFind').value='';$('pScope').value=focus?'focus':'';$('pProject').value='desktop';pKind='All';pTab('ledger')
}
$('pReset').onclick=()=>pReset();$('pFind').oninput=pDraw;
for(let key of ['pProject','pScope'])$(key).onchange=()=>{pKind='All';pDraw()};
$('patches').addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.pa)pTab(d.pa);
 if(d.pkind){pKind=d.pkind;pDraw()}
 if(d.pdetail!==undefined)pDetail(shownP[+d.pdetail]);
 if(d.pgo){pReset(d.pgo==='focus');$('patches').scrollIntoView()}
});

$('policyTotal').textContent=policyList.length+' policies';
$('profileTotal').textContent=prefList.length+' profile preferences';
$('sharedTotal').textContent=stateReview.length+' shared settings';
makeInventory();prepareCatalog();
for(const row of data.browserReg)browserRows.set(row.key,row);
window.addEventListener('hashchange',()=>setView(location.hash.slice(1)));setView(location.hash.slice(1));
