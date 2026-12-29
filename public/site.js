const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char]));
const readJsonElement = (id) => {
  const node = document.getElementById(id);
  try { return node ? JSON.parse(node.textContent) : []; } catch { return []; }
};
const formatPrice = (item) => item.price == null || item.price === '' ? 'Prix sur demande' : `${new Intl.NumberFormat('fr-FR').format(Number(item.price))} ${esc(item.currency || '')}`.trim();
const mediaMarkup = (url, alt) => url ? `<img loading="lazy" src="${esc(url)}" alt="${esc(alt)}">` : '<span class="empty-image">Photo à ajouter</span>';

document.querySelector('.nav-toggle')?.addEventListener('click', (event) => {
  const button = event.currentTarget;
  const open = button.getAttribute('aria-expanded') === 'true';
  button.setAttribute('aria-expanded', String(!open));
  button.setAttribute('aria-label', open ? 'Ouvrir le menu' : 'Fermer le menu');
  document.querySelector('.public-nav')?.classList.toggle('is-open', !open);
});
document.querySelectorAll('.public-nav a').forEach((link) => link.addEventListener('click', () => {
  document.querySelector('.public-nav')?.classList.remove('is-open');
  document.querySelector('.nav-toggle')?.setAttribute('aria-expanded','false');
  document.querySelector('.nav-toggle')?.setAttribute('aria-label','Ouvrir le menu');
}));

const homeSearchTabs = [...document.querySelectorAll('[data-home-search-tab]')];
const homeSearchForms = [...document.querySelectorAll('[data-home-search]')];
for (const tab of homeSearchTabs) tab.addEventListener('click', () => {
  const mode=tab.dataset.homeSearchTab;
  for (const item of homeSearchTabs) item.setAttribute('aria-selected',String(item===tab));
  for (const form of homeSearchForms) {
    const active=form.dataset.homeSearch===mode;
    form.hidden=!active;
    form.classList.toggle('is-active',active);
  }
});

const quoteForms = [...document.querySelectorAll('[data-quote]')];
for (const form of quoteForms) {
  const start = form.elements.formStartedAt;
  if (start) start.value = String(Date.now());
  const toggleFields = () => {
    const isPart = form.elements.type?.value === 'part';
    form.querySelectorAll('[data-part-field]').forEach((field) => { field.hidden = !isPart; });
    form.querySelectorAll('[data-vehicle-field]').forEach((field) => { field.hidden = isPart || form.elements.type?.value === 'logistics'; });
  };
  form.elements.type?.addEventListener('change', toggleFields);
  toggleFields();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    const message = form.querySelector('.form-message');
    const fields = Object.fromEntries(new FormData(form).entries());
    const partReference = fields.partReference || '';
    if (partReference) fields.details = [fields.details, `Pièce recherchée : ${partReference}`].filter(Boolean).join('\n');
    fields.consent = form.elements.consent.checked;
    fields.formStartedAt = Number(fields.formStartedAt);
    delete fields.partReference;
    submit.disabled = true;
    message.textContent = 'Enregistrement de votre demande…';
    message.className = 'form-message is-pending';
    try {
      const response = await fetch('/api/public/quotes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'La demande n’a pas pu être enregistrée.');
      message.textContent = `${result.message} Référence : ${result.reference}`;
      message.className = 'form-message is-success';
      form.reset();
      if (start) start.value = String(Date.now());
      toggleFields();
    } catch (error) {
      message.textContent = error.message;
      message.className = 'form-message is-error';
    } finally { submit.disabled = false; }
  });
}

document.querySelectorAll('[data-newsletter]').forEach((form) => form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('[type="submit"]');
  const status = form.querySelector('.form-message');
  button.disabled = true;
  status.textContent = 'Envoi de la demande d’inscription…';
  status.className = 'form-message is-pending';
  try {
    const response = await fetch('/api/public/newsletter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:form.elements.email.value,consent:form.elements.consent.checked})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'L’inscription n’a pas pu être effectuée.');
    status.textContent = result.message;
    status.className = 'form-message is-success';
    form.reset();
  } catch (error) {
    status.textContent = error.message;
    status.className = 'form-message is-error';
  } finally { button.disabled = false; }
}));

