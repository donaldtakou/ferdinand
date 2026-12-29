import { createServer } from 'node:http';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, countAdmins, readSettings, publicSettings, recordActivity } from './db.mjs';
import { checkPassword, createSession, getSession, makePassword, purgeExpiredSessions, revokeSession, secureCompare, sha256 } from './security.mjs';
import { homePage, catalogPage, vehiclePage, trucksPage, partsPage, partDetailPage, servicesPage, aboutPage, certificationsPage, faqPage, quotePage, contactPage, legalPage, notFoundPage, adminPage, layout, countryPage, countryRoutes } from './pages.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const configuredPath = (value, fallback) => resolve(ROOT, value || fallback);
const UPLOAD_DIR = configuredPath(process.env.UPLOAD_DIR, 'uploads');
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ORIGIN = process.env.SITE_URL || `http://localhost:${PORT}`;
let siteUrl;
try {
  const parsed = new URL(ORIGIN);
  if (!['http:', 'https:'].includes(parsed.protocol) || (IS_PROD && parsed.protocol !== 'https:')) throw new Error('SITE_URL must use HTTPS in production.');
  siteUrl = parsed.origin;
} catch (error) {
  throw new Error(`Invalid SITE_URL: ${error.message}`);
}
if (IS_PROD && countAdmins() === 0 && (!process.env.ADMIN_SETUP_KEY || process.env.ADMIN_SETUP_KEY.length < 32)) throw new Error('Set a unique ADMIN_SETUP_KEY of at least 32 characters before creating the first administrator.');
mkdirSync(UPLOAD_DIR, { recursive: true });

const publicDir = join(ROOT, 'public');
const referenceDir = join(ROOT, 'public-site');
const referenceVehicleSeed = JSON.parse(readFileSync(join(ROOT, 'seed', 'vehicles.json'), 'utf8'));
const referencePartSeed = JSON.parse(readFileSync(join(ROOT, 'seed', 'parts.json'), 'utf8'));
const rateBuckets = new Map();
const MIME_TYPES = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.pdf':'application/pdf' };
const PUBLIC_RESOURCES = {
  vehicles: { table:'vehicles', sort:'created_at DESC, id DESC', fields:['id','slug','brand','model','year','category','mileage','fuel','transmission','engine','color','condition','origin_country','price','currency','description','image','gallery','status','published','featured','created_at','updated_at'] },
  parts: { table:'parts', sort:'created_at DESC, id DESC', fields:['id','slug','name','brand','model','reference','description','price','currency','available','image','published','created_at','updated_at'] },
  certifications: { table:'certifications', sort:'created_at DESC, id DESC', fields:['id','name','issuer','reference','issued_at','expires_at','description','file','published','created_at'] },
  testimonials: { table:'testimonials', sort:'created_at DESC, id DESC', fields:['id','client_name','country','quote','published','created_at'] },
  faqs: { table:'faqs', sort:'sort_order ASC, created_at DESC', fields:['id','category','question','answer','sort_order','published','created_at'] },
  inquiries: { table:'inquiries', sort:'created_at DESC, id DESC', fields:['id','reference','name','country','city','email','phone','type','brand','model','budget','year_wanted','details','status','created_at'] },
  subscribers: { table:'subscribers', sort:'created_at DESC, id DESC', fields:['id','email','status','created_at','confirmed_at'] }
};
const ADMIN_FIELDS = {
  vehicles: new Set(['slug','brand','model','year','category','mileage','fuel','transmission','engine','color','condition','origin_country','price','currency','description','image','gallery','status','published','featured']),
  parts: new Set(['slug','name','brand','model','reference','description','price','currency','available','image','published']),
  certifications: new Set(['name','issuer','reference','issued_at','expires_at','description','file','published']),
  testimonials: new Set(['client_name','country','quote','published']),
  faqs: new Set(['category','question','answer','sort_order','published']),
  settings: new Set(['companyName','tagline','description','email','phone','whatsapp','address','openingHours','socialFacebook','socialLinkedin','logo','heroImage','companyPhoto','partnerPhoto','about','history','mission','vision','values','siteTitle','siteDescription','registrationNumber','legalRepresentative','registeredAddress','hostName','hostAddress','privacyContact','retentionPeriod','paymentTerms','shippingTerms','governingLaw']),
  inquiries: new Set(['status']),
  subscribers: new Set(['status'])
};

