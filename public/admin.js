const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const state = { csrf:'', email:'', tab:'dashboard', rows:[], editing:null, notice:'', page:1, search:'', total:0, pages:1 };
const resources = {
  vehicles:{label:'Véhicules',icon:'▣',fields:[['brand','Marque','text',true],['model','Modèle','text',true],['category','Catégorie','text',true],['year','Année','number'],['mileage','Kilométrage','number'],['fuel','Carburant','text'],['transmission','Transmission','text'],['engine','Motorisation','text'],['color','Couleur','text'],['condition','État','text'],['origin_country','Pays d’origine','text'],['price','Prix','number'],['currency','Devise','text'],['description','Description','textarea'],['image','Photo principale','upload:image'],['gallery','Galerie (liens séparés par des virgules)','gallery'],['status','Statut','select:available:Disponible|reserved:Réservé|sold:Vendu'],['published','Publier','checkbox'],['featured','À la une','checkbox']]},
  parts:{label:'Pièces détachées',icon:'⚙',fields:[['name','Nom de la pièce','text',true],['brand','Marque compatible','text'],['model','Modèle compatible','text'],['reference','Référence','text'],['description','Description','textarea'],['price','Prix','number'],['currency','Devise','text'],['available','Disponible','checkbox'],['image','Photo','upload:image'],['published','Publier','checkbox']]},
  certifications:{label:'Certifications',icon:'◇',fields:[['name','Nom du document','text',true],['issuer','Organisme émetteur','text'],['reference','Numéro de référence','text'],['issued_at','Date de délivrance','date'],['expires_at','Date d’expiration','date'],['description','Description','textarea'],['file','Document (PDF ou image)','upload:document'],['published','Publier après vérification','checkbox']]},
  testimonials:{label:'Témoignages',icon:'“',fields:[['client_name','Nom du client','text',true],['country','Pays','text'],['quote','Témoignage authentique','textarea',true],['published','Publier','checkbox']]},
  faqs:{label:'FAQ',icon:'?',fields:[['category','Catégorie','text',true],['question','Question','text',true],['answer','Réponse','textarea',true],['sort_order','Ordre d’affichage','number'],['published','Publier','checkbox']]},
  inquiries:{label:'Demandes de devis',icon:'↗',fields:[['status','Statut','select:new:Nouvelle demande|processing:En cours|quoted:Devis envoyé|waiting:En attente du client|closed:Clôturée']]},
  subscribers:{label:'Newsletter',icon:'✉',fields:[['status','Statut','select:pending:En attente|confirmed:Confirmée|unsubscribed:Désinscrite']]},
  settings:{label:'Paramètres du site',icon:'⚙'}
};
const settingLabels = {
  companyName:['Raison sociale','text'],tagline:['Accroche','text'],description:['Description générale','textarea'],email:['E-mail de contact','email'],phone:['Téléphone','text'],whatsapp:['WhatsApp international (chiffres seuls)','text'],address:['Adresse professionnelle','textarea'],openingHours:['Horaires de contact','textarea'],socialFacebook:['Lien Facebook (HTTPS)','url'],socialLinkedin:['Lien LinkedIn (HTTPS)','url'],logo:['Logo de l’entreprise','image'],heroImage:['Image de la bannière','image'],companyPhoto:['Portrait de Ferdinand au bureau','image'],partnerPhoto:['Photo avec son partenaire en Chine','image'],about:['Présentation de l’entreprise','textarea'],history:['Historique','textarea'],mission:['Mission','textarea'],vision:['Vision','textarea'],values:['Valeurs','textarea'],registrationNumber:['Numéro d’enregistrement de l’entreprise','text'],legalRepresentative:['Représentant légal','text'],registeredAddress:['Adresse officielle enregistrée','textarea'],hostName:['Nom de l’hébergeur','text'],hostAddress:['Coordonnées de l’hébergeur','textarea'],privacyContact:['E-mail pour les demandes relatives aux données personnelles','email'],retentionPeriod:['Durée de conservation des demandes','text'],paymentTerms:['Modalités de paiement validées','textarea'],shippingTerms:['Modalités d’expédition, douane et livraison validées','textarea'],governingLaw:['Droit applicable et juridiction','textarea'],siteTitle:['Titre SEO principal','text'],siteDescription:['Description SEO principale','textarea']
};