function vehicleMarkup(item) {
  const specs = [item.year,item.mileage != null && item.mileage !== '' ? `${new Intl.NumberFormat('fr-FR').format(item.mileage)} km` : '',item.fuel,item.transmission].filter(Boolean);
  return `<article class="stock-card" data-vehicle-slug="${esc(item.slug)}"><a class="stock-image" href="/vehicules/${encodeURIComponent(item.slug)}">${mediaMarkup(item.image,`${item.brand} ${item.model}`)}<span class="stock-badge">${esc(item.category)}</span>${item.status !== 'available' ? `<span class="stock-status">${item.status === 'sold' ? 'Vendu' : 'Réservé'}</span>` : ''}</a><div class="stock-copy"><div class="stock-make">${esc(item.brand)}</div><h3><a href="/vehicules/${encodeURIComponent(item.slug)}">${esc(item.model)}</a></h3><div class="stock-specs">${specs.length ? specs.map((spec) => `<span>${esc(spec)}</span>`).join('') : '<span>Caractéristiques à confirmer</span>'}</div><div class="stock-bottom"><strong>${formatPrice(item)}</strong><a href="/vehicules/${encodeURIComponent(item.slug)}">Voir les détails <span>↗</span></a></div><button class="card-favorite" type="button" data-favorite="${esc(item.slug)}" aria-label="Ajouter ${esc(item.brand)} ${esc(item.model)} aux favoris">♡</button></div></article>`;
}