function escapeHtml(value = '') { return String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function json(res, status, value, headers = {}) { const body = JSON.stringify(value); res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store', ...headers }); res.end(body); }
function html(res, page) { const body=String(page.body||'').replace(/<script\b/gi,`<script nonce="${res.cspNonce}"`); res.writeHead(page.status || 200, { 'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache' }); res.end(body); }
function text(res, status, value, type = 'text/plain; charset=utf-8', headers = {}) { res.writeHead(status, { 'Content-Type':type,'Cache-Control':'no-cache', ...headers }); res.end(value); }
function noStore(res) { res.setHeader('Cache-Control','no-store'); }
function setSecurityHeaders(req, res) {
  res.cspNonce=randomBytes(18).toString('base64');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',`default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'nonce-${res.cspNonce}'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'self'`);
  if (IS_PROD && (req.socket.encrypted || (process.env.TRUST_PROXY === 'true' && req.headers['x-forwarded-proto'] === 'https'))) res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
}
function cookies(req) {
  const result = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) {
      const key=part.slice(0,index).trim();
      try { result[key]=decodeURIComponent(part.slice(index+1).trim()); } catch { result[key]=''; }
    }
  }
  return result;
}
function cookieHeader(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${IS_PROD ? '; Secure' : ''}`;
}
function clearCookie(name) { return `${name}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${IS_PROD ? '; Secure' : ''}`; }
function requestIp(req) { return process.env.TRUST_PROXY === 'true' ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : req.socket.remoteAddress || 'unknown'; }
function allowRate(key, limit, windowMs) {
  const now = Date.now();
  const active = (rateBuckets.get(key) || []).filter((stamp) => stamp > now - windowMs);
  if (active.length >= limit) { rateBuckets.set(key, active); return false; }
  active.push(now); rateBuckets.set(key, active);
  if (rateBuckets.size > 10000) for (const [oldKey, stamps] of rateBuckets) if (!stamps.some((stamp) => stamp > now - windowMs)) rateBuckets.delete(oldKey);
  return true;
}
async function readBody(req, limit = 64 * 1024) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > limit) throw Object.assign(new Error('Request body is too large.'), { status:413 }); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
async function readJson(req, limit) {
  const type = String(req.headers['content-type'] || '');
  if (!type.toLowerCase().includes('application/json')) throw Object.assign(new Error('Expected application/json.'), { status:415 });
  try { return JSON.parse((await readBody(req, limit)).toString('utf8')); }
  catch (error) { if (error.status) throw error; throw Object.assign(new Error('Invalid JSON.'), { status:400 }); }
}
function required(value, label, max = 300) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw Object.assign(new Error(`${label} is required (maximum ${max} characters).`), { status:400 });
  return value.trim();
}
function optional(value, max = 4000) { return typeof value === 'string' ? value.trim().slice(0,max) : ''; }
function mediaReference(value, label = 'Image', allowPdf = false) {
  const media = optional(value, 500);
  if (!media) return '';
  const local = new RegExp(`^/uploads/[A-Za-z0-9_-]+\\.(?:png|jpe?g|webp${allowPdf ? '|pdf' : ''})$`, 'i');
  if (local.test(media)) return media;
  try {
    const url = new URL(media);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {}
  throw Object.assign(new Error(`${label} doit être un fichier téléversé ou une URL HTTPS valide.`), { status:400 });
}
function toBool(value) { return value === true || value === 1 || value === '1' || value === 'true'; }
function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254; }
function slugify(value) { return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120) || randomUUID().slice(0,8); }
function requestOrigin(req) {
  if (process.env.TRUST_PROXY === 'true' && req.headers['x-forwarded-proto']) return `${req.headers['x-forwarded-proto']}://${req.headers.host}`;
  return `${req.socket.encrypted ? 'https' : 'http'}://${req.headers.host}`;
}
function validSameOrigin(req) {
  const origin = req.headers.origin;
  return !origin || origin === requestOrigin(req) || origin === siteUrl;
}
function authenticate(req) {
  const token = cookies(req).fl_session;
  const session = getSession(token);
  return session ? { ...session, token } : null;
}
function requireAdmin(req, res, csrf = true) {
  const session = authenticate(req);
  if (!session) { json(res,401,{ error:'Authentification requise.' }); return null; }
  if (csrf && (!validSameOrigin(req) || !secureCompare(req.headers['x-csrf-token'],session.csrf_token))) { json(res,403,{ error:'Jeton de sécurité invalide.' }); return null; }
  return session;
}
function listPublicVehicles() { return db.prepare("SELECT * FROM vehicles WHERE published=1 ORDER BY featured DESC, created_at DESC, id DESC").all(); }
function listPublicParts() { return db.prepare('SELECT * FROM parts WHERE published=1 ORDER BY created_at DESC,id DESC').all(); }
function listPublic(resource) {
  const config = PUBLIC_RESOURCES[resource];
  if (!config || !['vehicles','parts','certifications','testimonials','faqs'].includes(resource)) return [];
  return db.prepare(`SELECT ${config.fields.join(',')} FROM ${config.table} WHERE published=1 ORDER BY ${config.sort}`).all();
}
function loadLandingData() {
  return {
    vehicles: listPublicVehicles().slice(0,6),
    parts: listPublicParts().slice(0,4),
    vehicleCount: Number(db.prepare('SELECT COUNT(*) AS count FROM vehicles WHERE published=1').get().count || 0),
    partCount: Number(db.prepare('SELECT COUNT(*) AS count FROM parts WHERE published=1').get().count || 0),
    certifications: listPublic('certifications'),
    testimonials: listPublic('testimonials'),
    faqs: listPublic('faqs').slice(0,8),
    settings: publicSettings(), siteUrl,
    newsletterEnabled: Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM)
  };
}
function summarizeDb() {
  const vehicles = db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='available' THEN 1 ELSE 0 END) AS available, SUM(CASE WHEN status='sold' THEN 1 ELSE 0 END) AS sold FROM vehicles").get();
  return {
    vehicles: Number(vehicles.total || 0), available: Number(vehicles.available || 0), sold: Number(vehicles.sold || 0),
    parts: Number(db.prepare('SELECT COUNT(*) AS count FROM parts').get().count || 0),
    inquiries: Number(db.prepare('SELECT COUNT(*) AS count FROM inquiries').get().count || 0),
    newInquiries: Number(db.prepare("SELECT COUNT(*) AS count FROM inquiries WHERE status='new'").get().count || 0),
    subscribers: Number(db.prepare("SELECT COUNT(*) AS count FROM subscribers WHERE status='confirmed'").get().count || 0)
  };
}

