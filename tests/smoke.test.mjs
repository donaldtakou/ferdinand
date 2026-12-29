import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const temp=mkdtempSync(join(tmpdir(),'ferdinand-smoke-'));
assert.ok(temp.startsWith(resolve(tmpdir())+sep),'Temporary data must stay under the operating-system temp folder.');
const key='ferdinand-test-setup-key-contains-more-than-thirty-two-characters';
let port,base,child,serverErrors='';
let cookie='',csrf='',vehicleId='',partId='',certId='',faqId='',testimonialId='',inquiryId='',reference='';

async function freePort(){
  const probe=net.createServer();
  await new Promise((resolve,reject)=>probe.listen(0,'127.0.0.1',resolve).once('error',reject));
  const value=probe.address().port;
  await new Promise((resolve)=>probe.close(resolve));
  return value;
}
function startServer(){
  child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,NODE_ENV:'test',PORT:String(port),SITE_URL:base,ADMIN_SETUP_KEY:key,DATABASE_PATH:join(temp,'ferdinand.sqlite'),UPLOAD_DIR:join(temp,'uploads')},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',()=>{});child.stderr.on('data',(chunk)=>{serverErrors+=chunk.toString();});
}
async function waitReady(){
  for(let i=0;i<60;i++){
    if(child.exitCode!==null)throw new Error(`Server exited with ${child.exitCode}`);
    try{const r=await fetch(`${base}/api/health`);if(r.ok)return;}catch{}
    await new Promise((resolve)=>setTimeout(resolve,200));
  }
  throw new Error('Server did not start in time.');
}
async function stopServer(){
  if(!child||child.exitCode!==null)return;
  child.kill();
  await Promise.race([new Promise((resolve)=>child.once('exit',resolve)),new Promise((resolve)=>setTimeout(resolve,4000))]);
}
async function api(path,{method='GET',body,auth=true,origin=true,csrfToken=true}={}){
  const headers={};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(auth&&cookie)headers.Cookie=cookie;
  if(origin)headers.Origin=base;
  if(method!=='GET'&&csrfToken&&csrf)headers['X-CSRF-Token']=csrf;
  return fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
}
async function responseJson(response){const text=await response.text();try{return JSON.parse(text)}catch{throw new Error(`Expected JSON, received HTTP ${response.status}: ${text}\n${serverErrors}`)}}