const catalogData = readJsonElement('catalog-data');
const catalogForm = document.getElementById('catalog-filters');
const catalogGrid = document.getElementById('catalog-grid');
if (catalogForm && catalogGrid) {
  const favoritesButton = document.getElementById('favorites-only');
  const loadMoreButton = document.getElementById('load-more-vehicles');
  let catalogLimit = 12;
  const getFavorites = () => { try { return new Set(JSON.parse(localStorage.getItem('fl-favorites') || '[]')); } catch { return new Set(); } };
  const params = new URLSearchParams(location.search);
  for (const key of ['q','brand','model','category','yearMin','yearMax','priceMin','priceMax','mileageMax','fuel','transmission','condition','origin','sort','pricedOnly']) {
    const control = catalogForm.elements[key];
    if (control && params.has(key)) control.type==='checkbox' ? control.checked=['1','true'].includes(params.get(key)) : control.value=params.get(key);
  }
  if (catalogForm.elements.category && params.has('categorie')) catalogForm.elements.category.value = params.get('categorie');
  const update = () => {
    const values = Object.fromEntries(new FormData(catalogForm).entries());
    let matches = catalogData.filter((item) => {
      const search = `${item.brand} ${item.model} ${item.description}`.toLowerCase();
      return (!values.q || search.includes(values.q.toLowerCase())) && (!values.brand || item.brand.toLowerCase().includes(values.brand.toLowerCase())) && (!values.model || item.model.toLowerCase().includes(values.model.toLowerCase())) && (!values.category || item.category.toLowerCase().includes(values.category.toLowerCase())) && (!values.yearMin || (item.year != null && Number(item.year) >= Number(values.yearMin))) && (!values.yearMax || (item.year != null && Number(item.year) <= Number(values.yearMax))) && (!values.priceMin || (item.price != null && Number(item.price) >= Number(values.priceMin))) && (!values.priceMax || (item.price != null && Number(item.price) <= Number(values.priceMax))) && (!values.mileageMax || (item.mileage != null && Number(item.mileage) <= Number(values.mileageMax))) && (!values.pricedOnly || item.price != null) && (!values.fuel || item.fuel.toLowerCase().includes(values.fuel.toLowerCase())) && (!values.transmission || item.transmission.toLowerCase().includes(values.transmission.toLowerCase())) && (!values.condition || item.condition.toLowerCase().includes(values.condition.toLowerCase())) && (!values.origin || item.origin_country.toLowerCase().includes(values.origin.toLowerCase()));
    });
    if (favoritesButton?.getAttribute('aria-pressed') === 'true') { const favorites = getFavorites(); matches = matches.filter((item) => favorites.has(item.slug)); }
    if (values.sort === 'price-asc') matches.sort((a,b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    else if (values.sort === 'price-desc') matches.sort((a,b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    else if (values.sort === 'year-desc') matches.sort((a,b) => (b.year || 0) - (a.year || 0));
    else matches.sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id)-Number(a.id));
    const total=matches.length;
    const visible=matches.slice(0,catalogLimit);
    catalogGrid.innerHTML = total ? visible.map(vehicleMarkup).join('') : '<div class="empty-state"><span class="empty-icon">⌕</span><h3>Aucun résultat</h3><p>Modifiez vos filtres ou envoyez-nous votre recherche.</p><a class="button button-dark" href="/devis">Demander une recherche <span>↗</span></a></div>';
    const count = document.getElementById('result-count');
    if (count) count.textContent = String(total);
    if(loadMoreButton)loadMoreButton.hidden=total<=visible.length;
    catalogGrid.querySelectorAll('[data-favorite]').forEach(updateFavoriteButton);
  };
  const syncCatalogUrl=()=>{const query=new URLSearchParams(new FormData(catalogForm));for(const [key,value] of query)if(!value.trim())query.delete(key);const suffix=query.toString();history.replaceState(null,'',`${location.pathname}${suffix?`?${suffix}`:''}`);};
  catalogForm.addEventListener('input',()=>{catalogLimit=12;update();syncCatalogUrl();});
  catalogForm.addEventListener('change',()=>{catalogLimit=12;update();syncCatalogUrl();});
  catalogForm.addEventListener('submit',(event)=>{event.preventDefault();catalogLimit=12;update();syncCatalogUrl();});
  catalogForm.addEventListener('reset',() => setTimeout(()=>{catalogLimit=12;update();syncCatalogUrl();},0));
  loadMoreButton?.addEventListener('click',()=>{catalogLimit+=12;update();});
  favoritesButton?.addEventListener('click',() => {
    favoritesButton.setAttribute('aria-pressed',String(favoritesButton.getAttribute('aria-pressed') !== 'true'));
    favoritesButton.textContent = favoritesButton.getAttribute('aria-pressed') === 'true' ? '♥ Mes favoris' : '♡ Mes favoris';
    update();
  });
  update();
}

function updateFavoriteButton(button) {
  const favorites = getFavoriteSet();
  const active = favorites.has(button.dataset.favorite);
  button.classList.toggle('is-favorite',active);
  button.textContent = active ? '♥' : '♡';
}
function getFavoriteSet() { try { return new Set(JSON.parse(localStorage.getItem('fl-favorites') || '[]')); } catch { return new Set(); } }
function toggleFavorite(slug) {
  const favorites = getFavoriteSet();
  if (favorites.has(slug)) favorites.delete(slug); else favorites.add(slug);
  localStorage.setItem('fl-favorites',JSON.stringify([...favorites]));
  document.querySelectorAll(`[data-favorite="${CSS.escape(slug)}"]`).forEach(updateFavoriteButton);
}
document.addEventListener('click',(event) => {
  const photo=event.target.closest('img[data-lightbox]');
  if(photo){
    const dialog=document.createElement('dialog');dialog.className='photo-lightbox';
    const image=document.createElement('img');image.src=photo.currentSrc||photo.src;image.alt=photo.alt;
    const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Fermer la photo');
    close.addEventListener('click',()=>dialog.close());dialog.append(image,close);dialog.addEventListener('click',(click)=>{if(click.target===dialog)dialog.close();});
    dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();close.focus();return;
  }
  const favorite = event.target.closest('[data-favorite]');
  if (favorite) { toggleFavorite(favorite.dataset.favorite); return; }
  const thumb = event.target.closest('[data-photo]');
  if (thumb) { const main = document.getElementById('gallery-main'); if (main) main.src = thumb.dataset.photo; return; }
  const share = event.target.closest('[data-share]');
  if (share) {
    const message = document.querySelector('.share-message');
    const data = { title:document.title,url:location.href };
    if (navigator.share) navigator.share(data).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(() => { if (message) message.textContent = 'Lien copié dans le presse-papiers.'; }).catch(() => {});
    else if (message) message.textContent = location.href;
  }
});
document.addEventListener('keydown',(event)=>{
  if(event.target.matches('img[data-lightbox]')&&(event.key==='Enter'||event.key===' ')){event.preventDefault();event.target.click();}
});

const partData = readJsonElement('parts-data');
const partsSearch = document.getElementById('parts-search');
if (partsSearch) {
  const partsGrid=document.getElementById('parts-grid');
  const params=new URLSearchParams(location.search);
  for(const key of ['q','brand','model','priceMax','availableOnly']){
    const control=partsSearch.elements[key];
    if(control&&params.has(key))control.type==='checkbox'?control.checked=['1','true'].includes(params.get(key)):control.value=params.get(key);
  }
  const markup=(part)=>`<article class="stock-card part-card"><a class="stock-image" href="/pieces-detachees/${encodeURIComponent(part.slug)}">${mediaMarkup(part.image,part.name)}<span class="stock-badge">Pièce</span></a><div class="stock-copy"><div class="stock-make">${esc(part.brand||'Compatibilité à préciser')}${part.model?` · ${esc(part.model)}`:''}</div><h3><a href="/pieces-detachees/${encodeURIComponent(part.slug)}">${esc(part.name)}</a></h3><div class="stock-specs"><span>Réf. ${esc(part.reference||'sur demande')}</span><span>${part.available?'Disponibilité à confirmer':'Indisponible'}</span></div><div class="stock-bottom"><strong>${formatPrice(part)}</strong><a href="/pieces-detachees/${encodeURIComponent(part.slug)}">Voir la fiche <span aria-hidden="true">↗</span></a></div></div></article>`;
  const update=()=>{
    const values=Object.fromEntries(new FormData(partsSearch).entries());
    const matches=partData.filter((part)=>{
      const haystack=`${part.name} ${part.brand} ${part.model} ${part.reference}`.toLowerCase();
      return (!values.q||haystack.includes(values.q.toLowerCase()))&&(!values.brand||part.brand.toLowerCase().includes(values.brand.toLowerCase()))&&(!values.model||part.model.toLowerCase().includes(values.model.toLowerCase()))&&(!values.priceMax||(part.price!=null&&Number(part.price)<=Number(values.priceMax)))&&(!values.availableOnly||Boolean(part.available));
    });
    if(partsGrid)partsGrid.innerHTML=matches.length?matches.map(markup).join(''):'<div class="empty-state"><h3>Aucune référence ne correspond</h3><p>Élargissez les filtres ou transmettez-nous le code et le modèle du véhicule.</p><a class="button button-dark" href="/devis?type=part">Demander une recherche <span aria-hidden="true">↗</span></a></div>';
    const count=document.getElementById('parts-count');
    if(count)count.textContent=`${matches.length} référence(s)`;
  };
  const syncUrl=()=>{const query=new URLSearchParams(new FormData(partsSearch));for(const [key,value] of query)if(!value.trim())query.delete(key);const suffix=query.toString();history.replaceState(null,'',`${location.pathname}${suffix?`?${suffix}`:''}`);};
  partsSearch.addEventListener('input',()=>{update();syncUrl();});
  partsSearch.addEventListener('change',()=>{update();syncUrl();});
  partsSearch.addEventListener('submit',(event)=>{event.preventDefault();update();syncUrl();});
  partsSearch.addEventListener('reset',()=>setTimeout(()=>{update();syncUrl();},0));
  update();
}