async function request(path, options = {}) {
  const headers = { ...(options.body ? {'Content-Type':'application/json'} : {}), ...(options.headers || {}) };
  if (options.method && options.method !== 'GET' && state.csrf) headers['X-CSRF-Token'] = state.csrf;
  const response = await fetch(path,{...options,headers,credentials:'same-origin'});
  const value = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(value.error || `Erreur ${response.status}`);
  return value;
}
function setHeader() {
  $('#admin-header-actions').innerHTML = state.email ? `<span class="admin-user">${esc(state.email)}</span><button type="button" class="admin-logout">Se déconnecter</button>` : '<a href="/">Voir le site ↗</a>';
  $('.admin-logout')?.addEventListener('click',logout);
}
function renderLogin(setup = false, setupEnabled = true) {
  setHeader();
  $('#admin-app').innerHTML = setup ? `<section class="auth-card"><div class="admin-eyebrow">PREMIÈRE CONFIGURATION</div><h1>Créer le compte<br><em>administrateur.</em></h1><p>Le compte initial est protégé par la clé de configuration définie sur le serveur. Choisissez un mot de passe unique d’au moins 14 caractères.</p>${setupEnabled ? `<form id="setup-form"><label>Clé de configuration<input name="setupKey" type="password" autocomplete="off" required></label><label>E-mail administrateur<input name="email" type="email" autocomplete="email" required></label><label>Mot de passe<input name="password" type="password" minlength="14" autocomplete="new-password" required></label><label>Confirmer le mot de passe<input name="confirm" type="password" minlength="14" autocomplete="new-password" required></label><button class="admin-primary">Créer l’administration <span>↗</span></button><div class="admin-message" role="status"></div></form>` : `<div class="admin-alert">La configuration du serveur doit définir une clé ADMIN_SETUP_KEY longue avant la création du compte initial.</div>`}<a class="back-link" href="/">← Retour au site</a></section>` : `<section class="auth-card"><div class="admin-eyebrow">ESPACE SÉCURISÉ</div><h1>Administration<br><em>Ferdinand.</em></h1><p>Connectez-vous pour gérer le catalogue, les demandes et les contenus publiés.</p><form id="login-form"><label>E-mail<input name="email" type="email" autocomplete="username" required></label><label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label><button class="admin-primary">Se connecter <span>↗</span></button><div class="admin-message" role="status"></div></form><a class="back-link" href="/">← Retour au site</a></section>`;
  $('#setup-form')?.addEventListener('submit',setupAdmin);
  $('#login-form')?.addEventListener('submit',login);
}
async function setupAdmin(event) {
  event.preventDefault();
  const form=event.currentTarget, data=Object.fromEntries(new FormData(form));
  const message=$('.admin-message',form), button=$('button',form);
  if (data.password !== data.confirm) { message.textContent='Les deux mots de passe ne correspondent pas.'; message.className='admin-message is-error'; return; }
  delete data.confirm; button.disabled=true; message.textContent='Création du compte…';
  try { const result=await request('/api/admin/setup',{method:'POST',body:JSON.stringify(data)}); state.csrf=result.csrf;state.email=result.email;await renderDashboard(); }
  catch (error) { message.textContent=error.message;message.className='admin-message is-error';button.disabled=false; }
}
async function login(event) {
  event.preventDefault();
  const form=event.currentTarget, message=$('.admin-message',form),button=$('button',form);
  button.disabled=true;message.textContent='Connexion…';
  try { const result=await request('/api/admin/login',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});state.csrf=result.csrf;state.email=result.email;await renderDashboard(); }
  catch (error) { message.textContent=error.message;message.className='admin-message is-error';button.disabled=false; }
}
async function logout() {
  try { await request('/api/admin/logout',{method:'POST',body:'{}'}); } catch {}
  state.csrf='';state.email='';const bootstrap=await request('/api/admin/bootstrap').catch(()=>({hasAdmin:true,setupEnabled:true}));renderLogin(!bootstrap.hasAdmin,bootstrap.setupEnabled);
}
function sidebar() {
  return `<aside class="admin-sidebar"><div class="admin-sidebar-label">ESPACE DE TRAVAIL</div><button data-tab="dashboard" class="admin-tab ${state.tab==='dashboard'?'active':''}"><span>⌂</span> Vue d’ensemble</button><div class="admin-sidebar-label">GESTION DU SITE</div>${Object.entries(resources).map(([key,resource])=>`<button data-tab="${key}" class="admin-tab ${state.tab===key?'active':''}"><span>${resource.icon}</span>${resource.label}${key==='inquiries'&&state.stats?.newInquiries?`<b>${state.stats.newInquiries}</b>`:''}</button>`).join('')}<a class="admin-sidebar-link" href="/" target="_blank" rel="noopener">Ouvrir le site public ↗</a></aside>`;
}
async function loadDashboard() {
  state.dashboard=await request('/api/admin/dashboard');
  state.stats=state.dashboard.stats;
}
async function renderDashboard() {
  setHeader();
  const root=$('#admin-app');root.innerHTML='<div class="admin-loading">Chargement…</div>';
  try { await loadDashboard();root.innerHTML=`<div class="admin-layout">${sidebar()}<section class="admin-main"><div class="admin-title-row"><div><div class="admin-eyebrow">TABLEAU DE BORD</div><h1>Vue d’ensemble</h1><p>Un aperçu de l’activité et des nouveaux éléments à traiter.</p></div><a href="/" target="_blank" rel="noopener" class="admin-primary admin-primary-small">Voir le site ↗</a></div><div class="stats-grid">${[['Véhicules',state.stats.vehicles,'▣'],['Disponibles',state.stats.available,'✓'],['Vendus',state.stats.sold,'↗'],['Pièces',state.stats.parts,'⚙'],['Demandes de devis',state.stats.inquiries,'✉'],['Nouvelles demandes',state.stats.newInquiries,'!'],['Abonnés confirmés',state.stats.subscribers,'＋']].map(([label,value,icon])=>`<article class="stat-card"><span>${icon}</span><small>${label}</small><strong>${value}</strong></article>`).join('')}</div><div class="dashboard-columns"><section class="data-panel"><div class="panel-heading"><div><h2>Demandes récentes</h2><p>Les nouvelles demandes sont enregistrées dans la base du site.</p></div><button data-open-resource="inquiries">Voir toutes →</button></div>${table(state.dashboard.recent||[],'inquiries',true)}</section><section class="data-panel"><div class="panel-heading"><div><h2>Activité récente</h2><p>Modifications réalisées dans l’administration.</p></div></div>${activityList(state.dashboard.activities||[])}</section></div><div class="admin-config-note"><strong>Configuration externe</strong><span>Les notifications par e-mail et la newsletter nécessitent une clé Resend, un expéditeur vérifié et une adresse de notification dans l’environnement du serveur.</span></div></section></div>`;bindAdminNavigation(); }
  catch(error){root.innerHTML=`<div class="admin-error"><h2>Impossible de charger l’administration</h2><p>${esc(error.message)}</p><button class="admin-primary" onclick="location.reload()">Réessayer</button></div>`;}
}
function activityList(items) {
  return items.length ? `<ul class="activity-list">${items.map((item)=>`<li><span class="activity-dot"></span><div><strong>${esc(item.action)} · ${esc(item.resource)}</strong><small>${esc(item.actor)} · ${esc(item.created_at)}</small></div></li>`).join('')}</ul>` : '<div class="admin-empty">Aucune activité enregistrée.</div>';
}
function labelValue(resource,item) {
  if (resource==='vehicles') return `<strong>${esc(item.brand)} ${esc(item.model)}</strong><small>${esc(item.category)} ${item.year?`· ${item.year}`:''}</small>`;
  if (resource==='parts') return `<strong>${esc(item.name)}</strong><small>${esc(item.brand)} ${esc(item.reference)}</small>`;
  if (resource==='certifications') return `<strong>${esc(item.name)}</strong><small>${esc(item.issuer)}</small>`;
  if (resource==='testimonials') return `<strong>${esc(item.client_name)}</strong><small>${esc(String(item.quote||'').slice(0,100))}</small>`;
  if (resource==='faqs') return `<strong>${esc(item.question)}</strong><small>${esc(item.category)}</small>`;
  if (resource==='inquiries') return `<strong>${esc(item.reference)} · ${esc(item.name)}</strong><small>${esc(item.email)} · ${esc(item.phone)} · ${esc(item.country)}${item.city?` / ${esc(item.city)}`:''} · ${esc(item.type)}${item.brand||item.model?` · ${esc(`${item.brand} ${item.model}`)}`:''}${item.budget?` · ${esc(item.budget)}`:''}${item.details?` · ${esc(item.details)}`:''}</small>`;
  return `<strong>${esc(item.email)}</strong><small>${esc(item.created_at)}</small>`;
}
const statusLabels={available:'Disponible',reserved:'Réservé',sold:'Vendu',new:'Nouvelle',processing:'En cours',quoted:'Devis envoyé',waiting:'En attente',closed:'Clôturée',pending:'En attente',confirmed:'Confirmée',unsubscribed:'Désinscrite'};
function table(items,resource,compact=false) {
  const serverPaged=!compact&&['vehicles','parts'].includes(resource);
  if (!items.length&&!serverPaged) return '<div class="admin-empty">Aucun élément enregistré pour le moment.</div>';
  const query=compact||serverPaged?'':state.search.trim().toLocaleLowerCase('fr');
  const filtered=query?items.filter((item)=>`${item.brand||''} ${item.model||''} ${item.name||''} ${item.reference||''} ${item.category||''} ${item.slug||''} ${item.email||''} ${item.client_name||''} ${item.country||''} ${item.question||''}`.toLocaleLowerCase('fr').includes(query)):items;
  const pageSize=50,pages=Math.max(1,Math.ceil(filtered.length/pageSize));
  if(!compact&&!serverPaged)state.page=Math.min(Math.max(1,state.page),pages);
  const page=compact?1:state.page,visible=compact||serverPaged?filtered:filtered.slice((page-1)*pageSize,page*pageSize);
  const toolbar=compact?'':`<form class="admin-table-toolbar" data-table-filter><label>Rechercher dans ${esc(resources[resource]?.label||'les éléments')}<input type="search" name="query" value="${esc(state.search)}" placeholder="Marque, modèle, référence…"></label><button type="submit">Rechercher</button>${state.search?'<button type="button" data-clear-search>Effacer</button>':''}</form>`;
  const resultTotal=serverPaged?state.total:filtered.length,resultPages=serverPaged?state.pages:pages;
  const pager=!compact&&resultTotal>pageSize?`<div class="admin-table-pager"><span>${(page-1)*pageSize+1}–${Math.min(page*pageSize,resultTotal)} sur ${resultTotal.toLocaleString('fr-FR')}</span><button type="button" data-page="${page-1}" ${page<=1?'disabled':''}>Précédent</button><span>Page ${page} / ${resultPages}</span><button type="button" data-page="${page+1}" ${page>=resultPages?'disabled':''}>Suivante</button></div>`:'';
  const rows=visible.map((item)=>`<tr><td>${labelValue(resource,item)}</td><td><span class="status-pill status-${esc(item.status|| (item.published?'published':'draft'))}">${esc(statusLabels[item.status] || (item.published?'Publié':'Brouillon'))}</span></td><td>${esc(item.created_at||'—')}</td>${compact?'':`<td class="row-actions"><button data-edit="${resource}" data-id="${item.id}">Modifier</button><button class="danger-link" data-delete="${resource}" data-id="${item.id}">Supprimer</button></td>`}</tr>`).join('');
  return `${toolbar}${visible.length?`<div class="table-scroll"><table class="admin-table"><thead><tr><th>${resource==='inquiries'?'Référence / Client':resource==='subscribers'?'Adresse e-mail':'Élément'}</th><th>Statut</th><th>Date</th>${compact?'':'<th>Actions</th>'}</tr></thead><tbody>${rows}</tbody></table></div>`:`<div class="admin-empty">Aucun résultat correspondant à cette recherche.</div>`}${pager}`;
}
function bindResourceTable(resource) {
  const draw=()=>{
    if(['vehicles','parts'].includes(resource)){void openResource(resource,{reset:false});return;}
    const panel=$('.resource-panel');if(panel){panel.innerHTML=table(state.rows,resource);bindResourceTable(resource);}
  };
  $$('[data-edit]').forEach((button)=>button.addEventListener('click',()=>editRecord(resource,Number(button.dataset.id))));
  $$('[data-delete]').forEach((button)=>button.addEventListener('click',()=>deleteRecord(resource,Number(button.dataset.id))));
  $$('[data-page]').forEach((button)=>button.addEventListener('click',()=>{state.page=Number(button.dataset.page);draw();}));
  $('[data-table-filter]')?.addEventListener('submit',(event)=>{event.preventDefault();state.search=event.currentTarget.elements.query.value;state.page=1;draw();});
  $('[data-clear-search]')?.addEventListener('click',()=>{state.search='';state.page=1;draw();});
}
function bindAdminNavigation() {
  $$('.admin-tab,[data-open-resource]').forEach((button)=>button.addEventListener('click',()=>openResource(button.dataset.tab||button.dataset.openResource)));
  $('#admin-header-actions .admin-logout')?.addEventListener('click',logout);
}
async function openResource(resource,{reset=true}={}) {
  if(resource==='dashboard'){state.tab='dashboard';await renderDashboard();return;}
  state.tab=resource;state.editing=null;if(reset){state.page=1;state.search='';}state.total=0;state.pages=1;setHeader();
  const root=$('#admin-app');root.innerHTML='<div class="admin-loading">Chargement…</div>';
  try {
    if(resource==='dashboard')state.rows=[];
    else if(['vehicles','parts'].includes(resource)){
      const params=new URLSearchParams({page:String(state.page),limit:'50',query:state.search});
      const result=await request(`/api/admin/${resource}?${params}`);state.rows=result.items;state.total=result.total;state.pages=result.pages;state.page=result.page;
    }else state.rows=await request(`/api/admin/${resource}`);
    root.innerHTML=`<div class="admin-layout">${sidebar()}<section class="admin-main"><div class="admin-title-row"><div><div class="admin-eyebrow">GESTION DU SITE</div><h1>${esc(resources[resource]?.label||'Administration')}</h1><p>${esc(helpText(resource))}</p></div>${resource==='settings'?'':`<button class="admin-primary admin-primary-small" data-new="${resource}">Ajouter <span>＋</span></button>`}</div>${resource==='settings'?renderSettings(state.rows):`<div class="data-panel resource-panel">${table(state.rows,resource)}</div><div id="resource-editor"></div>`}</section></div>`;
    bindAdminNavigation();
    if(resource!=='settings')bindResourceTable(resource);
    $(`[data-new="${resource}"]`)?.addEventListener('click',()=>showEditor(resource,null));
    if(resource==='settings') bindSettings();
  } catch(error) { root.innerHTML=`<div class="admin-error"><h2>Impossible de charger les données</h2><p>${esc(error.message)}</p><button class="admin-primary" onclick="location.reload()">Réessayer</button></div>`; }
}
function helpText(resource) {
  return ({vehicles:'Ajoutez, modifiez et publiez les véhicules disponibles.',parts:'Gérez les références de pièces et leur publication.',certifications:'Publiez uniquement les documents officiels vérifiés.',testimonials:'Publiez des avis réels fournis par vos clients.',faqs:'Gérez les réponses visibles dans la FAQ publique.',inquiries:'Consultez et traitez les demandes reçues.',subscribers:'Gérez les inscriptions confirmées à la newsletter.',settings:'Coordonnées, présentation, images, réseaux sociaux et informations SEO.'})[resource]||'';
}
function renderSettings(rows) {
  const map=Object.fromEntries(rows.map((row)=>[row.key,row.value]));
  return `<section class="settings-grid">${Object.entries(settingLabels).map(([key,[label,type]])=>`<form class="setting-form" data-setting="${key}"><label>${esc(label)}${type==='textarea'?`<textarea name="value" rows="3">${esc(map[key]||'')}</textarea>`:type==='image'?`<input name="value" type="text" value="${esc(map[key]||'')}" placeholder="Téléverser une image optimisée ou coller un lien HTTPS"><input type="file" data-setting-image accept="image/png,image/jpeg,image/webp"><small>Image redimensionnée et convertie en WebP dans votre navigateur.</small>`:`<input name="value" type="${type}" value="${esc(map[key]||'')}" ${key==='whatsapp'?'inputmode="numeric"':''}>`}</label><button type="submit">Enregistrer</button><span class="setting-message" role="status"></span></form>`).join('')}</section><div class="admin-config-note"><strong>Remarques de mise en ligne</strong><span>Renseignez vos coordonnées et informations officielles. L’adresse canonique, les e-mails transactionnels, le domaine et les documents légaux nécessitent une configuration validée avant publication.</span></div>`;
}
function bindSettings() {
  $$('.setting-form [data-setting-image]').forEach((input)=>input.addEventListener('change',async()=>{
    const form=input.closest('.setting-form'),message=$('.setting-message',form),file=input.files?.[0];
    if(!file)return;
    message.textContent='Optimisation et téléversement…';
    try{form.elements.value.value=await uploadFile(file);message.textContent='Image prête. Enregistrez pour la publier.';message.className='setting-message is-success';}
    catch(error){message.textContent=error.message;message.className='setting-message is-error';}
  }));
  $$('.setting-form').forEach((form)=>form.addEventListener('submit',async(event)=>{
    event.preventDefault();const button=$('button',form),message=$('.setting-message',form);button.disabled=true;message.textContent='Enregistrement…';
    try { await request('/api/admin/settings',{method:'POST',body:JSON.stringify({key:form.dataset.setting,value:form.elements.value.value})});message.textContent='Enregistré';message.className='setting-message is-success'; }
    catch(error){message.textContent=error.message;message.className='setting-message is-error';}
    finally{button.disabled=false;}
  }));
}
function editRecord(resource,id) {
  state.editing=state.rows.find((row)=>Number(row.id)===id)||null;
  showEditor(resource,state.editing);
}
function fieldControl([key,label,type,required],value) {
  const val=value??'';
  if(type==='textarea')return `<label class="field-wide">${esc(label)}<textarea name="${key}" rows="4" ${required?'required':''}>${esc(val)}</textarea></label>`;
  if(type==='checkbox')return `<label class="admin-checkbox"><input name="${key}" type="checkbox" ${val?'checked':''}><span>${esc(label)}</span></label>`;
  if(type.startsWith('select:')){const options=type.slice(7).split('|').map((item)=>item.split(':'));return `<label>${esc(label)}<select name="${key}">${options.map(([code,text])=>`<option value="${esc(code)}" ${String(val||options[0][0])===code?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;}
  if(type==='upload:image')return `<label>${esc(label)}<input name="${key}" value="${esc(val)}" placeholder="/uploads/… ou URL HTTPS"><input type="file" data-upload-for="${key}" accept="image/png,image/jpeg,image/webp"><small>PNG, JPEG ou WebP, maximum 8 Mo.</small></label>`;
  if(type==='upload:document')return `<label>${esc(label)}<input name="${key}" value="${esc(val)}" placeholder="/uploads/…"><input type="file" data-upload-for="${key}" accept="application/pdf,image/png,image/jpeg,image/webp"><small>PDF, PNG, JPEG ou WebP.</small></label>`;
  if(type==='gallery')return `<label class="field-wide">${esc(label)}<textarea name="${key}" rows="3">${esc(Array.isArray(val)?val.join('\n'):safeParseArray(val).join('\n'))}</textarea><input type="file" data-upload-for="${key}" accept="image/png,image/jpeg,image/webp" multiple><small>Ajoutez des liens ou sélectionnez plusieurs images.</small></label>`;
  return `<label>${esc(label)}<input name="${key}" type="${type}" value="${esc(val)}" ${required?'required':''} ${type==='number'?'step="any"':''}></label>`;
}
function safeParseArray(value){try{return JSON.parse(value||'[]')}catch{return[]}}
function showEditor(resource,item) {
  const editor=$('#resource-editor');
  if(['inquiries','subscribers'].includes(resource)&&!item)return;
  const meta=resources[resource];
  editor.innerHTML=`<section class="editor-panel"><div class="panel-heading"><div><h2>${item?'Modifier':'Ajouter'} · ${esc(meta.label.replace(/s$/,''))}</h2><p>Les modifications sont enregistrées dans la base du site.</p></div><button type="button" class="editor-close" aria-label="Fermer">×</button></div><form class="editor-form" id="editor-form" data-resource="${resource}" data-id="${item?.id||''}">${meta.fields.map((field)=>fieldControl(field,item?.[field[0]])).join('')}<div class="editor-actions"><button class="admin-primary" type="submit">Enregistrer</button><span class="admin-message" role="status"></span></div></form></section>`;
  $('.editor-close',editor).addEventListener('click',()=>{editor.innerHTML='';});
  $('#editor-form').addEventListener('submit',saveRecord);
  editor.scrollIntoView({behavior:'smooth',block:'start'});
}
async function optimizeImage(file) {
  if (!file.type.startsWith('image/')) return file;
  let bitmap;
  try { bitmap=await createImageBitmap(file); } catch { throw new Error('Impossible de décoder cette image.'); }
  const scale=Math.min(1,1920/bitmap.width,1440/bitmap.height);
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d',{alpha:false});
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const blob=await new Promise((resolve)=>canvas.toBlob(resolve,'image/webp',0.82));
  if (!blob) throw new Error('La conversion WebP a échoué dans ce navigateur.');
  return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'});
}
async function uploadFile(file) {
  if(file.size>20*1024*1024)throw new Error('La taille maximale par fichier source est de 20 Mo.');
  const optimized=await optimizeImage(file);
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Impossible de lire ce fichier.'));reader.readAsDataURL(optimized);});
  const result=await request('/api/admin/upload',{method:'POST',body:JSON.stringify({data})});
  return result.url;
}
async function saveRecord(event) {
  event.preventDefault();const form=event.currentTarget,resource=form.dataset.resource,id=form.dataset.id,button=$('[type="submit"]',form),message=$('.admin-message',form);button.disabled=true;message.textContent='Enregistrement…';
  try {
    const data=Object.fromEntries(new FormData(form).entries());
    for(const field of ['published','featured','available']){const input=form.elements[field];if(input?.type==='checkbox')data[field]=input.checked;}
    if(resource==='vehicles'||resource==='parts'){
      const price=form.elements.price?.value;data.price=price===''?null:Number(price);
      if(form.elements.year)data.year=form.elements.year.value===''?null:Number(form.elements.year.value);
      if(form.elements.mileage)data.mileage=form.elements.mileage.value===''?null:Number(form.elements.mileage.value);
      if(form.elements.gallery)data.gallery=form.elements.gallery.value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean);
    }
    for(const input of $$('[data-upload-for]',form)){
      const key=input.dataset.uploadFor;
      for(const file of input.files){const uploaded=await uploadFile(file);if(key==='gallery')data.gallery=[...(data.gallery||[]),uploaded];else data[key]=uploaded;}
    }
    const endpoint=`/api/admin/${resource}${id?`/${id}`:''}`;
    await request(endpoint,{method:id?'PUT':'POST',body:JSON.stringify(data)});
    await openResource(resource);
  } catch(error){message.textContent=error.message;message.className='admin-message is-error';button.disabled=false;}
}
async function deleteRecord(resource,id) {
  if(!window.confirm('Supprimer définitivement cet élément ?'))return;
  try{await request(`/api/admin/${resource}/${id}`,{method:'DELETE'});await openResource(resource);}
  catch(error){window.alert(error.message);}
}

async function start() {
  setHeader();
  try {
    const session=await request('/api/admin/session');state.email=session.email;state.csrf=session.csrf;await renderDashboard();
  } catch {
    try{const bootstrap=await request('/api/admin/bootstrap');renderLogin(!bootstrap.hasAdmin,bootstrap.setupEnabled);}
    catch(error){$('#admin-app').innerHTML=`<div class="admin-error"><h2>Administration indisponible</h2><p>${esc(error.message)}</p></div>`;}
  }
}
start();