const REFERENCE_IMAGE_BASE = 'https://pub-6151c498d0a04547b9867d16c670bc10.r2.dev/';
function referenceImage(folder, image) {
  if (!image) return '';
  if (/^(?:https?:)?\/\//i.test(image) || image.startsWith('/')) return image;
  const relative = image.includes('/') ? image : `${folder || ''}/${image}`;
  return REFERENCE_IMAGE_BASE + relative.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}
function seedReferenceInventory() {
  if (process.env.NODE_ENV === 'test' || process.env.FERDINAND_SEED_REFERENCE === 'false') return;
  const totals = db.prepare('SELECT (SELECT COUNT(*) FROM vehicles) AS vehicles, (SELECT COUNT(*) FROM parts) AS parts').get();
  if (totals.vehicles || totals.parts) return;
  const vehicleInsert = db.prepare(`INSERT INTO vehicles(slug,brand,model,year,category,mileage,fuel,transmission,engine,color,condition,origin_country,price,currency,description,image,gallery,status,published,featured,source_data) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'available',1,?,?)`);
  const partInsert = db.prepare(`INSERT INTO parts(slug,name,brand,model,reference,description,price,currency,available,image,published,source_data) VALUES(?,?,?,?,?,?,?,?,1,?,1,?)`);
  const usedVehicleSlugs = new Set();
  const usedPartSlugs = new Set();
  const uniqueSlug = (value, used) => {
    const base = slugify(value) || 'article';
    let slug = base, suffix = 2;
    while (used.has(slug)) slug = `${base}-${suffix++}`;
    used.add(slug);
    return slug;
  };
  db.exec('BEGIN IMMEDIATE');
  try {
    referenceVehicleSeed.forEach((item, index) => {
      const photos = (Array.isArray(item.photos) ? item.photos : []).map((photo) => referenceImage(item.dossier, photo));
      const slug = uniqueSlug((item.dossier || `${item.marque}-${item.modele}-${item.ref}`).replaceAll('_', '-'), usedVehicleSlugs);
      const description = `${item.marque} ${item.nom === 'Autre' ? item.modele : item.nom}${item.annee ? `, année ${item.annee}` : ''}. Origine ${item.origine || 'à confirmer'}. Caractéristiques et disponibilité à confirmer auprès de Ferdinand Logistique.`;
      vehicleInsert.run(slug,item.marque,item.modele,item.annee || null,item.categorie || 'Autres véhicules',item.km ?? null,item.carburant || '',item.boite || '',item.motorisation || '',item.couleur || '',item.etat || 'Occasion',item.origine || '',item.prixFCFA || null,'FCFA',description,photos[0] || '',JSON.stringify(photos.slice(1)),index < 24 ? 1 : 0,JSON.stringify(item));
    });
    referencePartSeed.forEach((item) => {
      const photos = (Array.isArray(item.photos) ? item.photos : []).map((photo) => referenceImage(item.dossier, photo));
      const name = [item.type, item.marque, item.modele].filter(Boolean).join(' ');
      const slug = uniqueSlug(item.adresse || `${item.type}-${item.code}-${item.marque}-${item.modele}`, usedPartSlugs);
      const description = `${item.type}${item.code ? `, code ${item.code}` : ''}${item.annee ? `, véhicule de ${item.annee}` : ''}. Origine ${item.origine || 'à confirmer'}. Compatibilité et disponibilité à confirmer.`;
      partInsert.run(slug,name,item.marque || '',item.modele || '',item.code || item.ref,description,item.prixFCFA || null,'FCFA',photos[0] || '',JSON.stringify(item));
    });
    db.prepare("INSERT INTO settings(key,value) VALUES('companyName','Ferdinand Logistique Co., Ltd.'),('tagline','Véhicules, pièces automobiles et accompagnement logistique vers l’Afrique francophone'),('description','Recherche de véhicules et pièces automobiles, avec un accompagnement logistique adapté à votre destination.'),('phone','+33757751459'),('whatsapp','33757751459'),('socialFacebook','https://www.facebook.com/share/1dD1CCd6sx/?mibextid=wwXIfr') ON CONFLICT(key) DO NOTHING").run();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function sourceRows(resource) {
  if (resource === 'vehicles') {
    return listPublicVehicles().filter((row) => row.status === 'available').map((row) => {
      let original = {};
      try { original = JSON.parse(row.source_data || '{}'); } catch {}
      let gallery = [];
      try { gallery = JSON.parse(row.gallery || '[]'); } catch {}
      const originalPhotos=Array.isArray(original.photos)?original.photos:[];
      const originalUrls=originalPhotos.map((photo)=>referenceImage(original.dossier,photo));
      const unchangedGallery=gallery.length===Math.max(0,originalUrls.length-1)&&gallery.every((photo,index)=>photo===originalUrls[index+1]);
      const unchangedImages=unchangedGallery&&row.image===(originalUrls[0]||'');
      const photos=unchangedImages?originalPhotos:[row.image,...gallery].filter(Boolean);
      return {
        ...original, id:row.id, created_at:row.created_at, featured:Boolean(row.featured), ref:original.ref || `FL-${row.id}`, dossier:original.dossier || row.slug.replaceAll('-', '_'), urlSlug:row.slug,
        marque:row.brand, modele:row.model, nom:original.nom || 'Autre', annee:row.year, etat:row.condition || 'Occasion',
        prix:original.prix ?? null, km:row.mileage, places:original.places ?? null, boite:row.transmission,
        volant:original.volant || 'Gauche', cv:original.cv ?? null, carburant:row.fuel || original.carburant || '',
        motorisation:row.engine || original.motorisation || '', couleur:row.color || original.couleur || '',
        interieur:original.interieur || '', origine:row.origin_country || original.origine || '', categorie:row.category,
        prixFCFA:['FCFA','XOF'].includes(row.currency) ? row.price : null, photos, description:row.description
      };
    });
  }
  return listPublicParts().filter((row) => row.available).map((row) => {
    let original = {};
    try { original = JSON.parse(row.source_data || '{}'); } catch {}
    const originalPhotos=Array.isArray(original.photos)?original.photos:[];
    const originalFirst=originalPhotos.length?referenceImage(original.dossier,originalPhotos[0]):'';
    const photos=row.image===originalFirst?originalPhotos:[row.image,...originalPhotos.slice(1)].filter(Boolean);
    return {
      ...original, name:row.name, ref:original.ref || row.reference || `FL-P-${row.id}`, type:original.type || row.name || 'Pièce',
      code:original.code || row.reference, marque:row.brand, modele:row.model, annee:original.annee || null,
      etat:original.etat || 'Disponibilité à confirmer', origine:original.origine || '', prixFCFA:['FCFA','XOF'].includes(row.currency) ? row.price : null,
      dossier:original.dossier || '', adresse:row.slug, photos
    };
  });
}

function scriptJson(value) { return JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026'); }
function referenceConfigScript() {
  const settings = publicSettings();
  const overrides = {};
  if (settings.companyName) { overrides.nom = settings.companyName.replace(/\s+Co\.,?\s+Ltd\.?$/i,''); overrides.nomComplet = settings.companyName; overrides.logoTitre = overrides.nom; }
  if (settings.tagline) overrides.slogan = settings.tagline;
  if (settings.email) overrides.email = settings.email;
  if (settings.address) overrides.adresse = settings.address;
  if (settings.phone) overrides.phone = settings.phone;
  if (settings.whatsapp) { overrides.whatsapp = settings.whatsapp.replace(/\D/g,''); overrides.whatsappAffiche = settings.phone || `+${overrides.whatsapp}`; }
  if (settings.socialFacebook) overrides.facebook = settings.socialFacebook;
  if (settings.logo) overrides.logo = settings.logo;
  let source = readFileSync(join(referenceDir,'assets','js','config.js'),'utf8');
  return `${source}\nObject.assign(window.CONFIG.entreprise,${scriptJson(overrides)});`;
}

async function sendReferenceFile(req,res,path) {
  let relative;
  try { relative=decodeURIComponent(path.slice('/assets/'.length)); }
  catch { return text(res,404,'Not found'); }
  const file=resolve(referenceDir,'assets',relative);
  if (!file.startsWith(join(referenceDir,'assets')+sep)) return text(res,404,'Not found');
  try {
    const stat=await import('node:fs/promises').then(({stat})=>stat(file));
    if (!stat.isFile()) return text(res,404,'Not found');
    res.writeHead(200,{ 'Content-Type':MIME_TYPES[extname(file)] || 'application/octet-stream','Content-Length':stat.size,'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=3600' });
    if (req.method==='HEAD') return res.end();
    return createReadStream(file).pipe(res);
  } catch { return text(res,404,'Not found'); }
}

seedReferenceInventory();

async function sendMail({ to, subject, html: messageHtml, text: messageText }) {
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method:'POST', headers:{ Authorization:`Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type':'application/json' },
    body:JSON.stringify({ from:process.env.MAIL_FROM, to:Array.isArray(to) ? to : [to], subject, html:messageHtml, text:messageText }),
    signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}.`);
  return true;
}
async function notifyAdmin(subject, message) {
  if (!process.env.ADMIN_NOTIFICATION_EMAIL) return;
  try { await sendMail({ to:process.env.ADMIN_NOTIFICATION_EMAIL, subject, html:`<pre>${escapeHtml(message)}</pre>`, text:message }); }
  catch (error) { console.error('Admin email delivery failed:', error.message); }
}

function queryAllowedVehicles(url) {
  const all = listPublicVehicles();
  const q = (url.searchParams.get('q') || '').toLowerCase().trim();
  const model = (url.searchParams.get('model') || '').toLowerCase().trim();
  const brand = (url.searchParams.get('brand') || '').toLowerCase().trim();
  const category = (url.searchParams.get('category') || url.searchParams.get('categorie') || '').toLowerCase().trim();
  const fuel = (url.searchParams.get('fuel') || '').toLowerCase().trim();
  const transmission = (url.searchParams.get('transmission') || '').toLowerCase().trim();
  const condition = (url.searchParams.get('condition') || '').toLowerCase().trim();
  const origin = (url.searchParams.get('origin') || '').toLowerCase().trim();
  const yearMin = Number(url.searchParams.get('yearMin') || 0), yearMax = Number(url.searchParams.get('yearMax') || 9999);
  const priceMin = Number(url.searchParams.get('priceMin') || 0), priceMax = Number(url.searchParams.get('priceMax') || Number.MAX_SAFE_INTEGER);
  const mileageMax = Number(url.searchParams.get('mileageMax') || Number.MAX_SAFE_INTEGER);
  const hasYearFilter = Boolean(url.searchParams.get('yearMin')?.trim() || url.searchParams.get('yearMax')?.trim());
  const hasPriceFilter = Boolean(url.searchParams.get('priceMin')?.trim() || url.searchParams.get('priceMax')?.trim());
  const hasMileageFilter = Boolean(url.searchParams.get('mileageMax')?.trim());
  const pricedOnly = url.searchParams.get('pricedOnly') === '1' || url.searchParams.get('pricedOnly') === 'true';
  const result = all.filter((item) => {
    const words = `${item.brand} ${item.model} ${item.description}`.toLowerCase();
    return (!q || words.includes(q)) && (!model || item.model.toLowerCase().includes(model)) && (!brand || item.brand.toLowerCase().includes(brand)) && (!category || item.category.toLowerCase().includes(category) || category.includes(item.category.toLowerCase())) && (!fuel || item.fuel.toLowerCase().includes(fuel)) && (!transmission || item.transmission.toLowerCase().includes(transmission)) && (!condition || item.condition.toLowerCase().includes(condition)) && (!origin || item.origin_country.toLowerCase().includes(origin)) && (!hasYearFilter || (item.year !== null && item.year >= yearMin && item.year <= yearMax)) && (!hasPriceFilter || (item.price !== null && item.price >= priceMin && item.price <= priceMax)) && (!hasMileageFilter || (item.mileage !== null && item.mileage <= mileageMax)) && (!pricedOnly || item.price !== null);
  });
  const sort = url.searchParams.get('sort');
  if (sort === 'newest') result.sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
  if (sort === 'price-asc') result.sort((a,b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (sort === 'price-desc') result.sort((a,b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
  if (sort === 'year-desc') result.sort((a,b) => (b.year || 0) - (a.year || 0));
  return result;
}
function queryAllowedParts(url, parts = listPublicParts()) {
  const q=(url.searchParams.get('q')||'').toLowerCase().trim();
  const brand=(url.searchParams.get('brand')||'').toLowerCase().trim();
  const model=(url.searchParams.get('model')||'').toLowerCase().trim();
  const max=Number(url.searchParams.get('priceMax')||Number.MAX_SAFE_INTEGER);
  const hasMax=Boolean(url.searchParams.get('priceMax')?.trim());
  const availableOnly=['1','true'].includes(url.searchParams.get('availableOnly'));
  return parts.filter((item)=>{
    const search=`${item.name} ${item.brand} ${item.model} ${item.reference}`.toLowerCase();
    return (!q||search.includes(q))&&(!brand||item.brand.toLowerCase().includes(brand))&&(!model||item.model.toLowerCase().includes(model))&&(!hasMax||(item.price!==null&&item.price<=max))&&(!availableOnly||Boolean(item.available));
  });
}

function normalizeVehicle(body) {
  const record = {
    brand:required(body.brand,'Marque',80), model:required(body.model,'Modèle',100), category:required(body.category,'Catégorie',80),
    slug:slugify(optional(body.slug,120) || `${body.brand}-${body.model}-${body.year || ''}`),
    year:body.year ? Number(body.year) : null, mileage:body.mileage === '' || body.mileage == null ? null : Number(body.mileage),
    fuel:optional(body.fuel,60), transmission:optional(body.transmission,60), engine:optional(body.engine,100), color:optional(body.color,60),
    condition:optional(body.condition,60), origin_country:optional(body.origin_country,80), price:body.price === '' || body.price == null ? null : Number(body.price),
    currency:optional(body.currency,10).toUpperCase(), description:optional(body.description,5000), image:mediaReference(body.image,'Photo'),
    gallery:JSON.stringify(Array.isArray(body.gallery) ? body.gallery.slice(0,20).filter((x) => typeof x === 'string').map((x) => mediaReference(x,'Photo de la galerie')) : []),
    status:['available','reserved','sold'].includes(body.status) ? body.status : 'available', published:toBool(body.published) ? 1 : 0, featured:toBool(body.featured) ? 1 : 0
  };
  if (record.year !== null && (!Number.isInteger(record.year) || record.year < 1950 || record.year > 2100)) throw Object.assign(new Error('Année invalide.'),{status:400});
  if (record.mileage !== null && (!Number.isInteger(record.mileage) || record.mileage < 0 || record.mileage > 10000000)) throw Object.assign(new Error('Kilométrage invalide.'),{status:400});
  if (record.price !== null && (!Number.isFinite(record.price) || record.price < 0)) throw Object.assign(new Error('Prix invalide.'),{status:400});
  if (record.currency && !/^[A-Z]{3,5}$/.test(record.currency)) throw Object.assign(new Error('Code devise invalide.'),{status:400});
  return record;
}
function normalizePart(body) {
  const name = required(body.name,'Nom de la pièce',140);
  const brand = optional(body.brand,80);
  const model = optional(body.model,100);
  const price = body.price === '' || body.price == null ? null : Number(body.price);
  const currency = optional(body.currency,10).toUpperCase();
  if (price !== null && (!Number.isFinite(price) || price < 0)) throw Object.assign(new Error('Prix invalide.'),{status:400});
  if (currency && !/^[A-Z]{3,5}$/.test(currency)) throw Object.assign(new Error('Code devise invalide.'),{status:400});
  return { slug:slugify(optional(body.slug,120) || `${name}-${brand}-${model}`), name, brand, model, reference:optional(body.reference,120), description:optional(body.description,4000), price, currency, available:toBool(body.available) ? 1 : 0, image:mediaReference(body.image,'Photo'), published:toBool(body.published) ? 1 : 0 };
}
function normalizeAdminRecord(resource, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Données invalides.'),{status:400});
  if (resource === 'vehicles') return normalizeVehicle(body);
  if (resource === 'parts') return normalizePart(body);
  if (resource === 'certifications') return { name:required(body.name,'Nom du document',160),issuer:optional(body.issuer,160),reference:optional(body.reference,120),issued_at:optional(body.issued_at,40),expires_at:optional(body.expires_at,40),description:optional(body.description,3000),file:mediaReference(body.file,'Document',true),published:toBool(body.published)?1:0 };
  if (resource === 'testimonials') return { client_name:required(body.client_name,'Nom du client',120),country:optional(body.country,100),quote:required(body.quote,'Témoignage',3000),published:toBool(body.published)?1:0 };
  if (resource === 'faqs') return { category:required(body.category,'Catégorie',80),question:required(body.question,'Question',500),answer:required(body.answer,'Réponse',4000),sort_order:Number(body.sort_order)||0,published:toBool(body.published)?1:0 };
  if (resource === 'inquiries') {
    const status = required(body.status,'Statut',30);
    if (!['new','processing','quoted','waiting','closed'].includes(status)) throw Object.assign(new Error('Statut invalide.'),{status:400});
    return { status };
  }
  if (resource === 'subscribers') {
    const status = required(body.status,'Statut',30);
    if (!['pending','confirmed','unsubscribed'].includes(status)) throw Object.assign(new Error('Statut invalide.'),{status:400});
    return { status, confirmed_at:status === 'confirmed' ? new Date().toISOString() : '' };
  }
  throw Object.assign(new Error('Type de ressource invalide.'),{status:404});
}
function availableSlug(table, slug, currentId = null) {
  let candidate=slug, suffix=2;
  while (true) {
    const row=db.prepare(`SELECT id FROM ${table} WHERE slug=?`).get(candidate);
    if (!row || Number(row.id) === Number(currentId)) return candidate;
    candidate=`${slug}-${suffix++}`;
  }
}

function saveAdminRecord(resource, id, body, adminEmail) {
  if (resource === 'settings') {
    const key = required(body.key,'Paramètre',80);
    if (!ADMIN_FIELDS.settings.has(key)) throw Object.assign(new Error('Paramètre inconnu.'),{status:400});
    const value = optional(body.value,5000);
    if (['email','privacyContact'].includes(key) && value && !validEmail(value)) throw Object.assign(new Error('Adresse e-mail invalide.'),{status:400});
    if (['socialFacebook','socialLinkedin'].includes(key) && value) {
      let socialUrl;
      try { socialUrl = new URL(value); } catch {}
      if (!socialUrl || socialUrl.protocol !== 'https:' || socialUrl.username || socialUrl.password) throw Object.assign(new Error('Le lien doit être une URL HTTPS valide.'),{status:400});
    }
    if (['logo','heroImage','companyPhoto','partnerPhoto'].includes(key)) mediaReference(value, 'Image');
    db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,value);
    recordActivity(adminEmail,'mise à jour','settings',null); return { key, value };
  }
  const data = normalizeAdminRecord(resource, body);
  if (resource === 'vehicles' || resource === 'parts') data.slug=availableSlug(PUBLIC_RESOURCES[resource].table,data.slug,id);
  const fields = Object.keys(data);
  if (id) {
    const assignments = fields.map((field) => `${field}=?`).join(',');
    const updatedAt = ['vehicles','parts'].includes(resource) ? ', updated_at=CURRENT_TIMESTAMP' : '';
    db.prepare(`UPDATE ${PUBLIC_RESOURCES[resource].table} SET ${assignments}${updatedAt} WHERE id=?`).run(...fields.map((field) => data[field]),id);
    recordActivity(adminEmail,'modification',resource,id);
    return db.prepare(`SELECT ${PUBLIC_RESOURCES[resource].fields.join(',')} FROM ${PUBLIC_RESOURCES[resource].table} WHERE id=?`).get(id) || null;
  }
  const columns = fields.join(',');
  const placeholders = fields.map(() => '?').join(',');
  const result = db.prepare(`INSERT INTO ${PUBLIC_RESOURCES[resource].table}(${columns}) VALUES(${placeholders})`).run(...fields.map((field) => data[field]));
  recordActivity(adminEmail,'création',resource,Number(result.lastInsertRowid));
  return db.prepare(`SELECT ${PUBLIC_RESOURCES[resource].fields.join(',')} FROM ${PUBLIC_RESOURCES[resource].table} WHERE id=?`).get(result.lastInsertRowid);
}

function adminResourceList(resource, url) {
  if (resource === 'settings') return Object.entries(readSettings()).map(([key,value]) => ({key,value}));
  if (!PUBLIC_RESOURCES[resource]) return null;
  if (resource === 'subscribers') return db.prepare('SELECT id,email,status,created_at,confirmed_at FROM subscribers ORDER BY created_at DESC,id DESC').all();
  const config = PUBLIC_RESOURCES[resource];
  if (['vehicles','parts'].includes(resource) && url.searchParams.has('page')) {
    const requestedPage = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1',10) || 1);
    const limit = Math.min(100,Math.max(1,Number.parseInt(url.searchParams.get('limit') || '50',10) || 50));
    const query = optional(url.searchParams.get('query'),160);
    const searchable = resource === 'vehicles' ? ['brand','model','category','slug'] : ['name','brand','model','reference','slug'];
    const where = query ? ` WHERE (${searchable.map((field)=>`${field} LIKE ?`).join(' OR ')})` : '';
    const params = query ? searchable.map(()=>`%${query}%`) : [];
    const total = Number(db.prepare(`SELECT COUNT(*) AS count FROM ${config.table}${where}`).get(...params).count || 0);
    const pages = Math.max(1,Math.ceil(total/limit));
    const page = Math.min(requestedPage,pages);
    const items = db.prepare(`SELECT ${config.fields.join(',')} FROM ${config.table}${where} ORDER BY ${config.sort} LIMIT ? OFFSET ?`).all(...params,limit,(page-1)*limit);
    return {items,total,page,limit,pages};
  }
  return db.prepare(`SELECT ${config.fields.join(',')} FROM ${config.table} ORDER BY ${config.sort}`).all();
}

function parseImageType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return { ext:'.png', mime:'image/png', max:8 * 1024 * 1024 };
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext:'.jpg', mime:'image/jpeg', max:8 * 1024 * 1024 };
  if (buffer.length >= 12 && buffer.toString('ascii',0,4) === 'RIFF' && buffer.toString('ascii',8,12) === 'WEBP') return { ext:'.webp', mime:'image/webp', max:8 * 1024 * 1024 };
  if (buffer.length >= 5 && buffer.toString('ascii',0,5) === '%PDF-') return { ext:'.pdf', mime:'application/pdf', max:10 * 1024 * 1024 };
  return null;
}

async function handleApi(req, res, url) {
  const method = req.method;
  if (url.pathname === '/api/health' && method === 'GET') return json(res,200,{ status:'ok', database:'connected' });
  if (url.pathname === '/api/public/settings' && method === 'GET') return json(res,200,publicSettings(),{ 'Cache-Control':'public, max-age=60' });
  if (url.pathname === '/api/public/vehicles' && method === 'GET') return json(res,200,queryAllowedVehicles(url).map(({source_data,...vehicle})=>vehicle),{ 'Cache-Control':'public, max-age=60' });
  if (url.pathname === '/api/public/parts' && method === 'GET') return json(res,200,listPublicParts().map(({source_data,...part})=>part),{ 'Cache-Control':'public, max-age=60' });

  if (url.pathname === '/api/public/quotes' && method === 'POST') {
    const ip = requestIp(req);
    if (!validSameOrigin(req) || !allowRate(`quote:${ip}`,6,60*60*1000)) return json(res,429,{error:'Trop de demandes. Réessayez ultérieurement.'});
    const body = await readJson(req,32*1024);
    if (optional(body.website,200)) return json(res,202,{ reference:'', message:'Merci. Votre demande a été reçue.' });
    if (Date.now() - Number(body.formStartedAt || 0) < 1800) return json(res,400,{error:'Veuillez patienter quelques secondes puis envoyer le formulaire.'});
    const name=required(body.name,'Nom et prénom',120), country=required(body.country,'Pays',100), email=required(body.email,'E-mail',254);
    if (!validEmail(email)) return json(res,400,{error:'Adresse e-mail invalide.'});
    const type=required(body.type,'Type de demande',60), consent=body.consent === true;
    if (!consent) return json(res,400,{error:'Votre accord est requis pour traiter la demande.'});
    const reference = `FL-${new Date().toISOString().slice(2,10).replaceAll('-','')}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const record = { name,country,city:optional(body.city,120),email,phone:optional(body.phone,40),type,brand:optional(body.brand,100),model:optional(body.model,100),budget:optional(body.budget,100),year_wanted:optional(body.yearWanted,10),details:optional(body.details,4000) };
    db.prepare(`INSERT INTO inquiries(reference,name,country,city,email,phone,type,brand,model,budget,year_wanted,details) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(reference,...Object.values(record));
    const notification = [`Référence : ${reference}`,`Nom : ${name}`,`Pays : ${country}`,`E-mail : ${email}`,`Téléphone : ${record.phone}`,`Type : ${type}`,`Détails : ${record.details}`].join('\n');
    void notifyAdmin(`Nouvelle demande ${reference}`,notification);
    return json(res,201,{ reference,message:'Votre demande est enregistrée. Conservez votre numéro de référence.' });
  }

  if (url.pathname === '/api/public/newsletter' && method === 'POST') {
    const ip=requestIp(req);
    if (!validSameOrigin(req) || !allowRate(`newsletter:${ip}`,4,60*60*1000)) return json(res,429,{error:'Trop de demandes. Réessayez ultérieurement.'});
    const body=await readJson(req,8*1024), email=required(body.email,'E-mail',254);
    if (!validEmail(email) || body.consent !== true) return json(res,400,{error:'Vérifiez votre e-mail et confirmez votre accord.'});
    if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM || !process.env.SITE_URL) return json(res,503,{error:'Les inscriptions à la newsletter ne sont pas encore activées.'});
    const token=randomBytes(32).toString('base64url'), tokenHash=sha256(token);
    const unsubscribeToken=randomBytes(32).toString('base64url');
    db.prepare(`INSERT INTO subscribers(email,token_hash,token_expires_at,unsubscribe_hash,status) VALUES(?,?,? ,?,'pending') ON CONFLICT(email) DO UPDATE SET token_hash=excluded.token_hash,token_expires_at=excluded.token_expires_at,unsubscribe_hash=excluded.unsubscribe_hash,status='pending',confirmed_at=''`).run(email,tokenHash,Date.now()+24*60*60*1000,sha256(unsubscribeToken));
    const confirmUrl=`${siteUrl}/newsletter/confirm?token=${encodeURIComponent(token)}`;
    const unsubscribeUrl=`${siteUrl}/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
    try {
      await sendMail({to:email,subject:'Confirmez votre inscription — Ferdinand Logistique',text:`Confirmez votre inscription en ouvrant ce lien : ${confirmUrl}\nPour vous désinscrire : ${unsubscribeUrl}`,html:`<p>Pour confirmer votre inscription à la newsletter Ferdinand Logistique, <a href="${escapeHtml(confirmUrl)}">ouvrez ce lien de confirmation</a>.</p><p>Vous pouvez aussi <a href="${escapeHtml(unsubscribeUrl)}">vous désinscrire</a>.</p>`});
      return json(res,202,{message:'Un e-mail de confirmation vient de vous être envoyé.'});
    } catch (error) { console.error('Newsletter confirmation failed:',error.message); return json(res,503,{error:'L’envoi de la confirmation a échoué. Réessayez plus tard.'}); }
  }

  if (url.pathname === '/api/admin/bootstrap' && method === 'GET') return json(res,200,{hasAdmin:countAdmins()>0,setupEnabled:Boolean(process.env.ADMIN_SETUP_KEY)});
  if (url.pathname === '/api/admin/setup' && method === 'POST') {
    if (!validSameOrigin(req) || !allowRate(`setup:${requestIp(req)}`,5,60*60*1000)) return json(res,429,{error:'Trop de tentatives.'});
    if (countAdmins() > 0) return json(res,409,{error:'Le compte initial existe déjà.'});
    const body=await readJson(req,8*1024), setupKey=required(body.setupKey,'Clé de configuration',200), email=required(body.email,'E-mail',254), password=required(body.password,'Mot de passe',200);
    if (!process.env.ADMIN_SETUP_KEY || !secureCompare(setupKey,process.env.ADMIN_SETUP_KEY)) return json(res,403,{error:'Clé de configuration invalide.'});
    if (!validEmail(email) || password.length < 14) return json(res,400,{error:'Utilisez une adresse e-mail valide et un mot de passe de 14 caractères minimum.'});
    const {salt,hash}=makePassword(password);
    const result=db.prepare('INSERT INTO admins(email,password_hash,password_salt) VALUES(?,?,?)').run(email,hash,salt);
    recordActivity(email,'création du compte initial','admin',Number(result.lastInsertRowid));
    const session=createSession(Number(result.lastInsertRowid));
    return json(res,201,{email,csrf:session.csrf},{'Set-Cookie':cookieHeader('fl_session',session.token,8*60*60)});
  }
  if (url.pathname === '/api/admin/login' && method === 'POST') {
    const ip=requestIp(req);
    if (!validSameOrigin(req) || !allowRate(`login:${ip}`,8,15*60*1000)) return json(res,429,{error:'Trop de tentatives. Réessayez dans quelques minutes.'});
    const body=await readJson(req,8*1024), email=required(body.email,'E-mail',254), password=required(body.password,'Mot de passe',200);
    const admin=db.prepare('SELECT id,email,password_hash,password_salt FROM admins WHERE email=? COLLATE NOCASE').get(email);
    if (!admin || !checkPassword(password,admin.password_salt,admin.password_hash)) return json(res,401,{error:'Adresse e-mail ou mot de passe incorrect.'});
    const session=createSession(admin.id); recordActivity(admin.email,'connexion','admin',admin.id);
    return json(res,200,{email:admin.email,csrf:session.csrf},{'Set-Cookie':cookieHeader('fl_session',session.token,8*60*60)});
  }
  if (url.pathname === '/api/admin/session' && method === 'GET') {
    const session=authenticate(req);
    return session ? json(res,200,{email:session.email,csrf:session.csrf_token}) : json(res,401,{error:'Authentification requise.'});
  }
  if (url.pathname === '/api/admin/logout' && method === 'POST') {
    const session=requireAdmin(req,res); if (!session) return;
    revokeSession(session.token); return json(res,200,{ok:true},{'Set-Cookie':clearCookie('fl_session')});
  }

  if (url.pathname.startsWith('/api/admin/')) {
    const session=requireAdmin(req,res,method !== 'GET'); if (!session) return;
    if (url.pathname === '/api/admin/dashboard' && method === 'GET') {
      const recent=db.prepare('SELECT id,reference,name,country,type,status,created_at FROM inquiries ORDER BY created_at DESC,id DESC LIMIT 8').all();
      const activities=db.prepare('SELECT actor,action,resource,resource_id,created_at FROM activities ORDER BY id DESC LIMIT 8').all();
      return json(res,200,{stats:summarizeDb(),recent,activities});
    }
    if (url.pathname === '/api/admin/upload' && method === 'POST') {
      const body=await readJson(req,14*1024*1024);
      const data=required(body.data,'Fichier',14*1024*1024), match=data.match(/^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return json(res,400,{error:'Formats acceptés : PNG, JPEG, WebP ou PDF.'});
      const buffer=Buffer.from(match[2],'base64'), type=parseImageType(buffer);
      if (!type || type.mime !== match[1] || buffer.length > type.max) return json(res,400,{error:'Le fichier est invalide ou dépasse la taille autorisée.'});
      const output=buffer, ext=type.ext, mime=type.mime;
      const name=`${randomUUID()}${ext}`; writeFileSync(join(UPLOAD_DIR,name),output,{flag:'wx'});
      recordActivity(session.email,'téléversement','media',null);
      return json(res,201,{url:`/uploads/${name}`,mime,bytes:output.length,sourceBytes:buffer.length});
    }
    const resourceMatch=url.pathname.match(/^\/api\/admin\/([a-z]+)(?:\/(\d+))?$/);
    if (resourceMatch) {
      const [,resource,idText]=resourceMatch; const id=idText ? Number(idText) : null;
      if (!ADMIN_FIELDS[resource]) return json(res,404,{error:'Ressource inconnue.'});
      if (method === 'GET') return json(res,200,adminResourceList(resource,url));
      if (method === 'POST' || method === 'PUT') {
        const body=await readJson(req,64*1024); const saved=saveAdminRecord(resource,id,body,session.email); return json(res,id?200:201,saved);
      }
      if (method === 'DELETE' && id && PUBLIC_RESOURCES[resource]) {
        const result=db.prepare(`DELETE FROM ${PUBLIC_RESOURCES[resource].table} WHERE id=?`).run(id);
        if (!result.changes) return json(res,404,{error:'Élément introuvable.'});
        recordActivity(session.email,'suppression',resource,id); return json(res,200,{ok:true});
      }
      return json(res,405,{error:'Méthode non autorisée.'},{Allow:'GET, POST, PUT, DELETE'});
    }
    return json(res,404,{error:'Route administrative introuvable.'});
  }
  return json(res,404,{error:'Route API introuvable.'});
}

async function handlePublic(req,res,url) {
  const path=url.pathname;
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (path === '/admin' || path === '/admin/') return html(res,adminPage());
    if (path === '/admin/login') return html(res,adminPage());
    return html(res,adminPage());
  }
  if (path === '/newsletter/confirm' && req.method === 'GET') {
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const token=url.searchParams.get('token') || '';
    if (!token || token.length > 200) return html(res,layout({status:400,title:'Lien invalide — Ferdinand Logistique',description:'Lien de confirmation invalide.',path:'/newsletter/confirm',settings:publicSettings(),siteUrl,content:'<section class="error-page"><h1>Lien <em>invalide.</em></h1><p>Vérifiez le lien reçu par e-mail.</p><a class="button button-dark" href="/">Retour à l’accueil</a></section>'}));
    const result=db.prepare("UPDATE subscribers SET status='confirmed',confirmed_at=CURRENT_TIMESTAMP,token_hash='',token_expires_at=0 WHERE token_hash=? AND token_expires_at>? AND status='pending'").run(sha256(token),Date.now());
    const content=result.changes ? '<section class="error-page"><h1>Inscription <em>confirmée.</em></h1><p>Merci, votre adresse est inscrite à la newsletter Ferdinand Logistique.</p><a class="button button-lime" href="/">Continuer <span>↗</span></a></section>' : '<section class="error-page"><h1>Lien <em>expiré.</em></h1><p>Ce lien a déjà été utilisé ou n’est plus valide. Réinscrivez-vous pour recevoir un nouveau lien.</p><a class="button button-dark" href="/">Retour à l’accueil</a></section>';
    return html(res,layout({title:'Confirmation newsletter — Ferdinand Logistique',description:'Confirmation de votre inscription à la newsletter.',path:'/newsletter/confirm',settings:publicSettings(),siteUrl,content}));
  }
  if (path === '/newsletter/unsubscribe' && req.method === 'GET') {
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const token=url.searchParams.get('token') || '';
    const result=db.prepare("UPDATE subscribers SET status='unsubscribed',token_hash='',token_expires_at=0,unsubscribe_hash='' WHERE unsubscribe_hash=?").run(sha256(token));
    const content=result.changes ? '<section class="error-page"><h1>Désinscription <em>confirmée.</em></h1><p>Votre adresse a été retirée de la newsletter.</p><a class="button button-dark" href="/">Retour à l’accueil</a></section>' : '<section class="error-page"><h1>Lien <em>invalide.</em></h1><p>La désinscription ne peut pas être confirmée avec ce lien.</p><a class="button button-dark" href="/">Retour à l’accueil</a></section>';
    return html(res,layout({title:'Désinscription newsletter — Ferdinand Logistique',description:'Désinscription de la newsletter.',path:'/newsletter/unsubscribe',settings:publicSettings(),siteUrl,content}));
  }
  if (path === '/sitemap.xml') {
    const fixed=['/','/vehicules','/camions','/pieces-detachees','/services','/a-propos','/certifications','/faq','/contact','/devis'];
    const legalSettings=publicSettings();
    if(['registrationNumber','legalRepresentative','registeredAddress','hostName','hostAddress'].every((key)=>legalSettings[key]))fixed.push('/mentions-legales');
    if(['privacyContact','retentionPeriod'].every((key)=>legalSettings[key]))fixed.push('/confidentialite');
    if(['paymentTerms','shippingTerms','governingLaw'].every((key)=>legalSettings[key]))fixed.push('/conditions-generales');
    const vehicles=db.prepare("SELECT slug,updated_at FROM vehicles WHERE published=1 AND status='available'").all();
    const parts=db.prepare('SELECT slug,updated_at FROM parts WHERE published=1 AND available=1').all();
    const urls=[...fixed,...countryRoutes.map((item)=>item.path)].map((route)=>({route,lastmod:''})).concat(vehicles.map((item)=>({route:`/vehicules/${item.slug}`,lastmod:item.updated_at})),parts.map((item)=>({route:`/pieces-detachees/${item.slug}`,lastmod:item.updated_at})));
    const xml=`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(({route,lastmod})=>`<url><loc>${escapeHtml(siteUrl+route)}</loc>${lastmod?`<lastmod>${new Date(lastmod.replace(' ','T')+'Z').toISOString()}</lastmod>`:''}</url>`).join('')}</urlset>`;
    return text(res,200,xml,'application/xml; charset=utf-8',{ 'Cache-Control':'public, max-age=300' });
  }
  if (path === '/robots.txt') return text(res,200,`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nSitemap: ${siteUrl}/sitemap.xml\n`);
  if (path.startsWith('/api/')) return handleApi(req,res,url);
  if (path === '/assets/js/config.js') return text(res,200,referenceConfigScript(),'text/javascript; charset=utf-8',{ 'Cache-Control':'no-cache' });
  if (path === '/data/vehicules.js') return text(res,200,`window.VEHICULES = ${scriptJson(sourceRows('vehicles'))};`,'text/javascript; charset=utf-8',{ 'Cache-Control':'public, max-age=60' });
  if (path === '/data/pieces.js') return text(res,200,`window.PIECES = ${scriptJson(sourceRows('parts'))};`,'text/javascript; charset=utf-8',{ 'Cache-Control':'public, max-age=60' });
  if (path === '/data/fusions.js') return text(res,200,'window.FUSIONS = {};','text/javascript; charset=utf-8',{ 'Cache-Control':'public, max-age=300' });
  if (path.startsWith('/assets/')) return sendReferenceFile(req,res,path);
  if (path.startsWith('/pays/')) {
    const legacyCountry=path.match(/^\/pays\/(importer-une-voiture-[a-z-]+)\.html$/);
    if (legacyCountry && countryRoutes.some((item)=>item.path===`/${legacyCountry[1]}`)) { res.writeHead(301,{Location:`/${legacyCountry[1]}`}); return res.end(); }
    return text(res,404,'Not found');
  }
  if (path.startsWith('/uploads/')) {
    const fileName=path.slice('/uploads/'.length);
    if (!/^[a-f0-9-]+\.(?:png|jpg|webp|pdf)$/i.test(fileName)) return text(res,404,'Not found');
    const filePath=resolve(UPLOAD_DIR,fileName);
    if (!filePath.startsWith(UPLOAD_DIR+sep)) return text(res,404,'Not found');
    try {
      const stat=await import('node:fs/promises').then(({stat})=>stat(filePath));
      res.writeHead(200,{ 'Content-Type':MIME_TYPES[extname(filePath)] || 'application/octet-stream','Content-Length':stat.size,'X-Content-Type-Options':'nosniff','Content-Security-Policy':'sandbox','Cache-Control':'public,max-age=31536000,immutable' });
      return createReadStream(filePath).pipe(res);
    } catch { return text(res,404,'Not found'); }
  }
  const assets=['/styles.css','/platform.css','/refresh.css','/site.js','/admin.css','/admin.js','/favicon.svg'];
  if (assets.includes(path)) {
    const file=join(publicDir,path.slice(1));
    try { const stat=await import('node:fs/promises').then(({stat})=>stat(file)); res.writeHead(200,{ 'Content-Type':MIME_TYPES[extname(file)] || 'application/octet-stream','Content-Length':stat.size,'Cache-Control':'public,max-age=300' }); return createReadStream(file).pipe(res); }
    catch { return text(res,404,'Not found'); }
  }
  if (path === '/maintenance' || process.env.MAINTENANCE_MODE === 'true') {
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    if (path !== '/maintenance') res.setHeader('Retry-After',process.env.MAINTENANCE_RETRY_AFTER || '3600');
    const maintenance=layout({status:503,title:'Maintenance — Ferdinand Logistique',description:'Le site est temporairement indisponible pour maintenance.',path:'/maintenance',settings:publicSettings(),siteUrl,content:'<section class="error-page"><span>503</span><h1>Nous revenons<br><em>bientôt.</em></h1><p>Le site est temporairement en maintenance. Réessayez un peu plus tard.</p></section>'});
    return html(res,maintenance);
  }
  const settings=publicSettings();
  const allVehicles=listPublicVehicles(), allParts=listPublicParts();
  if (path === '/' || path === '/index.html') return html(res,homePage(loadLandingData()));
  if (['/vehicules','/catalogue','/catalogue.html'].includes(path)) return html(res,catalogPage({vehicles:queryAllowedVehicles(url),allVehicles,settings,siteUrl,category:url.searchParams.get('category') || url.searchParams.get('categorie') || '',query:Object.fromEntries(url.searchParams)}));
  if (['/pieces-detachees','/pieces','/pieces.html'].includes(path)) return html(res,partsPage({parts:queryAllowedParts(url,allParts),allParts,partCount:allParts.length,settings,siteUrl,query:Object.fromEntries(url.searchParams)}));
  if (path === '/camions') return html(res,trucksPage({vehicles:allVehicles.filter((item)=>/camion|poids|truck|canter|dyna|fuso|hino|actros|atego|axor|sinotruk|howo|shacman/i.test(`${item.category} ${item.model}`)),settings,siteUrl}));
  if (path === '/services') return html(res,servicesPage({settings,siteUrl}));
  if (path === '/a-propos') return html(res,aboutPage({settings,siteUrl}));
  if (path === '/certifications') return html(res,certificationsPage({certifications:listPublic('certifications'),settings,siteUrl}));
  if (path === '/faq') return html(res,faqPage({faqs:listPublic('faqs'),settings,siteUrl}));
  if (path === '/contact') return html(res,contactPage({settings,siteUrl}));
  if (path === '/devis') return html(res,quotePage({settings,siteUrl,query:Object.fromEntries(url.searchParams)}));
  if (['/mentions-legales','/confidentialite','/conditions-generales'].includes(path)) return html(res,legalPage({path,settings,siteUrl}));
  const country=countryRoutes.find((item)=>item.path===path);
  if (country) return html(res,countryPage({...country,vehicles:allVehicles.filter((item)=>item.status==='available').slice(0,4),settings,siteUrl}));
  const referenceVehicleMatch=path.match(/^\/v\/([a-z0-9-]+)$/);
  if (referenceVehicleMatch) { res.writeHead(301,{Location:`/vehicules/${referenceVehicleMatch[1]}`}); return res.end(); }
  const referencePartMatch=path.match(/^\/p\/([a-z0-9-]+)$/);
  if (referencePartMatch) { res.writeHead(301,{Location:`/pieces-detachees/${referencePartMatch[1]}`}); return res.end(); }
  const partMatch=path.match(/^\/pieces-detachees\/([a-z0-9-]+)$/);
  if (partMatch) {
    const part=db.prepare('SELECT * FROM parts WHERE slug=? AND published=1').get(partMatch[1]);
    if (part) return html(res,partDetailPage({part,similar:allParts.filter((item)=>item.id!==part.id && ((part.brand && item.brand===part.brand) || (part.model && item.model===part.model))).slice(0,3),settings,siteUrl}));
  }
  const vehicleMatch=path.match(/^\/vehicules\/([a-z0-9-]+)$/);
  if (vehicleMatch) {
    const vehicle=db.prepare('SELECT * FROM vehicles WHERE slug=? AND published=1').get(vehicleMatch[1]);
    if (vehicle) return html(res,vehiclePage({vehicle,similar:allVehicles.filter((item)=>item.id!==vehicle.id && item.category===vehicle.category).slice(0,3),settings,siteUrl}));
  }
  return html(res,notFoundPage({settings,siteUrl}));
}

const server=createServer(async (req,res)=>{
  setSecurityHeaders(req,res);
  try {
    const url=new URL(req.url || '/',requestOrigin(req));
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE') await handlePublic(req,res,url);
    else { res.setHeader('Allow','GET, HEAD, POST, PUT, DELETE'); text(res,405,'Method not allowed'); }
  } catch (error) {
    console.error('Request failed:',req.method,urlSafe(req.url),error.message);
    if (!res.headersSent) {
      if (urlSafe(req.url).startsWith('/api/')) json(res,error.status||500,{error:error.status?error.message:'Une erreur est survenue. Réessayez plus tard.'});
      else {
        res.setHeader('X-Robots-Tag','noindex, nofollow');
        html(res,layout({status:500,title:'Erreur — Ferdinand Logistique',description:'Une erreur est survenue.',path:'/500',settings:publicSettings(),siteUrl,content:'<section class="error-page"><span>500</span><h1>Un incident<br><em>est survenu.</em></h1><p>La page ne peut pas s’afficher pour le moment. Réessayez plus tard.</p><a class="button button-lime" href="/">Retour à l’accueil <span>↗</span></a></section>'}));
      }
    } else res.destroy();
  }
});
function urlSafe(path) { return String(path || '/').split('?')[0].slice(0,180); }

purgeExpiredSessions();
setInterval(purgeExpiredSessions,60*60*1000).unref();
server.listen(PORT,()=>console.log(`Ferdinand Logistique listening at ${siteUrl} (database: ${process.env.DATABASE_PATH || './data/ferdinand.sqlite'})`));