test('public site, secure administration, CRUD, inquiries, uploads, sitemap and persistence',async(t)=>{
  t.after(async()=>{await stopServer();rmSync(temp,{recursive:true,force:true});});
  port=await freePort();base=`http://127.0.0.1:${port}`;startServer();await waitReady();

  const health=await api('/api/health',{auth:false,origin:false});assert.equal(health.status,200);assert.equal((await responseJson(health)).database,'connected');
  const home=await fetch(base);const homeHtml=await home.text();assert.equal(home.status,200);assert.match(homeHtml,/<title>.*Ferdinand.*<\/title>/);assert.match(homeHtml,/theme-color" content="#142f4d"/);assert.match(homeHtml,/og:title/);assert.match(homeHtml,/og:image/);assert.match(homeHtml,/class="market-hero"/);assert.match(homeHtml,/assets\/img\/ferdinand-banner\.jpeg/);assert.match(homeHtml,/assets\/img\/ferdinand-mark\.png/);assert.match(homeHtml,/assets\/img\/ferdinand-office\.jpeg/);assert.match(homeHtml,/assets\/img\/ferdinand-certifications\.jpeg/);assert.match(homeHtml,/Ferdinand Logistique/);assert.match(homeHtml,/id="search-vehicles"/);assert.match(homeHtml,/pieces-detachees/);assert.match(homeHtml,/Véhicules/);assert.doesNotMatch(homeHtml,/Alain Logistique|alain-logistique\.com|Hong Kong|8619578018754/);assert.doesNotMatch(homeHtml,/data-newsletter/);assert.match(home.headers.get('content-security-policy'),/img-src 'self' data: https:/);
  const refreshCss=await fetch(`${base}/refresh.css`);assert.equal(refreshCss.status,200);const refreshText=await refreshCss.text();assert.match(refreshText,/@media \(max-width: 680px\)/);assert.match(refreshText,/--market-accent:\s*#e58b45/i);assert.doesNotMatch(refreshText,/#d7ed6b/i);const publicCss=await fetch(`${base}/styles.css`);const publicText=await publicCss.text();assert.match(publicText,/--accent:#e58b45/i);assert.match(publicText,/--ink:#142f4d/i);
  const legacyEntry=await fetch(`${base}/index.html`);assert.equal(legacyEntry.status,200);assert.match(await legacyEntry.text(),/class="market-hero"/);
  const referenceCatalogue=await fetch(`${base}/catalogue.html`);assert.equal(referenceCatalogue.status,200);assert.match(await referenceCatalogue.text(),/id="catalog-filters"/);
  const referenceParts=await fetch(`${base}/pieces.html`);assert.equal(referenceParts.status,200);assert.match(await referenceParts.text(),/name="availableOnly"/);
  const referenceStyle=await fetch(`${base}/assets/css/style.css`);assert.equal(referenceStyle.status,200);assert.match(await referenceStyle.text(),/--marine:\s*#142f4d/);
  const setupStatus=await responseJson(await api('/api/admin/bootstrap',{auth:false,origin:false}));assert.equal(setupStatus.hasAdmin,false);assert.equal(setupStatus.setupEnabled,true);
  const badSetup=await api('/api/admin/setup',{method:'POST',auth:false,body:{setupKey:'wrong',email:'admin@example.com',password:'a-very-long-test-password-123'}});assert.equal(badSetup.status,403);
  const openAdmin=await fetch(`${base}/admin`);assert.equal(openAdmin.status,200,serverErrors);assert.match(await openAdmin.text(),/noindex,nofollow/);
  const forbidden=await api('/api/admin/vehicles',{method:'POST',auth:false,body:{brand:'Toyota'}});assert.equal(forbidden.status,401);
  const createdAdmin=await api('/api/admin/setup',{method:'POST',auth:false,body:{setupKey:key,email:'admin@example.com',password:'a-very-long-test-password-123'}});assert.equal(createdAdmin.status,201);const adminBody=await responseJson(createdAdmin);csrf=adminBody.csrf;cookie=(createdAdmin.headers.get('set-cookie')||'').split(';')[0];assert.ok(cookie.startsWith('fl_session='));assert.ok(csrf);
  const noCsrf=await api('/api/admin/vehicles',{method:'POST',csrfToken:false,body:{brand:'Toyota'}});assert.equal(noCsrf.status,403);
  const badLogin=await api('/api/admin/login',{method:'POST',auth:false,body:{email:'admin@example.com',password:'wrong-password'}});assert.equal(badLogin.status,401);
  const unsafeMedia=await api('/api/admin/vehicles',{method:'POST',body:{brand:'Toyota',model:'Unsafe media',category:'SUV',image:'javascript:alert(1)'}});assert.equal(unsafeMedia.status,400);
  const invalidLogo=await api('/api/admin/settings',{method:'POST',body:{key:'logo',value:'javascript:alert(1)'}});assert.equal(invalidLogo.status,400);
  const validRemoteLogo=await api('/api/admin/settings',{method:'POST',body:{key:'logo',value:'https://cdn.example/fl.webp'}});assert.equal(validRemoteLogo.status,201);

  const vehicle=await api('/api/admin/vehicles',{method:'POST',body:{brand:'Toyota',model:'Land Cruiser 300',year:2022,category:'SUV & 4×4',mileage:18000,fuel:'Diesel',transmission:'Automatique',price:58000,currency:'USD',description:'Véhicule de démonstration de test.',status:'available',published:true,featured:true}});assert.equal(vehicle.status,201);const vehicleData=await responseJson(vehicle);vehicleId=String(vehicleData.id);assert.equal(vehicleData.slug,'toyota-land-cruiser-300-2022');
  const referenceData=await (await fetch(`${base}/data/vehicules.js`)).text();assert.match(referenceData,/Land Cruiser 300/);
  const referenceDetail=await fetch(`${base}/v/${vehicleData.slug}`);assert.equal(referenceDetail.status,200);assert.match(await referenceDetail.text(),/Land Cruiser 300/);assert.match(referenceDetail.url,/\/vehicules\/toyota-land-cruiser-300-2022$/);
  const duplicate=await api('/api/admin/vehicles',{method:'POST',body:{brand:'Toyota',model:'Land Cruiser 300',year:2022,category:'SUV & 4×4',published:true}});assert.equal(duplicate.status,201);assert.equal((await responseJson(duplicate)).slug,'toyota-land-cruiser-300-2022-2');
  const serverFilteredPage=await fetch(`${base}/vehicules?model=Land+Cruiser&yearMin=2022&priceMin=50000&pricedOnly=1`);const serverFilteredHtml=await serverFilteredPage.text();assert.match(serverFilteredHtml,/<strong id="result-count">1<\/strong>/);assert.match(serverFilteredHtml,/id="catalog-grid"><article/);
  const publicVehicle=await fetch(`${base}/vehicules/${vehicleData.slug}`);const vehicleHtml=await publicVehicle.text();assert.equal(publicVehicle.status,200);assert.match(vehicleHtml,/Land Cruiser 300/);assert.match(vehicleHtml,/<link rel="canonical"/);assert.match(vehicleHtml,/application\/ld\+json/);assert.match(vehicleHtml,/BreadcrumbList/);assert.match(vehicleHtml,/name="twitter:card" content="summary"/);
  const filtered=await responseJson(await fetch(`${base}/api/public/vehicles?brand=toyota&yearMin=2020&fuel=Diesel`));assert.equal(filtered.length,1);assert.equal(filtered[0].model,'Land Cruiser 300');
  const priceFiltered=await responseJson(await fetch(`${base}/api/public/vehicles?brand=toyota&yearMin=2020&priceMin=1`));assert.equal(priceFiltered.length,1);assert.equal(priceFiltered[0].model,'Land Cruiser 300');
  const modelFiltered=await responseJson(await fetch(`${base}/api/public/vehicles?model=land%20cruiser&mileageMax=20000&pricedOnly=1`));assert.equal(modelFiltered.length,1);assert.equal(modelFiltered[0].model,'Land Cruiser 300');
  const emptyRanges=await responseJson(await fetch(`${base}/api/public/vehicles?yearMin=&yearMax=&priceMin=&priceMax=&mileageMax=`));assert.equal(emptyRanges.length,2);
  const notFiltered=await responseJson(await fetch(`${base}/api/public/vehicles?brand=not-a-brand`));assert.equal(notFiltered.length,0);
  const truckPage=await fetch(`${base}/camions`);assert.equal(truckPage.status,200);assert.match(await truckPage.text(),/Camions/);

  const part=await api('/api/admin/parts',{method:'POST',body:{name:'Filtre à huile',brand:'Toyota',model:'Land Cruiser',reference:'OF-100',description:'Référence de test',published:true,available:true}});assert.equal(part.status,201);partId=String((await responseJson(part)).id);
  const createdPart=(await responseJson(await api('/api/admin/parts'))).find((item)=>String(item.id)===partId);assert.ok(createdPart);
  const referencePartDetail=await fetch(`${base}/p/${createdPart.slug}`);assert.equal(referencePartDetail.status,200);assert.match(await referencePartDetail.text(),/Filtre à huile/);
  const cert=await api('/api/admin/certifications',{method:'POST',body:{name:'Document de test',issuer:'Organisme fictif uniquement pour test',reference:'TEST-001',description:'Test',published:true}});assert.equal(cert.status,201);certId=String((await responseJson(cert)).id);
  const testimonial=await api('/api/admin/testimonials',{method:'POST',body:{client_name:'Client test',country:'Côte d’Ivoire',quote:'Témoignage de test non affiché après suppression.',published:true}});assert.equal(testimonial.status,201);testimonialId=String((await responseJson(testimonial)).id);
  const faq=await api('/api/admin/faqs',{method:'POST',body:{category:'Transport',question:'Question de test ?',answer:'Réponse de test.',published:true}});assert.equal(faq.status,201);faqId=String((await responseJson(faq)).id);
  const faqPage=await fetch(`${base}/faq`);const faqHtml=await faqPage.text();assert.equal(faqPage.status,200);assert.match(faqHtml,/Question de test/);assert.match(faqHtml,/FAQPage/);
  const certificationPage=await fetch(`${base}/certifications`);const certificationHtml=await certificationPage.text();assert.match(certificationHtml,/Document de test/);assert.match(certificationHtml,/ferdinand-certifications\.jpeg/);assert.match(certificationHtml,/2025/);
  const partsPage=await fetch(`${base}/pieces-detachees`);const partsHtml=await partsPage.text();assert.match(partsHtml,/Filtre à huile/);assert.match(partsHtml,/name="availableOnly"/);assert.match(partsHtml,/name="model"/);
  const filteredPartsPage=await fetch(`${base}/pieces-detachees?brand=Toyota&model=Land+Cruiser&availableOnly=1&priceMax=0`);assert.match(await filteredPartsPage.text(),/id="parts-count">0 référence\(s\)/);

  const uploadData='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const upload=await api('/api/admin/upload',{method:'POST',body:{data:`data:image/png;base64,${uploadData}`}});assert.equal(upload.status,201);const uploadInfo=await responseJson(upload);assert.match(uploadInfo.url,/\.png$/);const uploadedAsset=await fetch(base+uploadInfo.url);assert.equal(uploadedAsset.status,200);assert.match(uploadedAsset.headers.get('content-type'),/image\/png/);
  const malformedUpload=await api('/api/admin/upload',{method:'POST',body:{data:'data:image/svg+xml;base64,PHN2Zy8+'}});assert.equal(malformedUpload.status,400);

  const settings=await api('/api/admin/settings',{method:'POST',body:{key:'email',value:'contact@ferdinand.example'}});assert.equal(settings.status,201);const partnerSetting=await api('/api/admin/settings',{method:'POST',body:{key:'partnerPhoto',value:'/assets/img/ferdinand-partner-china.jpeg'}});assert.equal(partnerSetting.status,201);const aboutPage=await fetch(`${base}/a-propos`);const aboutHtml=await aboutPage.text();assert.match(aboutHtml,/Visuel illustratif/);assert.match(aboutHtml,/ferdinand-partner-china\.jpeg/);
  assert.equal((await api('/api/admin/settings',{method:'POST',body:{key:'openingHours',value:'Lundi au vendredi, 9 h à 18 h'}})).status,201);
  assert.equal((await api('/api/admin/settings',{method:'POST',body:{key:'siteTitle',value:'Ferdinand Logistique — Votre partenaire auto'}})).status,201);
  assert.equal((await api('/api/admin/settings',{method:'POST',body:{key:'siteDescription',value:'Véhicules, pièces et logistique selon votre destination.'}})).status,201);
  const contact=await fetch(`${base}/contact`);const contactHtml=await contact.text();assert.match(contactHtml,/contact@ferdinand.example/);assert.match(contactHtml,/Lundi au vendredi/);assert.match(contactHtml,/https:\/\/cdn\.example\/fl\.webp/);
  const updatedHome=await fetch(base);const updatedHomeHtml=await updatedHome.text();assert.match(updatedHomeHtml,/<title>Ferdinand Logistique — Votre partenaire auto<\/title>/);assert.match(updatedHomeHtml,/name="description" content="Véhicules, pièces et logistique selon votre destination\./);assert.doesNotMatch(updatedHomeHtml,/Hong Kong/);
  const quote=await api('/api/public/quotes',{method:'POST',auth:false,body:{name:'Ferdinand Test',country:'Cameroun',city:'Douala',email:'client@example.com',phone:'+237600000000',type:'vehicle',brand:'Toyota',model:'Land Cruiser',yearWanted:'2022',details:'Test de demande de devis',consent:true,formStartedAt:Date.now()-5000}});assert.equal(quote.status,201);const quoteData=await responseJson(quote);reference=quoteData.reference;assert.match(reference,/^FL-/);
  const quoteList=await responseJson(await api('/api/admin/inquiries'));assert.equal(quoteList.length,1);inquiryId=String(quoteList[0].id);assert.equal(quoteList[0].reference,reference);
  const quoteStatus=await api(`/api/admin/inquiries/${inquiryId}`,{method:'PUT',body:{status:'processing'}});assert.equal(quoteStatus.status,200);assert.equal((await responseJson(quoteStatus)).status,'processing');
  const dashboard=await responseJson(await api('/api/admin/dashboard'));assert.equal(dashboard.stats.vehicles,2);assert.equal(dashboard.stats.parts,1);assert.equal(dashboard.stats.inquiries,1);assert.equal(dashboard.stats.newInquiries,0);
  const newsletter=await api('/api/public/newsletter',{method:'POST',auth:false,body:{email:'subscriber@example.com',consent:true}});assert.equal(newsletter.status,503);

  const sitemap=await fetch(`${base}/sitemap.xml`);const sitemapXml=await sitemap.text();assert.equal(sitemap.status,200);assert.match(sitemapXml,/sitemaps\.org\/schemas/);assert.match(sitemapXml,new RegExp(vehicleData.slug));assert.doesNotMatch(sitemapXml,/\/admin/);
  const robots=await fetch(`${base}/robots.txt`);const robotsText=await robots.text();assert.match(robotsText,/Disallow: \/admin/);assert.match(robotsText,/Sitemap:/);
  for(const route of ['/services','/a-propos','/camions','/pieces-detachees','/certifications','/faq','/contact','/devis','/mentions-legales','/confidentialite','/conditions-generales'])assert.equal((await fetch(base+route)).status,200,`${route}\n${serverErrors}`);
  const notFound=await fetch(`${base}/page-absente`);assert.equal(notFound.status,404);assert.match(await notFound.text(),/name="robots" content="noindex, follow"/);
  const invalidOrigin=await fetch(`${base}/api/admin/vehicles`,{method:'POST',headers:{Cookie:cookie,Origin:'https://example.invalid','Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({brand:'Toyota'})});assert.equal(invalidOrigin.status,403);

  const publicNoCertFalse=await fetch(base+'/certifications');assert.match(await publicNoCertFalse.text(),/Document de test/);
  assert.equal((await api(`/api/admin/testimonials/${testimonialId}`,{method:'DELETE'})).status,200);
  assert.equal((await api(`/api/admin/parts/${partId}`,{method:'DELETE'})).status,200);
  assert.equal((await api(`/api/admin/certifications/${certId}`,{method:'DELETE'})).status,200);
  assert.equal((await api(`/api/admin/faqs/${faqId}`,{method:'DELETE'})).status,200);

  await stopServer();startServer();await waitReady();
  const afterRestart=await responseJson(await api('/api/public/vehicles',{auth:false,origin:false}));assert.equal(afterRestart.length,2);assert.equal(afterRestart[0].id,Number(vehicleId));
  const sessionAgain=await api('/api/admin/session',{origin:false});assert.equal(sessionAgain.status,200);
  const logout=await api('/api/admin/logout',{method:'POST'});assert.equal(logout.status,200);
  const loggedOut=await api('/api/admin/session');assert.equal(loggedOut.status,401);
});

