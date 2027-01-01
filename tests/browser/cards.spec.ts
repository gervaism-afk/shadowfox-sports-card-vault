import { test, expect, type Page } from '@playwright/test';
import {inflateSync} from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const userId = '11111111-1111-4111-8111-111111111111';
for (const status of [503, 403, 504, 0]) {
  test('overview recovery for status '+status, async ({page}) => {
    await fixture(page,[row({quantity:7})]);
    let attempts=0, reports=0;
    await page.route('**/api/incidents',route=>{
      if(route.request().headers()['x-vault-event']==='overview') reports++;
      return route.fulfill({status:204});
    });
    await page.route('**/rpc/vault_overview',route=>{
      if(route.request().method()==='OPTIONS') return route.fallback();
      attempts++;
      if(status===503 && attempts===1) return route.fulfill({status,headers:{'access-control-allow-origin':'*'},json:{message:'Unavailable'}});
      if(status===0 && attempts===1) return route.abort('failed');
      if(status===403 || status===504) return route.fulfill({status,headers:{'access-control-allow-origin':'*'},json:{message:'Unavailable'}});
      return route.fallback();
    });
    await page.goto('/');
    if(status===403 || status===504){
      await expect(page.getByText('Retry loading overview')).toBeVisible();
      await expect.poll(()=>reports).toBe(1);
    }else{
      await expect(page.getByLabel('Vault totals')).toContainText('7');
      expect(reports).toBe(0);
    }
    expect(attempts).toBe(status===403 ? 1 : 2);
  });
}
for (const scenario of ['slow', 'retry', 'manual'] as const) {
  test('tracker startup '+scenario, async ({page}) => {
    await fixture(page);
    let attempts=0;
    await page.route('https://shadowfox-tims-tracker.vercel.app/**',route=>{
      const ready=++attempts >= ({slow:1,retry:2,manual:3})[scenario];
      return route.fulfill({contentType:'text/html',body:
        `<script>setTimeout(()=>parent.postMessage({type:"shadowfox-tracker",status:"${ready?'ready':'unavailable'}"},"*"),${scenario==='slow'?21000:50})</script>`});
    });
    await page.goto('/tim-hortons');
    if(scenario==='manual'){
      await expect(page.getByText(/couldn’t finish starting/)).toBeVisible();
      expect(attempts).toBe(2);
      await page.getByRole('button',{name:'Try again',exact:true}).click();
    }
    await expect(page.getByTitle('Tim Hortons hockey card tracker')).toBeVisible({timeout:40000});
    expect(attempts).toBe(({slow:1,retry:2,manual:3})[scenario]);
  });
}

test('Tim Hortons is a private sidebar section with a mobile menu entry', async ({page}) => {
  await fixture(page);
  await page.route('https://shadowfox-tims-tracker.vercel.app/**', route => route.fulfill({
    contentType:'text/html',
    body:'<script>parent.postMessage({type:"shadowfox-tracker",status:"ready"},"*")</script>'
  }));
  await page.goto('/tim-hortons');
  const frame = page.getByTitle('Tim Hortons hockey card tracker');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute('src', /^https:\/\/shadowfox-tims-tracker\.vercel\.app\/\?accountSync=1&vault=[a-f0-9]{64}$/);
  await expect(page.getByLabel('Vault sidebar').getByRole('link',{name:'Tim Horton Collections'})).toHaveAttribute('aria-current','page');
  await page.setViewportSize({width:375,height:820});
  await expect(page.getByLabel('Mobile navigation').getByRole('link',{name:'Tim Horton Collections'})).toBeVisible();
  for (const [width,height] of [[384,730],[360,640],[412,850],[730,384],[640,360]]) {
    await page.setViewportSize({width,height});
    const tracker=await frame.boundingBox();
    const nav=await page.getByLabel('Mobile navigation').boundingBox();
    expect(tracker!.y+tracker!.height, `tracker bottom at ${width}x${height}`).toBeLessThanOrEqual(nav!.y);
    expect(tracker!.x+tracker!.width).toBeLessThanOrEqual(width);
  }
});
const user = { id: userId, email: 'collector@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
function row(patch: Record<string, unknown> = {}) {
  return { id: randomUUID(), user_id: userId, sport: 'Hockey', player: 'Test Player', year: '2023', brand: 'Upper Deck', set_name: '', subset: '', card_number: '', team: '', rookie: false, autograph: false, relic_patch: false, serial_number: '', parallel: '', grading_company: '', grade: '', quantity: 1, estimated_value_cad: 0, notes: '', front_image_url: '', back_image_url: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...patch };
}
async function fixture(page: Page, initial: ReturnType<typeof row>[] = [], account = user) {
  const userId=account.id;
  await page.route('**/api/incidents',route=>route.fulfill({status:204}));
  await page.route('**/api/identify', route => route.fulfill({ status: 503, json: { error: 'AI identification is not configured.' } }));
  await page.route('**/api/catalog?**', route => { const sport=new URL(route.request().url()).searchParams.get('sport');return route.fulfill({json:{sport,teams:sport==='Hockey'?['Montréal Canadiens']:['Toronto Blue Jays'],players:[{name:sport==='Hockey'?'Nick Suzuki':'Vladimir Guerrero Jr.',team:''}],sets:[...(sport==='Hockey'?[{year:'2025-26',brand:'Upper Deck',set:'Series 1',url:'https://upperdeck.com/checklist/2025-26-ud-series-1-checklist/'},{year:'2025-26',brand:'Upper Deck',set:'Series 2',url:'https://example.test/series-2'}]:[{year:'2026',brand:'Topps',set:'Base',url:'https://baseballcardpedia.com/index.php/2026_Topps'}]),{year:sport==='Hockey'?'2026-27':'2026',brand:sport==='Hockey'?'Upper Deck':'Topps',set:sport==='Hockey'?'Tim Hortons':'Chrome',url:'https://example.test/checklist'}],sources:[]}}); });
  const rows = [...initial];
  const checklists:any[]=[];const binders: any[] = []; const memberships: any[] = []; const wants: any[] = []; const transactions: any[] = [];
  const calls: string[] = [];
  const token = [Buffer.from('{"alg":"HS256"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })).toString('base64url'), 'test-only-signature'].join('.');
  await page.addInitScript(({ token, user }) => {
    // Seed once so a full navigation after logout cannot recreate the session.
    const seeded = 'fixture-session-' + user.id;
    if (sessionStorage.getItem(seeded)) return;
    sessionStorage.setItem(seeded, '1');
    localStorage.setItem('sb-127-auth-token', JSON.stringify({ access_token: token, refresh_token: 'fixture-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user }));
  }, { token, user:account });
  await page.route('http://127.0.0.1:54321/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' });
    calls.push(`${request.method()} ${url.pathname}`);
    if (url.pathname === '/auth/v1/user') return route.fulfill({ headers, json: account });
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers, body: '' });
    if (['/rest/v1/card_history','/rest/v1/vault_devices','/rest/v1/vault_recovery','/rest/v1/tims_inventory'].includes(url.pathname)) return route.fulfill({headers,json:[]});
    if(url.pathname==='/rest/v1/rpc/vault_overview')return route.fulfill({headers,json:{
      recent:rows.slice(0,6),total:rows.reduce((n,r)=>n+r.quantity,0),entries:rows.length,
      value:rows.reduce((n,r)=>n+r.quantity*r.estimated_value_cad,0),valued:rows.filter(r=>r.estimated_value_cad>0).length
    }});
    if (url.pathname === '/rest/v1/profiles') return route.fulfill({ headers, json: { role: 'user' } });
    if (url.pathname === '/rest/v1/card_image_cleanup') return route.fulfill({ headers, json: [] });
    if (url.pathname.startsWith('/storage/v1/object/')) return route.fulfill({ headers, json: { Key: url.pathname } });
    if(url.pathname==='/rest/v1/rpc/checked_bulk_update') {
      const body=request.postDataJSON(); const selected=rows.filter(card=>body.card_ids.includes(card.id));
      if(selected.length!==body.card_ids.length)return route.fulfill({status:400,headers,json:{message:'Some selected cards are missing or unavailable.'}});
      for(const card of selected){if(Object.entries(body.changes).some(([key,value])=>(card as any)[key]!==value))(card as any).price_evidence=null;Object.assign(card,body.changes);if(body.target_binder_id&&!memberships.some(item=>item.binder_id===body.target_binder_id&&item.card_id===card.id))memberships.push({binder_id:body.target_binder_id,card_id:card.id,user_id:userId});}
      return route.fulfill({headers,json:selected.length});
    }
    if (url.pathname === '/rest/v1/rpc/increment_card_quantity') {
      const { card_id, amount } = request.postDataJSON();
      const card = rows.find((card) => card.id === card_id)!;
      card.quantity += amount;
      return route.fulfill({ headers, json: card });
    }
    if (['/rest/v1/binders','/rest/v1/binder_cards','/rest/v1/want_list','/rest/v1/card_transactions','/rest/v1/set_checklists'].includes(url.pathname)) {
      const store = url.pathname.endsWith('/set_checklists') ? checklists : url.pathname.endsWith('/binders') ? binders : url.pathname.endsWith('/binder_cards') ? memberships : url.pathname.endsWith('/card_transactions') ? transactions : wants;
      if (request.method() === 'GET') { const offset=Number(url.searchParams.get('offset')||0); const limit=Math.min(Number(url.searchParams.get('limit')||100),100);return route.fulfill({ headers, json: store.slice(offset,offset+limit) }); }
      if (request.method() === 'POST') {
        const body = request.postDataJSON();
        if(Array.isArray(body)){const added=[];for(const value of body){const duplicate=store.some(item=>value.binder_id?item.binder_id===value.binder_id&&item.card_id===value.card_id:item.id===value.id);if(!duplicate){const entry={created_at:new Date().toISOString(),...value};store.push(entry);added.push(entry);}}return route.fulfill({headers,json:added});}
        const entry = { id: randomUUID(), created_at: new Date().toISOString(), ...body };
        if (!store.some(item => entry.binder_id && item.binder_id === entry.binder_id && item.card_id === entry.card_id)) store.push(entry);
        return route.fulfill({ headers, json: entry });
      }
      const matches = (item: any) => ['id','binder_id','card_id'].every(key => !url.searchParams.has(key) || item[key] === url.searchParams.get(key)!.slice(3));
      if (request.method() === 'PATCH') { const entry=store.find(matches);Object.assign(entry,request.postDataJSON());return route.fulfill({headers,json:entry}); }
      if (request.method() === 'DELETE') {
        const deleted=store.filter(matches); for(let i=store.length-1;i>=0;i--)if(matches(store[i]))store.splice(i,1);
        if(store===binders)for(let i=memberships.length-1;i>=0;i--)if(deleted.some(b=>b.id===memberships[i].binder_id))memberships.splice(i,1);
        return route.fulfill({status:204,headers,body:''});
      }
    }
    if (url.pathname === '/rest/v1/rpc/acquire_wanted_card') {
      const body=request.postDataJSON(); const index=wants.findIndex(w=>w.id===body.want_id);const card=wants[index].card_data;
      let acquired=rows.find(r=>r.id===body.existing_card_id);
      if(acquired)acquired.quantity+=card.quantity;
      else {acquired=row({player:card.player,year:card.year,brand:card.brand,set_name:card.set,subset:card.subset,card_number:card.cardNumber,parallel:card.parallel,team:card.team,rookie:card.rookie,autograph:card.autograph,relic_patch:card.relicPatch,serial_number:card.serialNumber,grading_company:card.gradingCompany,grade:card.grade,quantity:card.quantity,notes:card.notes});rows.push(acquired);}
      wants.splice(index,1);return route.fulfill({headers,json:acquired.id});
    }
    if (url.pathname === '/rest/v1/cards') {
      if (request.method() === 'POST') {
        const saved = request.postDataJSON();
        if (Array.isArray(saved)) {
          const added = [];
          for (const card of saved) {
            if (!rows.some(existing => existing.id === card.id)) { rows.unshift(card); added.push(card); }
          }
          return route.fulfill({ headers, json: added });
        }
        const index = rows.findIndex((card) => card.id === saved.id);
        if (index < 0) rows.unshift(saved); else rows[index] = saved;
        return route.fulfill({ headers, json: saved });
      }
      if (request.method() === 'DELETE') {
        const idx=rows.findIndex(card=>'eq.'+card.id===url.searchParams.get('id')&&'eq.'+card.updated_at===url.searchParams.get('updated_at'));
        return route.fulfill({headers,json:idx<0?[]:rows.splice(idx,1)});
      }
      if (request.method() === 'PATCH') {
        const matching = rows.filter(card => card.id === url.searchParams.get('id')?.slice(3) && (!url.searchParams.has('updated_at') || card.updated_at === url.searchParams.get('updated_at')?.slice(3)));
        matching.forEach(card => Object.assign(card, request.postDataJSON()));
        return route.fulfill({ headers, json: matching });
      }
      const offset = Number(url.searchParams.get('offset') || 0);
      const limit = Math.min(Number(url.searchParams.get('limit') || 100), 100);
      const id = url.searchParams.get('id');
      const matching = id?.startsWith('eq.') ? rows.filter(card => card.id === id.slice(3)) : rows;
      return route.fulfill({ headers, json: matching.slice(offset, offset + limit) });
    }
    return route.fulfill({ status: 500, headers, json: { message: `Unexpected fixture request ${url.pathname}` } });
  });
  await page.route('**/api/pricing/sold?*',route=>route.fulfill({json:{status:'complete',matchedCount:0,estimateCad:null,items:[],message:'No confidently matching sales found.'}}));
  return { rows, calls, binders, memberships, wants, transactions,checklists };
}
async function acceptFullPhoto(page:Page) {
 await page.getByRole('button',{name:'Use full photo',exact:true}).click();
 await expect(page.getByRole('dialog',{name:/Crop/})).toHaveCount(0);
}

async function cardImage(page: Page, player = 'CONNOR MCDAVID', year = '2023', brand = 'Upper Deck', number = '201') {
  const url = await page.evaluate(({ player, year, brand, number }) => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 800;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'white'; context.fillRect(0, 0, 1200, 800);
    context.fillStyle = 'black'; context.font = 'bold 60px Arial';
    context.fillText(player, 60, 150); context.fillText(`${year} ${brand}`, 60, 300); context.fillText(`Young Guns #${number}`, 60, 450);
    return canvas.toDataURL('image/png');
  }, { player, year, brand, number });
  return { name: 'card.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}

test('portfolio snapshots persist observed totals and export history without changing cards',async({page})=>{
 const backend=await fixture(page,[row({quantity:3,estimated_value_cad:10})]);
 const snapshots:any[]=[];
 await page.route('**/rest/v1/portfolio_snapshots?*',route=>{const offset=Number(new URL(route.request().url()).searchParams.get('offset')||0);return route.fulfill({json:snapshots.slice(offset,offset+500)});});
 await page.route('**/rest/v1/rpc/capture_portfolio_snapshot',route=>{
  snapshots.splice(0,snapshots.length,{observed_on:'2026-12-04',captured_at:'2026-12-04T19:00:00Z',value_cad:30,copies:3,priced_copies:3,entries:1});
  return route.fulfill({json:null});
 });
 await page.goto('/analytics');
 const panel=page.getByRole('region',{name:'Portfolio history',exact:true});
 await expect(panel).toContainText('No snapshots yet');
 await panel.getByRole('button',{name:'Save today’s snapshot'}).click();
 await expect(panel.getByRole('cell',{name:'$30.00',exact:true})).toBeVisible();
 await page.reload();await expect(panel.getByRole('cell',{name:'$30.00',exact:true})).toBeVisible();
 await panel.getByRole('button',{name:'Save today’s snapshot'}).click();
 await expect(panel.locator('tbody tr')).toHaveCount(1);
 const download=page.waitForEvent('download');await panel.getByRole('button',{name:'Export history CSV'}).click();
 const file=await download;expect(await readFile((await file.path())!,'utf8')).toContain('2026-12-04,30,3,3,1');
 expect(backend.rows[0].quantity).toBe(3);expect(backend.rows[0].estimated_value_cad).toBe(10);
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('seller and grading calculators include shipping fees and raw comparison',async({page})=>{
 await fixture(page);await page.goto('/transactions');
 await page.getByLabel('Combined market comps (CAD)',{exact:true}).fill('100');
 await page.getByLabel('Estimated platform fee (%)',{exact:true}).fill('10');
 await page.getByLabel('Tracked shipping paid by seller (CAD)',{exact:true}).fill('5');
 await expect(page.getByText(/Suggested asking price:.*70.00.*Estimated fees:.*7.00.*Net proceeds:.*58.00/)).toBeVisible();
 await page.getByLabel('Raw card value (CAD)',{exact:true}).fill('20');
 await page.getByLabel('Grading fee (CAD)',{exact:true}).fill('15');
 await page.getByLabel('Allocated round-trip shipping (CAD)',{exact:true}).fill('5');
 await page.getByLabel('Selling fee (%)',{exact:true}).fill('10');
 await page.getByLabel('Estimated grade 10 sale (CAD)',{exact:true}).fill('100');
 await expect(page.getByText(/Break-even gross sale:.*44.44/)).toBeVisible();
 await expect(page.getByText(/Gain versus raw sale:.*52.00/)).toBeVisible();
 await page.getByLabel('Selling fee (%)',{exact:true}).fill('100');
 await expect(page.getByText('Enter raw value, grading fee and valid nonnegative costs. Selling fee must be below 100%.')).toBeVisible();
});

test('market research uses reviewed automatic sales from saved cards without changing inventory',async({page})=>{
 const card=row({player:'Market test',quantity:2,estimated_value_cad:9});const backend=await fixture(page,[card]);
 await page.route('**/api/pricing/sold?*',route=>route.fulfill({json:{status:'complete',matchedCount:1,estimateCad:20,checkedAt:'2026-12-04T19:00:00Z',items:[{title:'Reviewed market test',url:'https://www.ebay.ca/itm/123',amount:20,currency:'CAD',soldAt:'2026-12-01',excludedReason:null}]}}));
 await page.goto('/market');await page.getByLabel('Research a saved card').selectOption(card.id);
 const panel=page.getByRole('region',{name:'Automatic sold prices'});await panel.getByText('Review sold listings and excluded matches',{exact:true}).click();
 await panel.getByRole('checkbox',{name:'Use sale 1'}).check();await panel.getByRole('button',{name:'Use selected sales for research'}).click();
 await expect(page.getByText('Median reviewed sales:')).toContainText('$20.00 CAD');
 expect(backend.rows[0].estimated_value_cad).toBe(9);expect(backend.rows[0].quantity).toBe(2);
 await page.getByLabel('Player',{exact:true}).fill('Different identity');await expect(panel).toHaveCount(0);
});

test('real local OCR, sold-price estimate, save, and collection navigation', async ({ page }) => {
  const backend = await fixture(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const externalOcr: string[] = [];
  page.on('request', (request) => { if (/jsdelivr|tessdata|projectnaptha/.test(request.url())) externalOcr.push(request.url()); });
  await page.goto('/scan');
  await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await page.getByRole('button', { name: 'Identify Card', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save Card', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Player', { exact: true })).toHaveValue('Connor Mcdavid', { timeout: 60000 });
  await expect.poll(()=>backend.calls.filter(c=>c.endsWith('/rpc/beta_scan_complete')).length).toBe(1);
  await expect(page.getByLabel('Year', { exact: true })).toHaveValue('2023');
  await expect(page.getByLabel('Brand', { exact: true })).toHaveValue('Upper Deck');
  await expect(page.getByLabel('Card Number', { exact: true })).toHaveValue('201');
  if (await page.getByText('Pricing & market research · optional', {exact:true}).count()) await page.getByText('Pricing & market research · optional', {exact:true}).click();
  await page.getByText('Estimate from sold prices', { exact: true }).click();
  await page.getByText('Or enter confirmed CAD prices', { exact: true }).click();
  await page.getByLabel('Sold prices in CAD').fill('20\n30\n25');
  await page.getByRole('button', { name: 'Apply Estimate' }).click();
  await expect(page.getByLabel('Estimated Value CAD')).toHaveValue('25');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/shadowfox-scan-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: '/tmp/shadowfox-scan-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Save Card', exact: true }).click();
  await expect(page).toHaveURL(/\/collection$/);
  expect(backend.rows).toHaveLength(1);
  expect(backend.rows[0].estimated_value_cad).toBe(25);
  expect(backend.rows[0].front_image_url).toContain('/storage/v1/object/public/card-images/');
  expect(externalOcr).toEqual([]);
  expect(errors).toEqual([]);
});

test('a second scan clears previous values; duplicate quantity uses atomic RPC', async ({ page }) => {
  const backend = await fixture(page, [row({ player: 'John Smith', year: '2024', brand: 'Topps', card_number: '100', subset: 'Young Guns', sport: 'Hockey', rookie: true })]);
  await page.goto('/scan');
  await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await page.getByRole('button', { name: 'Identify Card', exact: true }).click();
  await expect(page.getByLabel('Player', { exact: true })).toHaveValue('Connor Mcdavid', { timeout: 60000 });
  await expect(page.getByRole('button', { name: 'Save Card', exact: true })).toBeEnabled();
  await page.getByLabel('Notes', { exact: true }).fill('Old scan notes');
  await page.getByLabel('Estimated Value CAD').fill('999');
  await page.getByLabel('Upload front image').setInputFiles(await cardImage(page, 'JOHN SMITH', '2024', 'Topps', '100'));await acceptFullPhoto(page);
  await page.getByRole('button', { name: 'Identify Card', exact: true }).click();
  await expect(page.getByLabel('Player', { exact: true })).toHaveValue('John Smith', { timeout: 60000 });
  await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Estimated Value CAD')).toHaveValue('0');
  await page.getByRole('button', { name: 'Save Card', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add to Existing Quantity' })).toBeVisible();
  await page.getByRole('button', { name: 'Add to Existing Quantity' }).click();
  await expect(page).toHaveURL(/\/collection$/);
  expect(backend.rows[0].quantity).toBe(2);
  expect(backend.calls).toContain('POST /rest/v1/rpc/increment_card_quantity');
  expect(backend.calls).not.toContain('POST /rest/v1/cards');
});

test('collection totals and JSON export include rows beyond the API cap', async ({ page }) => {
  const backend = await fixture(page, Array.from({ length: 1105 }, (_, index) => row({ player: `Player ${index}`, estimated_value_cad: 1 })));
  await page.goto('/collection');
  await expect(page.locator('.kpiValue').first()).toHaveText('1105');
  const downloaded = page.waitForEvent('download');
  await page.getByText('Print & export', { exact: true }).click();
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const file = await downloaded;
  const exported = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(exported).toHaveLength(1105);
  expect(backend.calls.filter((call) => call === 'GET /rest/v1/cards').length).toBeGreaterThan(11);
});

test('invalid image reports a useful error and leaves manual entry usable', async ({ page }) => {
  await fixture(page);
  await page.goto('/scan');
  await page.getByLabel('Upload front image').setInputFiles({ name: 'file.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(page.getByText('Choose a JPEG, PNG, or WebP image.')).toBeVisible();
  await page.getByRole('link',{name:'Enter manually',exact:true}).click();
  await expect(page.getByRole('button', { name: 'Save Card', exact: true })).toBeEnabled();
});


test('AI fills editable details, combines front and back, and saves corrections', async ({ page }) => {
  const backend = await fixture(page);
  const requests: any[] = [];
  await page.route('**/api/identify', async route => {
    requests.push(route.request().postDataJSON());
    expect(route.request().headers().authorization).toContain('Bearer ');
    await route.fulfill({ json: { fields: { sport: 'Hockey', player: 'Connor McDavid', year: '2023-24', brand: 'Upper Deck', set: 'Series One', subset: 'Young Guns', cardNumber: '201', parallel: requests.length > 1 ? 'Clear Cut' : null }, warnings: ['Confirm the parallel using the back photo.'], evidence: 'Visible Young Guns #201' } });
  });
  await page.goto('/scan');
  await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await page.getByRole('button', { name: 'Identify Card', exact: true }).click();
  await expect(page.getByLabel('Player', { exact: true })).toHaveValue('Connor McDavid');
  await expect(page.getByLabel('Set', { exact: true })).toHaveValue('Series One');
  await expect(page.getByText('Confirm the parallel using the back photo.')).toBeVisible();
  await page.getByLabel('Upload back image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await page.getByRole('button', { name: 'Identify Card' }).click();
  await expect(page.getByLabel('Parallel', { exact: true })).toHaveValue('Clear Cut');
  expect(requests[1].frontImage).toMatch(/^data:image/);
  expect(requests[1].backImage).toMatch(/^data:image/);
  await page.getByLabel('Year', { exact: true }).fill('2022-23');
  await page.getByRole('button', { name: 'Save Card', exact: true }).click();
  await expect(page).toHaveURL(/\/collection$/);
  expect(backend.rows[0].year).toBe('2022-23');
  expect(backend.rows[0].set_name).toBe('Series One');
});


test('130point pasted prices require review, convert USD to CAD, and persist an edited estimate', async ({ page }) => {
  const backend = await fixture(page);
  await page.route('**/api/identify', route => route.fulfill({ json: { fields: { sport: 'Hockey', player: 'Connor McDavid', year: '2015-16', brand: 'Upper Deck', set: 'Series One', subset: 'Young Guns', cardNumber: '201', gradingCompany: 'PSA', grade: '9' }, warnings: [], evidence: 'Synthetic test' } }));
  await page.route('**/api/pricing/exchange-rate', route => route.fulfill({ json: { rate: 1.4, date: new Date().toISOString().slice(0, 10), source: 'Bank of Canada' } }));
  await page.goto('/scan');
  await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await page.getByRole('button', { name: 'Identify Card', exact: true }).click();
  await expect(page.getByLabel('Player', { exact: true })).toHaveValue('Connor McDavid');
  if (await page.getByText('Pricing & market research · optional', {exact:true}).count()) await page.getByText('Pricing & market research · optional', {exact:true}).click();
  await page.getByText('Estimate from sold prices', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open 130point' })).toHaveAttribute('href', 'https://130point.com/sales/');
  await expect(page.getByLabel('Card search text')).toHaveValue(/PSA 9$/);
  await page.getByLabel('Paste sold results').fill('Matching card\nSold price: US $20.00\nShipping: US $5.00\nSold price: CAD $42.00\nAsking price: US $500.00');
  await page.getByRole('button', { name: 'Review Pasted Prices' }).click();
  await expect(page.getByRole('checkbox', { name: 'Include USD 20.00', exact: true })).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Calculate Selected Prices' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Include USD 20.00', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Include CAD 42.00', exact: true }).check();
  await page.getByRole('button', { name: 'Calculate Selected Prices' }).click();
  await expect(page.getByText('Suggested value:', { exact: false })).toContainText('$35.00 CAD');
  await expect(page.getByText(/Bank of Canada rate dated/)).toBeVisible();
  await page.getByRole('button', { name: 'Apply Selected Estimate' }).click();
  await expect(page.getByLabel('Estimated Value CAD')).toHaveValue('35');
  await page.getByLabel('Estimated Value CAD').fill('34');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/shadowfox-sold-review-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Save Card', exact: true }).click();
  await expect(page).toHaveURL(/\/collection$/);
  expect(backend.rows[0].estimated_value_cad).toBe(34);
});

test('gallery filters and card display preserve edits, cancel, and saved values on phones', async ({ page }) => {
  const front = `http://127.0.0.1:54321/storage/v1/object/public/card-images/${userId}/front/gallery.png`;
  const image = await cardImage(page);
  const hockey = row({ player: 'Gallery Hockey', front_image_url: front, grading_company: 'PSA', grade: '9', rookie: true, estimated_value_cad: 40 });
  const backend = await fixture(page, [hockey, row({ player: 'Gallery Baseball', sport: 'Baseball' }), row({ player: 'Another Hockey' })]);
  await page.route(front.replace('/public/','/'), route => route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,x-client-info,x-supabase-api-version,content-type,cache-control,pragma'},contentType:'image/png', body: image.buffer }));
  await page.goto('/collection');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(3);
  await expect(page.locator('.vaultCardWell img')).toHaveCSS('object-fit', 'contain');
  await expect(page.locator('main h1')).toHaveCount(1);
  await page.getByRole('button', { name: 'Baseball', exact: true }).click();
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'View Gallery Baseball', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByText('Filters', { exact: true }).click();
  await page.getByLabel('Grading', { exact: true }).selectOption('yes');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search your collection' }).fill('Gallery Hockey');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(1);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.locator('table tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.locator('.vaultAdvancedFilters summary').click();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width <= 900) await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
    else await expect(page.getByRole('navigation', { name: 'Vault navigation' })).toBeVisible();
    if (width === 1280) await page.screenshot({ path: '/tmp/shadowfox-redesign-collection-desktop.png', fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator('.vaultCardGrid').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/shadowfox-redesign-collection-mobile.png', fullPage: true });
  await page.getByRole('link', { name: 'View Gallery Hockey', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gallery Hockey', level: 1 })).toBeVisible();
  await expect(page.locator('.detailImageStage img')).toHaveCSS('object-fit', 'contain');
  await expect(page.getByLabel('Player', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByText('No back image added', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit card', exact: true }).click();
  await page.getByLabel('Replace front image').focus();
  await expect(page.getByLabel('Replace front image')).toBeFocused();
  await page.getByLabel('Replace front image').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid image') });
  await expect(page.getByText('Choose a JPEG, PNG, or WebP image.', { exact: true })).toBeVisible();
  await page.getByLabel('Player', { exact: true }).fill('Unsaved draft');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gallery Hockey', level: 1 })).toBeVisible();
  expect(backend.calls).not.toContain('POST /rest/v1/cards');
  await page.getByRole('button', { name: 'Edit card', exact: true }).click();
  await page.getByLabel('Notes', { exact: true }).fill('Verified edit after the redesign');
  await page.getByLabel('Estimated Value CAD').fill('45');
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  expect(backend.rows.find(card => card.id === hockey.id)?.estimated_value_cad).toBe(45);
  expect(backend.rows.find(card => card.id === hockey.id)?.notes).toBe('Verified edit after the redesign');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Insights', exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await expect(page.locator('main h1')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Insights', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('signed-out navigation and keyboard sign-in stay usable', async ({ page }) => {
  let submitted = false;
  await page.route('http://127.0.0.1:54321/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '' });
    submitted = true;
    return route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { error: 'invalid_grant', error_description: 'Invalid login credentials' } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Account menu' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await page.getByLabel('Email', { exact: true }).fill('collector@example.test');
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await expect(page.getByRole('status')).toContainText('Invalid login credentials');
  expect(submitted).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/shadowfox-redesign-login-mobile.png', fullPage: true });
});

test('sign out on all devices returns to the homepage', async ({page}) => {
  await fixture(page);
  await page.goto('/account');
  await page.getByRole('button', {name:'Sign out on all devices'}).click();
  await expect(page).toHaveURL('http://127.0.0.1:3001/');
  await expect(page.getByRole('link', {name:'Sign in',exact:true})).toBeVisible();
});

test('account navigation shows Admin only for the verified role and logs out', async ({ page }) => {
  await fixture(page);
  await page.goto('/collection');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Account menu' })).toHaveAttribute('aria-expanded', 'false');
  await page.route('**/rest/v1/profiles?**', route => route.fulfill({ json: { role: 'admin' }, headers: { 'access-control-allow-origin': '*' } }));
  await page.reload();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Log Out', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:3001/');
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Account menu' })).toHaveCount(0);
});

test('photos wait for one combined identification and stopped scans cannot overwrite manual edits', async ({ page }) => {
  await fixture(page);
  let calls = 0;
  let release: (() => void) | undefined;
  await page.route('**/api/identify', async route => {
    calls++;
    const body = route.request().postDataJSON();
    expect(body.frontImage).toMatch(/^data:image/);
    expect(body.backImage).toMatch(/^data:image/);
    await new Promise<void>(resolve => { release = resolve; });
    await route.fulfill({ json: { fields: { player: 'Stale result' }, warnings: [], evidence: '' } }).catch(() => {});
  });
  await page.goto('/scan');
  await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await expect(page.getByText('Front photo ready.', { exact: false })).toBeVisible();
  const frontBefore = await page.getByRole('img', { name: 'Front preview' }).getAttribute('src');
  await expect(page.getByLabel('Take back card photo')).toHaveAttribute('capture', 'environment');
  await page.getByLabel('Take back card photo').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
  await expect(page.getByRole('img', { name: 'Front preview' })).toHaveAttribute('src', frontBefore!);
  await expect(page.getByText('Back photo ready.', { exact: false })).toBeVisible();
  expect(calls).toBe(0);
  const requested = page.waitForRequest('**/api/identify');
  await page.getByRole('button', { name: 'Identify Card', exact: true }).click();
  await requested;
  await page.getByRole('button', { name: 'Stop identification' }).click();
  await expect(page.getByLabel('Player', { exact: true })).toBeEnabled();
  await page.getByLabel('Player', { exact: true }).fill('Manual correction');
  release?.();
  await expect(page.getByLabel('Player', { exact: true })).toHaveValue('Manual correction');
  await expect(page.getByRole('img', { name: 'Front preview' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Back preview' })).toBeVisible();
  expect(calls).toBe(1);
});

test('collection PDF downloads all paginated cards or the chosen filtered subset', async ({ page }) => {
  const records = Array.from({ length: 1105 }, (_, i) => row({ player: `PDF Player ${i}`, year: '2021-22', brand: 'Upper Deck', set_name: 'MVP', card_number: String(i + 1), quantity: 2 }));
  await fixture(page, records);
  await page.goto('/collection');
  await expect(page.locator('.kpiValue').first()).toHaveText('2210');
  await page.getByText('Print & export', { exact: true }).click();
  await page.getByRole('button', { name: 'Print / PDF', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  const file = await downloaded;
  const pdf = (await readFile((await file.path())!)).toString('latin1');
  expect(pdf.startsWith('%PDF')).toBe(true);
  expect((pdf.match(/\/FT \/Btn/g) || []).length).toBe(1105);
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('searchbox', { name: 'Search your collection' }).fill('PDF Player 1104');
  await page.getByRole('button', { name: 'Print / PDF', exact: true }).click();
  await page.getByLabel('Cards to include').selectOption('filtered');
  await page.getByLabel('Paper size').selectOption('a4');
  const subsetDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  const subset = (await readFile((await (await subsetDownload).path())!)).toString('latin1');
  expect((subset.match(/\/FT \/Btn/g) || []).length).toBe(1);
});

test('binders add, rename, print, and remove cards without deleting inventory', async ({ page }) => {
  const backend=await fixture(page,[row({player:'Nick Suzuki',year:'2021-22',brand:'Upper Deck',set_name:'MVP',card_number:'87'})]);
  await page.goto('/binders');
  await page.getByLabel('New binder name').fill('Canadiens');
  await page.getByRole('button',{name:'Create binder',exact:true}).click();
  await expect(page.getByLabel('Choose binder')).toContainText('Canadiens');
  await page.getByText('Add or remove cards',{exact:true}).click();
  await page.getByRole('checkbox',{name:'Include Nick Suzuki 2021-22 #87'}).check();
  await expect(page.getByRole('link',{name:'View Nick Suzuki',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Rename binder',exact:true}).click();
  await page.getByLabel('Binder name',{exact:true}).fill('My hockey favorites');
  await page.getByRole('button',{name:'Save binder name',exact:true}).click();
  await expect(page.getByLabel('Choose binder')).toContainText('My hockey favorites');
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:'Print / PDF',exact:true}).click();
  await page.getByRole('button',{name:'Download PDF',exact:true}).click();
  expect((await downloaded).suggestedFilename()).toBe('shadowfox-binder-checklist.pdf');
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Delete binder',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Start your first binder.',exact:true})).toBeVisible();
  expect(backend.rows).toHaveLength(1);expect(backend.memberships).toHaveLength(0);
});

test('wanted cards edit and print separately, then acquire once or merge owned quantity', async ({ page }) => {
  const backend=await fixture(page);
  await page.goto('/want-list');
  await page.getByRole('button',{name:'Add wanted card',exact:true}).click();
  await page.getByLabel('Player',{exact:true}).fill('Nick Suzuki');
  await page.getByLabel('Year',{exact:true}).fill('2021-22');
  await page.getByLabel('Brand',{exact:true}).fill('Upper Deck');
  await page.getByLabel('Set',{exact:true}).fill('MVP');
  await page.getByLabel('Card Number',{exact:true}).fill('87');
  await page.getByLabel('Desired quantity',{exact:true}).fill('2');
  await page.getByRole('button',{name:'Save wanted card',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Nick Suzuki',exact:true})).toBeVisible();
  expect(backend.rows).toHaveLength(0);expect(backend.wants).toHaveLength(1);
  await page.getByRole('button',{name:'Edit wanted card',exact:true}).click();
  await page.getByLabel('Parallel',{exact:true}).fill('Silver Script');
  await page.getByRole('button',{name:'Save wanted card',exact:true}).click();
  await expect(page.getByText(/#87.*Silver Script/)).toBeVisible();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:'Print / PDF',exact:true}).click();
  await expect(page.getByRole('checkbox',{name:'Include saved CAD estimates'})).toHaveCount(0);
  await page.getByRole('button',{name:'Download PDF',exact:true}).click();
  expect((await downloaded).suggestedFilename()).toBe('shadowfox-want-list.pdf');
  await page.getByRole('button',{name:'Move to collection',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Moved to your collection.');
  expect(backend.wants).toHaveLength(0);expect(backend.rows).toHaveLength(1);expect(backend.rows[0].quantity).toBe(2);
  await page.getByRole('button',{name:'Add wanted card',exact:true}).click();
  for(const [label,value] of [['Player','Nick Suzuki'],['Year','2021-22'],['Brand','Upper Deck'],['Set','MVP'],['Card Number','87'],['Parallel','Silver Script']])await page.getByLabel(label,{exact:true}).fill(value);
  await page.getByRole('button',{name:'Save wanted card',exact:true}).click();
  await page.getByRole('button',{name:'Move to collection',exact:true}).click();
  await page.getByRole('button',{name:'Add to existing quantity',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Quantity added');
  expect(backend.rows).toHaveLength(1);expect(backend.rows[0].quantity).toBe(3);expect(backend.wants).toHaveLength(0);
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});


test('purchase and sale ledger distinguishes unknown costs, edits profit, exports and preserves inventory', async ({page}) => {
  const backend=await fixture(page,[row({player:'Financial test card',quantity:2})]);
  await page.goto('/transactions');
  await page.getByRole('button',{name:'Record transaction',exact:true}).click();
  await page.getByLabel('Type',{exact:true}).selectOption('sale');
  await page.getByLabel('Link to a collection card (optional)',{exact:true}).selectOption(backend.rows[0].id);
  await page.getByLabel('Total sale price (CAD)',{exact:true}).fill('25');
  await page.getByLabel('Selling fees & shipping paid (CAD)',{exact:true}).fill('5.25');
  await page.getByRole('button',{name:'Save transaction',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Transaction saved'})).toBeVisible();
  await expect(page.locator('.transactionStats')).toContainText('1 awaiting costs');
  expect(backend.rows[0].quantity).toBe(2);
  expect(backend.transactions[0].cost_cents).toBeNull();
  await page.getByRole('button',{name:'Edit transaction',exact:true}).click();
  await page.getByLabel('Cost of all cards sold (CAD)',{exact:true}).fill('10');
  await page.getByRole('button',{name:'Save transaction',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Transaction saved'})).toBeVisible();
  await expect(page.locator('.transactionStats')).toContainText('$9.75');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export CSV',exact:true}).click();
  expect((await download).suggestedFilename()).toBe('shadowfox-purchases-sales.csv');
  await page.reload();
  await expect(page.locator('.transactionStats')).toContainText('$9.75');
  for(const width of [320,390,768,1280]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Delete transaction',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Transaction deleted'})).toBeVisible();
  expect(backend.transactions).toHaveLength(0);expect(backend.rows[0].quantity).toBe(2);
});

test('collection backup previews matching cards, restores missing variants and skips a repeated import', async ({page}) => {
  const owned=row({player:'Nick Suzuki',year:'2021-22',brand:'Upper Deck',set_name:'MVP',card_number:'87',parallel:'Silver Script',quantity:5,notes:'Keep my current details'});
  const backend=await fixture(page,[owned]);
  const source={id:randomUUID(),sport:'Hockey',player:'Nick Suzuki',year:'2021-22',brand:'Upper Deck',set:'MVP',cardNumber:'87',parallel:'Silver Script',quantity:99,estimatedValueCad:3,notes:'Old backup notes'};
  const file={name:'collection-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'shadowfox-collection-backup',version:1,exportedAt:'2026-10-02T00:00:00Z',cards:[source,{...source,id:randomUUID(),parallel:'Gold Script',quantity:2,user_id:'not-the-current-user'}]}))};
  await page.goto('/backup');
  await expect(page.getByLabel('Collection backup file',{exact:true})).toBeEnabled();await page.getByLabel('Collection backup file',{exact:true}).setInputFiles(file);
  await expect(page.getByRole('heading',{name:'Review your backup',exact:true})).toBeVisible();
  await expect(page.locator('.backupCounts')).toContainText('1 to add');
  expect(backend.rows).toHaveLength(1);
  await page.getByRole('button',{name:'Restore 1 missing entry',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Restore complete');
  expect(backend.rows).toHaveLength(2);expect(backend.rows.find(r=>r.id===owned.id)?.quantity).toBe(5);
  expect(backend.rows.find(r=>r.parallel==='Gold Script')?.quantity).toBe(2);
  expect(backend.rows.find(r=>r.parallel==='Gold Script')?.user_id).toBe(userId);
  await expect(page.getByLabel('Collection backup file',{exact:true})).toBeEnabled();await page.getByLabel('Collection backup file',{exact:true}).setInputFiles(file);
  await expect(page.locator('.backupCounts')).toContainText('0 to add');
  await expect(page.getByRole('button',{name:'All entries already in your collection',exact:true})).toBeDisabled();
  await page.getByLabel('Include card photos',{exact:true}).uncheck();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download collection backup',exact:true}).click();
  expect((await download).suggestedFilename()).toMatch(/^shadowfox-collection-backup-/);
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('damaged embedded photos and invalid JSON cannot enable restore or write cards',async({page})=>{
  const backend=await fixture(page);await page.goto('/backup');
  const invalid={sport:'Hockey',player:'Damaged photo',quantity:1,frontImage:'data:image/png;base64,AAAA'};
  await expect(page.getByLabel('Collection backup file',{exact:true})).toBeEnabled();await page.getByLabel('Collection backup file',{exact:true}).setInputFiles({name:'damaged.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([invalid]))});
  await expect(page.locator('.workflowNotice[role=alert]')).toContainText('damaged or unreadable');
  await expect(page.getByRole('heading',{name:'Review your backup',exact:true})).toHaveCount(0);expect(backend.rows).toHaveLength(0);
  await expect(page.getByLabel('Collection backup file',{exact:true})).toBeEnabled();await page.getByLabel('Collection backup file',{exact:true}).setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('not json')});
  await expect(page.locator('.workflowNotice[role=alert]')).toContainText('not valid JSON');expect(backend.rows).toHaveLength(0);
});

test('interrupted restore retains saved cards and safely resumes without changing their quantities',async({page})=>{
  const backend=await fixture(page);let fail=true;
  await page.route('**/rest/v1/cards*',async route=>{
    if(route.request().method()==='POST'&&route.request().postDataJSON().player==='Second restored card'&&fail)return route.fulfill({status:503,json:{message:'Temporary connection failure'},headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
    return route.fallback();
  });
  const file={name:'resume.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([
    {id:randomUUID(),sport:'Hockey',player:'First restored card',quantity:2},
    {id:randomUUID(),sport:'Hockey',player:'Second restored card',quantity:3}
  ]))};
  await page.goto('/backup');await expect(page.getByLabel('Collection backup file',{exact:true})).toBeEnabled();await page.getByLabel('Collection backup file',{exact:true}).setInputFiles(file);
  await page.getByRole('button',{name:'Restore 2 missing entries',exact:true}).click();
  await expect(page.locator('.workflowNotice[role=alert]')).toContainText('1 entries were added');
  expect(backend.rows).toHaveLength(1);const savedId=backend.rows[0].id;
  fail=false;await expect(page.getByLabel('Collection backup file',{exact:true})).toBeEnabled();await page.getByLabel('Collection backup file',{exact:true}).setInputFiles(file);
  await page.getByRole('button',{name:'Restore 1 missing entry',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Restore complete');
  expect(backend.rows).toHaveLength(2);expect(backend.rows.find(r=>r.id===savedId)?.quantity).toBe(2);
});


test('combined filters constrain CSV, JSON and printable PDF, with explicit all-collection override',async({page})=>{
  await fixture(page,[row({player:'Nick Suzuki',team:'Montréal Canadiens',brand:'Upper Deck',year:'2021-22',set_name:'MVP',parallel:'Silver',quantity:2}),row({player:'Nick Suzuki',team:'Montréal Canadiens',brand:'Upper Deck',year:'2021-22',set_name:'MVP',parallel:'Gold'}),row({player:'Other Player',team:'Toronto Maple Leafs',brand:'Topps',year:'2026',set_name:'Chrome'})]);
  await page.goto('/collection');await page.getByText('Filters',{exact:true}).click();
  for(const [label,value] of [['Player','Nick Suzuki'],['Team','Montréal Canadiens'],['Brand','Upper Deck'],['Year','2021-22'],['Set','MVP'],['Variation / parallel','Silver']])await page.getByLabel(label,{exact:true}).selectOption(value);
  await page.getByText('Print & export',{exact:true}).click();
  await expect(page.getByLabel('Export scope')).toHaveValue('filtered');
  let pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export JSON',exact:true}).click();let file=await pending;let data=JSON.parse(await readFile((await file.path())!,'utf8'));expect(data).toHaveLength(1);expect(data[0].parallel).toBe('Silver');
  pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export CSV',exact:true}).click();file=await pending;let csv=await readFile((await file.path())!,'utf8');expect(csv).toContain('Silver');expect(csv).not.toContain('Gold');expect(csv).not.toContain('Other Player');
  await page.getByRole('button',{name:'Print / PDF',exact:true}).click();await expect(page.getByLabel('Cards to include')).toHaveValue('filtered');pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download PDF',exact:true}).click();file=await pending;let pdf=(await readFile((await file.path())!)).toString('latin1');expect((pdf.match(/\/FT \/Btn/g)||[])).toHaveLength(1);
  await page.getByLabel('Export scope').selectOption('all');pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export JSON',exact:true}).click();file=await pending;expect(JSON.parse(await readFile((await file.path())!,'utf8'))).toHaveLength(3);
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('manual card suggestions cover both sports, keyboard choices and custom corrections',async({page})=>{
  await fixture(page);await page.goto('/manual');
  await page.getByText('Variation & grading · optional',{exact:true}).click();
  await page.getByLabel('Player',{exact:true}).fill('Nick');await page.getByRole('option',{name:'Nick Suzuki',exact:true}).click();
  await page.getByLabel('Brand',{exact:true}).fill('Upper Deck');await page.getByLabel('Year',{exact:true}).fill('2026');await page.getByLabel('Set',{exact:true}).fill('Series 2');await page.getByRole('option',{name:/^Series 2/}).click();await expect(page.getByLabel('Year',{exact:true})).toHaveValue('2025-26');await page.getByLabel('Subset',{exact:true}).fill('Young');await page.getByRole('option',{name:'Young Guns Common term · verify on your card',exact:true}).click();await page.getByLabel('Parallel',{exact:true}).fill('High');await page.getByRole('option',{name:/^High Gloss/}).click();await expect(page.getByLabel('Parallel',{exact:true})).toHaveValue('High Gloss');await page.getByLabel('Year',{exact:true}).fill('2026-27');await page.getByLabel('Set',{exact:true}).fill('Tim');await page.getByRole('option',{name:'Tim Hortons',exact:false}).click();await expect(page.getByLabel('Set',{exact:true})).toHaveValue('Tim Hortons');
  await page.getByLabel('Team',{exact:true}).fill('Mont');await page.getByLabel('Team',{exact:true}).press('ArrowDown');await page.getByLabel('Team',{exact:true}).press('Enter');await expect(page.getByLabel('Team',{exact:true})).toHaveValue('Montréal Canadiens');
  await page.getByLabel('Sport',{exact:true}).selectOption('Baseball');await page.getByLabel('Year',{exact:true}).fill('2026');await page.getByLabel('Brand',{exact:true}).fill('Topps');await page.getByLabel('Player',{exact:true}).fill('Vladimir');await page.getByRole('option',{name:'Vladimir Guerrero Jr.',exact:true}).click();await page.getByLabel('Set',{exact:true}).fill('Chr');await page.getByRole('option',{name:'Chrome',exact:false}).click();
  await page.getByLabel('Set',{exact:true}).fill('My unlisted set');await page.getByLabel('Parallel',{exact:true}).fill('Custom variation');await page.getByLabel('Notes',{exact:true}).click();await expect(page.getByLabel('Set',{exact:true})).toHaveValue('My unlisted set');
  await page.setViewportSize({width:320,height:850});await page.getByRole('button',{name:'Show brand suggestions'}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


test('set checklists persist, exclude variants, print missing cards and update when acquired without changing other cards',async({page})=>{
 page.setDefaultTimeout(10000);const records=[row({player:'Owned one',year:'2025-26',set_name:'Series 1',card_number:'1',quantity:2}),row({player:'Owned two',year:'2025-26',set_name:'Series 1',card_number:'2'}),row({player:'Different parallel',year:'2025-26',set_name:'Series 1',card_number:'3',parallel:'High Gloss'}),row({player:'Outside checklist',year:'2025-26',set_name:'Series 1',card_number:'99'})];const backend=await fixture(page,records);
 await page.goto('/sets');await page.getByText('Advanced: custom checklist',{exact:true}).click();await page.getByRole('button',{name:'Create checklist',exact:true}).click();await page.getByLabel('Use a set from your collection',{exact:true}).selectOption({label:'Hockey · 2025-26 · Upper Deck · Series 1'});await page.getByLabel('Checklist name',{exact:true}).fill('Test base set');await page.getByLabel('Last card number',{exact:true}).fill('3');await page.getByRole('button',{name:'Save checklist',exact:true}).click();await expect(page.getByText('67% complete',{exact:true})).toBeVisible();expect(backend.checklists).toHaveLength(1);await expect(page.getByText('2 of 3 card numbers owned',{exact:true})).toBeVisible();await expect(page.getByText(/1 matching collection entries/)).toBeVisible();
 await page.getByLabel('Show',{exact:true}).selectOption('duplicates');await expect(page.locator('.setChecklistRows li')).toHaveCount(1);await expect(page.locator('.setChecklistRows')).toContainText('#1');await expect(page.locator('.setChecklistRows')).toContainText('Qty 2');await page.getByLabel('Show',{exact:true}).selectOption('missing');await expect(page.locator('.setChecklistRows li')).toHaveCount(1);await expect(page.locator('.setChecklistRows')).toContainText('#3');
 await page.getByText('Checklist tools',{exact:true}).click();await page.getByRole('button',{name:'Edit checklist',exact:true}).click();await page.getByLabel('Or paste specific card numbers',{exact:true}).fill('1 | Owned one\n2 | Owned two\n3 | Missing Player | Missing Team');await page.getByRole('button',{name:'Save checklist',exact:true}).click();await expect(page.getByRole('button',{name:'Save checklist',exact:true})).not.toBeVisible();await page.reload();await expect(page.getByText('67% complete',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Print / PDF',exact:true}).click();let pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download PDF',exact:true}).click();const pdf=(await readFile((await(await pending).path())!)).toString('latin1');expect((pdf.match(/\/FT \/Btn/g)||[])).toHaveLength(1);const stream=/stream\n([\s\S]*?)\nendstream/.exec(pdf)!;const content=inflateSync(Buffer.from(stream[1],'latin1')).toString('latin1');expect(content.includes('Missing Player')).toBe(true);expect(content.includes('Owned one')).toBe(false);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.goto('/manual');for(const[label,value]of [['Player','Missing Player'],['Year','2025-26'],['Brand','Upper Deck'],['Set','Series 1'],['Card Number','3']])await page.getByLabel(label,{exact:true}).fill(value);await page.getByRole('button',{name:'Save Card',exact:true}).click();await page.waitForURL('**/collection');await page.goto('/sets');await expect(page.getByText('100% complete',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Print / PDF',exact:true})).toBeDisabled();expect(backend.rows).toHaveLength(5);page.once('dialog',dialog=>dialog.accept());if (!(await page.getByRole('button',{name:'Delete checklist',exact:true}).isVisible())) await page.getByText('Checklist tools',{exact:true}).click();await page.getByRole('button',{name:'Delete checklist',exact:true}).click();await expect(page.getByRole('heading',{name:'Start tracking a set.',exact:true})).toBeVisible();expect(backend.rows).toHaveLength(5);expect(backend.checklists).toHaveLength(0);
});


test('published checklist loads automatically, checks every collection page, separates parallels and adds a missing card once',async({page})=>{
 page.setDefaultTimeout(15000);const url='https://upperdeck.com/checklist/2025-26-ud-series-1-checklist/';
 const entries=[{number:'1',player:'Mason McTavish',team:'Anaheim Ducks',subset:'',parallel:'',autograph:false,relicPatch:false},{number:'2',player:'Leo Carlsson',team:'Anaheim Ducks',subset:'',parallel:'',autograph:false,relicPatch:false},{number:'201',player:'Artyom Levshunov',team:'Chicago Blackhawks',subset:'Young Guns',parallel:'',rookie:true,autograph:false,relicPatch:false}];
 const records=[row({player:'Mason McTavish',year:'2025-26',set_name:'Series 1',card_number:'1',quantity:2}),...Array.from({length:1100},()=>row()),row({player:'Leo Carlsson',year:'2025-26',set_name:'Series 1',card_number:'2',parallel:'High Gloss'}),row({player:'Artyom Levshunov',year:'2025-26',set_name:'Series 1',card_number:'201'})];
 const backend=await fixture(page,records);await page.route('**/api/catalog/checklist?**',route=>route.fulfill({json:{sport:'Hockey',year:'2025-26',brand:'Upper Deck',set:'Series 1',url,source:'Upper Deck published checklist',checkedAt:new Date().toISOString(),groups:[{id:'base-complete',label:'Complete base set',subset:'',parallel:'',entries},{id:'young-guns',label:'Base Set - Young Guns',subset:'Young Guns',parallel:'',entries:[entries[2]]}].map(g=>({...g,count:g.entries.length,entries:g.id===(new URL(route.request().url()).searchParams.get('section')||'base-complete')?g.entries:[]}))}}));
 await page.goto('/sets');await page.getByLabel('Checklist year').selectOption('2025-26');await page.getByLabel('Set to track').selectOption(url);await expect(page.getByText('67% complete',{exact:true})).toBeVisible();await expect(page.getByRole('checkbox',{name:'Owned card 1',exact:true})).toBeChecked();await expect(page.getByRole('checkbox',{name:'Owned card 201',exact:true})).toBeChecked();await expect(page.getByRole('checkbox',{name:'Select missing card 2',exact:true})).not.toBeChecked();expect(backend.checklists[0].source_url).toBe(url);
 await page.getByRole('button',{name:'Print / PDF',exact:true}).click();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download PDF',exact:true}).click();const pdf=(await readFile((await(await pending).path())!)).toString('latin1');expect((pdf.match(/\/FT \/Btn/g)||[])).toHaveLength(1);
 await page.getByRole('button',{name:'Select card 2',exact:true}).click();await expect(page.getByRole('button',{name:'Deselect card 2',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'Add selected cards (1)',exact:true}).click();await page.getByRole('button',{name:'Add 1 cards to collection',exact:true}).click();await expect(page.getByText('100% complete',{exact:true})).toBeVisible();await expect(page.getByRole('checkbox',{name:'Owned card 2',exact:true})).toBeChecked();await expect(page.getByRole('checkbox',{name:'Owned card 2',exact:true})).toBeDisabled();expect(backend.rows).toHaveLength(records.length+1);expect(backend.rows.filter(r=>r.card_number==='2'&&r.parallel==='')).toHaveLength(1);
 await page.getByLabel('Checklist section').selectOption('young-guns');await expect(page.getByRole('checkbox',{name:'Owned card 201',exact:true})).toBeChecked();await expect.poll(()=>backend.checklists.length).toBe(2);await expect(page.getByText('Published checklist loaded. Owned cards are matched across your entire collection.',{exact:true})).toBeVisible();await page.reload();await expect(page.getByText('100% complete',{exact:true})).toBeVisible();
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('published MLB checklist adds a card with sourced fields, and an unavailable checklist never creates invented entries',async({page})=>{
 page.setDefaultTimeout(15000);const backend=await fixture(page);await page.route('**/api/catalog/checklist?**',route=>route.fulfill({json:{sport:'Baseball',year:'2026',brand:'Topps',set:'Base',url:'https://baseballcardpedia.com/index.php/2026_Topps',source:'BaseballCardPedia published checklist',checkedAt:new Date().toISOString(),groups:[{id:'base-complete',label:'Complete base set',subset:'',parallel:'',entries:[{number:'1',player:'Aaron Judge',team:'',subset:'',parallel:''},{number:'2',player:'Daulton Varsho',team:'',subset:'',parallel:''}]}]}}));
 await page.goto('/sets');await page.getByLabel('Checklist sport').selectOption('Baseball');await page.getByLabel('Set to track').selectOption('https://baseballcardpedia.com/index.php/2026_Topps');await expect(page.getByText('0% complete',{exact:true})).toBeVisible();await page.getByRole('checkbox',{name:'Select missing card 1',exact:true}).check();await expect(page.getByText('0% complete',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Add selected cards (1)',exact:true}).click();await page.getByRole('button',{name:'Add 1 cards to collection',exact:true}).click();await expect(page.getByText('50% complete',{exact:true})).toBeVisible();expect(backend.rows[0]).toMatchObject({player:'Aaron Judge',sport:'Baseball',year:'2026',brand:'Topps',set_name:'Base',card_number:'1',quantity:1});
 await page.route('**/api/catalog/checklist?**',route=>route.fulfill({status:502,json:{error:'Published checklist unavailable.'}}));await page.getByLabel('Set to track').selectOption('https://example.test/checklist');await expect(page.getByText('Published checklist unavailable.',{exact:true})).toBeVisible();expect(backend.checklists).toHaveLength(1);expect(backend.rows).toHaveLength(1);
});

test('refresh checklist recognizes a card added elsewhere without making another copy',async({page})=>{
 const backend=await fixture(page,[row({year:'2025-26',set_name:'Series 1',card_number:'1'})]);
 backend.checklists.push({id:crypto.randomUUID(),user_id:userId,title:'Refresh verification',sport:'Hockey',year:'2025-26',brand:'Upper Deck',set_name:'Series 1',subset:'',parallel:'',entries:[{number:'1',player:'Owned one',team:''},{number:'2',player:'Added elsewhere',team:''}],source_url:null,source_name:null,source_checked_at:null});
 await page.goto('/sets');await expect(page.getByRole('button',{name:'Select card 2',exact:true})).toBeVisible();
 backend.rows.push(row({year:'2025-26',set_name:'Series 1',card_number:'2'}));
 await page.getByRole('button',{name:'Refresh collection',exact:true}).click();await expect(page.getByRole('checkbox',{name:'Owned card 2',exact:true})).toBeChecked();await expect(page.getByText('100% complete',{exact:true})).toBeVisible();expect(backend.rows).toHaveLength(2);await expect(page.getByRole('button',{name:'Select card 2',exact:true})).toHaveCount(0);
});


test('complete backup restores linked binders, wanted cards, checklists and finance once while preserving owned quantities',async({page})=>{
 const existing=row({player:'Nick Suzuki',year:'2021-22',brand:'Upper Deck',set_name:'MVP',card_number:'87',quantity:9});const backend=await fixture(page,[existing]);
 const source=randomUUID(),variant=randomUUID(),binder=randomUUID();
 const card={id:source,sport:'Hockey',player:'Nick Suzuki',year:'2021-22',brand:'Upper Deck',set:'MVP',subset:'',cardNumber:'87',team:'',rookie:false,autograph:false,relicPatch:false,serialNumber:'',parallel:'',gradingCompany:'',grade:'',quantity:2,estimatedValueCad:3,notes:'',frontImage:'',backImage:''};
 const backup={format:'shadowfox-collection-backup',version:2,cards:[card,{...card,id:variant,parallel:'Silver Script'}],sections:{binders:[{id:binder,name:'Restored binder'}],memberships:[{binder_id:binder,card_id:source},{binder_id:binder,card_id:variant}],checklists:[{id:randomUUID(),title:'MVP base',sport:'Hockey',year:'2021-22',brand:'Upper Deck',set_name:'MVP',subset:'',parallel:'',entries:[{number:'87',player:'Nick Suzuki',team:''}]}],wants:[{id:randomUUID(),card_data:{sport:'Hockey',player:'Connor McDavid',quantity:1,notes:'wanted'}}],transactions:[{id:randomUUID(),card_id:source,card_label:'Nick Suzuki',kind:'purchase',occurred_on:'2026-10-01',quantity:2,amount_cents:600,fees_cents:0,cost_cents:null,notes:'receipt'}]}};
 await page.goto('/backup');await expect(page.getByLabel('Collection backup file')).toBeEnabled();await page.getByLabel('Collection backup file').setInputFiles({name:'complete.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await expect(page.getByRole('button',{name:'Restore complete backup'})).toBeEnabled();await page.getByRole('button',{name:'Restore complete backup'}).click();await expect(page.getByRole('status')).toContainText('Restore complete.');
 expect(backend.rows).toHaveLength(2);expect(backend.rows.find(c=>c.id===existing.id)!.quantity).toBe(9);expect(backend.binders).toHaveLength(1);expect(backend.memberships).toHaveLength(2);expect(backend.memberships.some(m=>m.card_id===existing.id)).toBeTruthy();expect(backend.wants).toHaveLength(1);expect(backend.checklists).toHaveLength(1);expect(backend.transactions[0].card_id).toBe(existing.id);
 await page.getByRole('button',{name:'Restore complete backup'}).click();await expect(page.getByRole('status')).toContainText('0 collection records added');expect(backend.rows).toHaveLength(2);expect(backend.transactions).toHaveLength(1);expect(backend.wants).toHaveLength(1);
 await page.getByLabel('Include card photos').uncheck();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download collection backup'}).click();const download=await pending;const exported=JSON.parse(await readFile((await download.path())!,'utf8'));expect(exported.version).toBe(2);expect(exported.sections.memberships).toHaveLength(2);expect(exported.sections.checklists).toHaveLength(1);expect(exported.sections.transactions).toHaveLength(1);
});


test('saved pricing retains supporting sales and clears them after a manual value edit', async ({page}) => {
 const card=row({player:'Pricing Review',estimated_value_cad:20}); const backend=await fixture(page,[card]);
 await page.goto(`/card/${card.id}`);
 await page.getByRole('button',{name:'Edit card',exact:true}).click();
 await page.getByText('Estimate from sold prices',{exact:true}).click();
 await page.getByText('Or enter confirmed CAD prices',{exact:true}).click();
 await page.getByLabel('Sold prices in CAD').fill('30\n40');
 await page.getByRole('button',{name:'Apply Estimate',exact:true}).click();
 await page.getByRole('button',{name:'Save Changes',exact:true}).click();
 await expect(page.locator('.priceEvidence')).toContainText('2');
 expect((backend.rows[0] as any).price_evidence.sales).toHaveLength(2);
 expect((backend.rows[0] as any).price_evidence.estimateCad).toBe(35);
 await page.reload();
 await expect(page.locator('.priceEvidence')).toContainText('User-reviewed sold prices');
 await page.getByRole('button',{name:'Edit card',exact:true}).click();
 await page.getByLabel('Estimated Value CAD').fill('38');
 await page.getByRole('button',{name:'Save Changes',exact:true}).click();
 expect((backend.rows[0] as any).price_evidence.method).toBe('manual');
 expect((backend.rows[0] as any).price_evidence.sales).toHaveLength(0);
});


test('uncertain scanner fields are highlighted and can be corrected or reviewed', async ({page}) => {
 const backend=await fixture(page);
 await page.route('**/api/identify',route=>route.fulfill({json:{fields:{sport:'Hockey',player:'Nick Suzuki',year:'2021-22',brand:'Upper Deck',set:'MVP',cardNumber:'87'},warnings:[],evidence:'Synthetic test',reviewFields:[{field:'year',reason:'Season inferred from card design.'},{field:'parallel',reason:'Glare prevents a base/parallel match.'}]}}));
 await page.goto('/scan');await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
 await page.getByRole('button',{name:'Identify Card',exact:true}).click();
 const review=page.getByRole('region',{name:'Scan fields to review'});
 await expect(review).toContainText('2 details to confirm');
 await expect(review).toContainText('Glare prevents');
 await page.getByLabel('Year',{exact:true}).fill('2022-23');
 await expect(review).toContainText('1 detail to confirm');
 await review.getByRole('button',{name:'Mark reviewed'}).click();
 await expect(review).toHaveCount(0);
 await page.getByRole('button',{name:'Save Card',exact:true}).click();await expect(page).toHaveURL(/\/collection$/);
 expect(backend.rows[0].year).toBe('2022-23');
});


test('bulk edits respect filters, preview explicit clears and add selected cards to a binder', async({page})=>{
 const first=row({player:'Bulk A',quantity:9,parallel:'Silver',estimated_value_cad:30}),second=row({player:'Bulk B',quantity:2,parallel:'Gold'}),other=row({player:'Other player',team:'Toronto'});
 const backend=await fixture(page,[first,second,other]); const binderId=randomUUID();backend.binders.push({id:binderId,name:'Bulk binder'});
 await page.goto('/collection');await expect(page.locator('.vaultCollectionCard')).toHaveCount(3);
 await page.getByLabel('Search your collection').fill('Bulk');
 await page.getByRole('button',{name:'Bulk edit / add to binder'}).click();
 await page.getByRole('button',{name:'Select matching cards',exact:true}).click();
 await page.getByRole('checkbox',{name:'Change team',exact:true}).check();
 await page.locator('.bulkPanel').getByLabel('Team',{exact:true}).fill('Canadiens');
 await page.getByRole('checkbox',{name:'Change parallel',exact:true}).check();
 await page.getByLabel('Add selected cards to binder (optional)').selectOption(binderId);
 await page.getByRole('button',{name:'Review bulk changes',exact:true}).click();
 await expect(page.getByRole('region',{name:'Review bulk changes'})).toContainText('Parallel: (clear this field)');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Apply to 2 selected cards'}).click();
 await expect(page.getByRole('status')).toContainText('Updated 2 selected cards');
 expect(backend.rows.filter(card=>card.player.startsWith('Bulk')).every(card=>card.team==='Canadiens'&&card.parallel==='')).toBe(true);
 expect(backend.rows.find(card=>card.id===other.id)?.team).toBe('Toronto');
 expect(backend.rows.find(card=>card.id===first.id)?.quantity).toBe(9);
 expect(backend.rows.find(card=>card.id===first.id)?.estimated_value_cad).toBe(30);
 expect(backend.memberships).toHaveLength(2);
 await page.getByRole('button',{name:'Select matching cards',exact:true}).click();
 await page.getByLabel('Search your collection').fill('Other');
 await expect(page.locator('.bulkPanel')).toContainText('0 selected');
 await expect(page.getByRole('button',{name:'Review bulk changes',exact:true})).toBeDisabled();
});


test('automatic sold prices load on a saved card without changing its estimate',async({page})=>{
 const card=row({player:'Automatic Pricing',estimated_value_cad:20});const backend=await fixture(page,[card]);
 await page.route('**/api/pricing/sold?*',route=>route.fulfill({json:{status:'complete',matchedCount:2,estimateCad:3.5,checkedAt:new Date().toISOString(),message:'Prices exclude shipping.',items:[{title:'Matching card',url:'https://www.ebay.ca/itm/123',amount:3,currency:'CAD',soldAt:'2026-10-01',excludedReason:null},{title:'Different parallel',url:'https://www.ebay.ca/itm/124',amount:40,currency:'CAD',soldAt:'2026-10-01',excludedReason:'Different parallel or subset'}]}}));
  await page.goto(`/card/${card.id}`);const panel=page.getByRole('region',{name:'Automatic sold prices'});await expect(panel).toContainText('$3.50 CAD');await panel.getByText('Review sold listings and excluded matches',{exact:true}).click();await expect(panel).toContainText('Excluded: Different parallel');expect(backend.rows[0].estimated_value_cad).toBe(20);await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect(panel.getByRole('checkbox')).toHaveCount(1);
  await panel.getByRole('checkbox',{name:'Use sale 1'}).check();
  await panel.getByRole('button',{name:'Apply selected sales to card draft'}).click();
  expect(backend.rows[0].estimated_value_cad).toBe(20);
  await page.getByRole('button',{name:'Save Changes',exact:true}).click();
  await expect(page.getByText('Saved.',{exact:true})).toBeVisible();
  expect(backend.rows[0].estimated_value_cad).toBe(3);
  expect((backend.rows[0] as any).price_evidence.sales).toHaveLength(1);
});

test('complete set adds only missing cards in two batches, preserves owned quantities and rechecks before saving', async ({page}) => {
 const backend=await fixture(page,[row({year:'2026-27',set_name:'Tim Hortons',card_number:'1',player:'Tim Horton',quantity:9})]);
 backend.checklists.push({id:randomUUID(),user_id:userId,title:'Tim Hortons complete base',sport:'Hockey',year:'2026-27',brand:'Upper Deck',set_name:'Tim Hortons',subset:'',parallel:'',entries:Array.from({length:120},(_,i)=>({number:String(i+1),player:i===0?'Tim Horton':`Player ${i+1}`,team:''}))});
 await page.goto('/sets');await page.getByRole('button',{name:'Add complete set',exact:true}).click();await expect(page.getByRole('button',{name:'Add 119 cards to collection',exact:true})).toBeVisible();
 backend.rows.push(row({year:'2026-27',set_name:'Tim Hortons',card_number:'2',player:'Player 2',quantity:3}));
 await page.getByRole('button',{name:'Add 119 cards to collection',exact:true}).click();await expect(page.getByText('120 of 120 card numbers owned',{exact:true})).toBeVisible();expect(backend.rows).toHaveLength(120);expect(backend.rows.find(c=>c.card_number==='1')!.quantity).toBe(9);expect(backend.rows.find(c=>c.card_number==='2')!.quantity).toBe(3);expect(backend.calls.filter(c=>c==='POST /rest/v1/cards')).toHaveLength(2);
 await page.reload();await expect(page.getByRole('button',{name:'Add complete set',exact:true})).toBeDisabled();
 for(const width of [320,390,768]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('selected checklist import fills matching reference sides and leaves unavailable photos blank', async ({page}) => {
 const backend=await fixture(page);backend.checklists.push({id:randomUUID(),user_id:userId,title:'Photo set',sport:'Hockey',year:'2026-27',brand:'Upper Deck',set_name:'Tim Hortons',subset:'',parallel:'',entries:[{number:'14',player:'Nick Suzuki',team:'Montreal Canadiens'},{number:'15',player:'Jeremy Swayman',team:'Boston Bruins'}]});
 const photo={title:'2026-27 Upper Deck Tim Hortons base card 14 Nick Suzuki front.jpg',description:'Base card front',side:'front',url:'https://upload.wikimedia.org/test.jpg',source:'https://commons.wikimedia.org/wiki/File:Test.jpg',license:'CC BY-SA 4.0',author:'Example author'};
 await page.route('**/api/catalog/photos?**',route=>route.fulfill({json:{photos:[photo]}}));
 await page.goto('/sets');await page.getByLabel('Select missing card 14',{exact:true}).check();await page.getByLabel('Auto-fill available open reference photos when adding').check();await page.getByRole('button',{name:'Add selected cards (1)',exact:true}).click();await page.getByRole('button',{name:'Add 1 cards to collection',exact:true}).click();await expect(page.getByText('1 of 2 card numbers owned',{exact:true})).toBeVisible();expect(backend.rows).toHaveLength(1);expect(backend.rows[0].front_image_url).toBe(photo.url);expect(backend.rows[0].back_image_url).toBe('');expect(backend.rows[0].notes).toContain(photo.source);
 await page.getByRole('button',{name:'Add complete set',exact:true}).click();await page.getByRole('button',{name:'Add 1 cards to collection',exact:true}).click();await expect(page.getByText('2 of 2 card numbers owned',{exact:true})).toBeVisible();expect(backend.rows.find(c=>c.card_number==='15')!.front_image_url).toBe('');
 const owned=backend.rows.find(c=>c.card_number==='14')!;owned.quantity=9;owned.front_image_url='https://example.test/my-photo.jpg';
 await page.route('**/api/catalog/photos?**',route=>route.fulfill({json:{photos:[{...photo,title:photo.title.replace('front','back'),description:'Base card back',side:'back',url:'https://upload.wikimedia.org/back.jpg'}]}}));await page.getByText('Reference photos for owned cards',{exact:true}).click();await page.getByRole('button',{name:'Auto-fill missing set photos',exact:true}).click();await expect(page.getByText(/Filled 1 reference image/)).toBeVisible();expect(owned.quantity).toBe(9);expect(owned.front_image_url).toBe('https://example.test/my-photo.jpg');expect(owned.back_image_url).toBe('https://upload.wikimedia.org/back.jpg');
 await page.route('**/api/catalog/photos?**',route=>route.fulfill({json:{photos:[]}}));await page.getByRole('button',{name:'Auto-fill missing set photos',exact:true}).click();await expect(page.getByText(/No exact, unique openly licensed/)).toBeVisible();expect(backend.rows).toHaveLength(2);
});

test('manual card reference photos can be filled, reviewed and saved with attribution',async({page})=>{
 const backend=await fixture(page);const photo={title:'2026-27 Upper Deck Tim Hortons base card 14 Nick Suzuki front.jpg',description:'Base card front',side:'front',url:'https://upload.wikimedia.org/test.jpg',source:'https://commons.wikimedia.org/wiki/File:Test.jpg',license:'CC BY-SA 4.0',author:'Example author'};await page.route('**/api/catalog/photos?**',route=>route.fulfill({json:{photos:[photo]}}));
 await page.goto('/manual');for(const[label,value]of [['Player','Nick Suzuki'],['Year','2026-27'],['Brand','Upper Deck'],['Set','Tim Hortons'],['Card Number','14']])await page.getByLabel(label,{exact:true}).fill(value);
 await page.getByText('Find reference photos · optional',{exact:true}).click();
 await page.getByRole('button',{name:'Auto-fill reference photos',exact:true}).click();await expect(page.getByText(/Review before saving/)).toBeVisible();expect(backend.rows).toHaveLength(0);await page.getByRole('button',{name:'Save Card',exact:true}).click();await page.waitForURL('**/collection');expect(backend.rows[0].front_image_url).toBe(photo.url);expect(backend.rows[0].notes).toContain(photo.source);expect(backend.rows[0].back_image_url).toBe('');
});

test('card editor offers front and back camera capture, previews both sides, cancels drafts and saves photos', async ({page})=>{
 const original=row({player:'Camera card',quantity:4});const backend=await fixture(page,[original]);await page.setViewportSize({width:390,height:844});await page.goto(`/card/${original.id}`);await page.getByRole('button',{name:'Edit card',exact:true}).click();
 await expect(page.getByLabel('Take front photo')).toHaveAttribute('capture','environment');await expect(page.getByLabel('Take back photo')).toHaveAttribute('capture','environment');await page.getByLabel('Take front photo').setInputFiles(await cardImage(page));await acceptFullPhoto(page);await expect(page.getByText('Photo updated. Save Changes to keep it.',{exact:true})).toBeVisible();await expect(page.locator('.photoEditorSide').first().locator('img')).toHaveCount(1);expect(backend.rows[0].front_image_url).toBe('');await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Edit card',exact:true}).click();await expect(page.locator('.photoEditorSide').first().locator('img')).toHaveCount(0);
 await page.getByLabel('Take front photo').setInputFiles(await cardImage(page));await acceptFullPhoto(page);await expect(page.getByLabel('Take back photo')).toBeEnabled();await page.getByLabel('Take back photo').setInputFiles(await cardImage(page,'NICK SUZUKI'));await acceptFullPhoto(page);await expect(page.getByRole('button',{name:'Save Changes',exact:true})).toBeEnabled();await expect(page.locator('.photoEditorSide').last().locator('img')).toHaveCount(1);
 for(const width of [320,390,768]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/workspace/shadowfox-card-editor-mobile.png',fullPage:true});await page.getByRole('button',{name:'Save Changes',exact:true}).click();await expect(page.getByText('Saved.',{exact:true})).toBeVisible();expect(backend.rows[0].quantity).toBe(4);expect(backend.rows[0].front_image_url).toContain('/storage/v1/object/public/card-images/');expect(backend.rows[0].back_image_url).toContain('/storage/v1/object/public/card-images/');
});

test('checklist selection has one highlighted list and only saves after review',async({page})=>{
 const backend=await fixture(page);backend.checklists.push({id:randomUUID(),user_id:userId,title:'Clear selection test',sport:'Hockey',year:'2026-27',brand:'Upper Deck',set_name:'Tim Hortons',subset:'',parallel:'',entries:[{number:'14',player:'Nick Suzuki',team:'Montreal Canadiens'},{number:'15',player:'Jeremy Swayman',team:'Boston Bruins'}]});await page.setViewportSize({width:390,height:844});await page.goto('/sets');await page.getByRole('button',{name:'Select card 14',exact:true}).click();await expect(page.getByRole('checkbox',{name:'Select missing card 14',exact:true})).toBeChecked();await expect(page.locator('.checklistRowSelected')).toHaveCount(1);await expect(page.getByRole('button',{name:'Deselect card 14',exact:true})).toHaveAttribute('aria-pressed','true');expect(backend.rows).toHaveLength(0);await page.getByRole('button',{name:'Deselect card 14',exact:true}).click();await expect(page.locator('.checklistRowSelected')).toHaveCount(0);
 await page.getByRole('button',{name:'Select all missing',exact:true}).click();await expect(page.locator('.checklistRowSelected')).toHaveCount(2);await page.getByRole('button',{name:'Add selected cards (2)',exact:true}).click();await expect(page.locator('.selectedCardPreview')).toContainText('Nick Suzuki');expect(backend.rows).toHaveLength(0);await page.screenshot({path:'/workspace/shadowfox-checklist-selection-mobile.png',fullPage:true});await page.getByRole('button',{name:'Add 2 cards to collection',exact:true}).click();await expect(page.getByText('100% complete',{exact:true})).toBeVisible();await expect(page.locator('.checklistRowSelected')).toHaveCount(0);expect(backend.rows).toHaveLength(2);await expect(page.getByRole('checkbox',{name:'Owned card 14',exact:true})).toBeDisabled();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('preferred checklist failure offers a sourced community alternative without inventing cards',async({page})=>{
 const backend=await fixture(page);const primary='https://upperdeck.com/checklist/2026-27-tim-hortons-checklist/',community='https://www.tcdb.com/Checklist.cfm/sid/688992/2026-27-Upper-Deck-Tim-Hortons';await page.route('**/api/catalog?**',route=>route.fulfill({json:{sport:'Hockey',teams:[],players:[],sources:[],sets:[{year:'2026-27',brand:'Upper Deck',set:'Tim Hortons',url:primary,alternateUrls:[community]}]}}));await page.route('**/api/catalog/checklist?**',route=>new URL(route.request().url()).searchParams.get('url')===primary?route.fulfill({status:502,json:{error:'Publisher unavailable.'}}):route.fulfill({json:{sport:'Hockey',year:'2026-27',brand:'Upper Deck',set:'Tim Hortons',url:community,source:'Trading Card Database community checklist',checkedAt:new Date().toISOString(),groups:[{id:'base-complete',label:'Complete published set',subset:'',parallel:'',entries:[{number:'14',player:'Nick Suzuki',team:'Montreal Canadiens'}]}]}}));await page.goto('/sets');await page.getByLabel('Set to track').selectOption(primary);await expect(page.getByText('Publisher unavailable.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Try community checklist',exact:true}).click();await expect(page.getByRole('checkbox',{name:'Select missing card 14',exact:true})).toBeVisible();expect(backend.checklists[0].source_url).toBe(community);expect(backend.rows).toHaveLength(0);await page.getByLabel('Checklist source').selectOption('community');await page.getByLabel('Set to track').selectOption(community);await expect(page.getByRole('checkbox',{name:'Select missing card 14',exact:true})).toBeVisible();expect(backend.checklists).toHaveLength(1);
});

test('modern add card keeps both capture sides clear and optional fields tucked away on mobile', async ({page})=>{
 await fixture(page);await page.setViewportSize({width:390,height:844});await page.goto('/scan');
 await expect(page.getByRole('heading',{name:'Add a card',exact:true})).toBeVisible();
 await expect(page.getByLabel('Take card photo')).toHaveAttribute('capture','environment');
 await expect(page.getByLabel('Take back card photo')).toHaveAttribute('capture','environment');
 await expect(page.getByRole('button',{name:'Identify Card',exact:true})).toBeDisabled();
 await page.screenshot({path:'/workspace/shadowfox-add-card-modern-start-mobile.png',fullPage:true});
 await page.getByLabel('Upload front image').setInputFiles(await cardImage(page));await acceptFullPhoto(page);
 await expect(page.getByText('Front photo ready.', {exact:false})).toBeVisible();
 await expect(page.getByLabel('Parallel',{exact:true})).not.toBeVisible();
 await page.getByText('Variation & grading · optional',{exact:true}).click();
 await expect(page.getByLabel('Parallel',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByText('Variation & grading · optional',{exact:true}).click();
 await page.screenshot({path:'/workspace/shadowfox-add-card-modern-mobile.png',fullPage:true});
 await page.setViewportSize({width:1280,height:900});
 await page.screenshot({path:'/workspace/shadowfox-add-card-modern-desktop.png',fullPage:true});
 await page.getByRole('link',{name:'Enter manually',exact:true}).click();
 await expect(page.getByLabel('Player',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Take back image photo')).toHaveAttribute('capture','environment');
 await page.getByLabel('Player',{exact:true}).fill('Test Player');
 await page.getByRole('button',{name:/Save/}).click();
 await expect(page).toHaveURL(/\/collection$/);
});

test('photo cropping saves only the selected card area and cancellation preserves both sides',async({page})=>{
 const backend=await fixture(page);await page.setViewportSize({width:390,height:844});await page.goto('/scan');
 const image=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=400;canvas.height=600;const context=canvas.getContext('2d')!;context.fillStyle='red';context.fillRect(0,0,400,600);context.fillStyle='blue';context.fillRect(100,100,200,400);return canvas.toDataURL('image/png').split(',')[1];});
 const file={name:'card-with-background.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')};
 await page.getByLabel('Take card photo').setInputFiles(file);
 const dialog=page.getByRole('dialog',{name:'Crop front photo',exact:true});await expect(dialog).toBeVisible();
 await expect(page.getByRole('img',{name:'Front preview',exact:true})).toHaveCount(0);
 const handle=await dialog.locator('.photoCropHandle.nw').boundingBox();expect(handle).not.toBeNull();
 await page.mouse.move(handle!.x+14,handle!.y+14);await page.mouse.down();await page.mouse.move(handle!.x+38,handle!.y+38,{steps:4});await page.mouse.up();
 expect(await dialog.locator('.photoCropFrame').evaluate(el=>parseFloat((el as HTMLElement).style.left))).toBeGreaterThan(0);
 await dialog.getByText('Fine adjustments',{exact:true}).click();
 async function adjust(label:string,value:string){await page.getByLabel(label,{exact:true}).evaluate((input,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));},value);}
 await adjust('Crop width','50');await adjust('Crop height','66');await adjust('Horizontal crop position','25');await adjust('Vertical crop position','17');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'/workspace/shadowfox-photo-crop-mobile.png',fullPage:true});
 await page.getByRole('button',{name:'Use cropped photo',exact:true}).click();
 const front=page.getByRole('img',{name:'Front preview',exact:true});await expect(front).toBeVisible();
 const pixels=await front.evaluate(async img=>{const image=img as HTMLImageElement;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const context=canvas.getContext('2d')!;context.drawImage(image,0,0);return {width:canvas.width,height:canvas.height,pixel:Array.from(context.getImageData(5,5,1,1).data)};});
 expect(pixels.width).toBe(200);expect(pixels.height).toBe(396);expect(pixels.pixel[2]).toBeGreaterThan(240);expect(pixels.pixel[0]).toBeLessThan(15);
 const original=await front.getAttribute('src');
 await page.getByLabel('Take back card photo').setInputFiles(file);await expect(page.getByRole('dialog',{name:'Crop back photo',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Cancel photo crop',exact:true}).click();
 await expect(front).toHaveAttribute('src',original!);await expect(page.getByRole('img',{name:'Back preview',exact:true})).toHaveCount(0);
 await page.getByLabel('Upload front image').setInputFiles(file);await expect(dialog).toBeVisible();await page.keyboard.press('Escape');
 await expect(front).toHaveAttribute('src',original!);await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByLabel('Upload back image').setInputFiles(file);await acceptFullPhoto(page);await expect(page.getByRole('img',{name:'Back preview',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'Enter manually',exact:true}).click();await page.getByLabel('Take back image photo').setInputFiles(file);
 await expect(page.getByRole('dialog',{name:'Crop back image',exact:true})).toBeVisible();await page.getByRole('button',{name:'Use cropped photo',exact:true}).click();
 await expect(page.getByRole('img',{name:'Back Image',exact:true})).toBeVisible();await page.getByLabel('Player',{exact:true}).fill('Manual photo test');await page.getByRole('button',{name:'Save Card',exact:true}).click();
 await expect(page).toHaveURL(/\/collection$/);expect(backend.rows[0].back_image_url).toContain('/storage/v1/object/public/card-images/');expect(backend.rows[0].front_image_url).toBe('');
});

test('settings change actual card sizes, remember the choice, and apply across galleries on desktop and mobile',async({page})=>{
 const cards=Array.from({length:6},(_,i)=>row({player:`Display card ${i+1}`}));const backend=await fixture(page,cards);
 const binder=randomUUID();backend.binders.push({id:binder,user_id:userId,name:'Size test binder'});for(const card of cards)backend.memberships.push({binder_id:binder,card_id:card.id,user_id:userId});
 await page.setViewportSize({width:1568,height:1000});const widths:number[]=[];
 for(const size of ['Small','Medium','Large','Extra Large']){
  await page.goto('/account');await page.getByRole('radio',{name:size,exact:true}).check();await expect(page.getByRole('radio',{name:size,exact:true})).toBeChecked();
  await page.goto('/collection');await expect(page.locator('.vaultCollectionCard')).toHaveCount(6);widths.push((await page.locator('.vaultCardWell').first().boundingBox())!.width);
 }
 for(let i=1;i<widths.length;i++)expect(widths[i]).toBeGreaterThan(widths[i-1]);
 await page.reload();await expect(page.locator('[data-card-size]')).toHaveAttribute('data-card-size','extra-large');
 await page.goto('/binders');await expect(page.locator('.vaultCollectionCard')).toHaveCount(6);await expect(page.locator('[data-card-size]')).toHaveAttribute('data-card-size','extra-large');
 await page.goto('/');await expect(page.locator('.vaultCollectionCard').first()).toBeVisible();await expect(page.locator('[data-card-size]')).toHaveAttribute('data-card-size','extra-large');
 await page.setViewportSize({width:390,height:844});await page.goto('/account');await expect(page.getByRole('radio',{name:'Extra Large',exact:true})).toBeChecked();await page.screenshot({path:'/workspace/shadowfox-card-display-settings-mobile.png',fullPage:true});
 for(const size of ['Small','Medium','Large','Extra Large']){
  await page.goto('/account');await page.getByRole('radio',{name:size,exact:true}).check();await page.goto('/collection');await expect(page.locator('.vaultCollectionCard')).toHaveCount(6);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await page.evaluate(({userId})=>{localStorage.setItem(`shadowfox-card-size:${userId}`,'unexpected');localStorage.setItem('shadowfox-card-size:another-user','small');},{userId});await page.reload();await expect(page.locator('[data-card-size]')).toHaveAttribute('data-card-size','medium');
});

test('existing front and back photos can be cropped in edit without replacement and only persist on save',async({page})=>{
 const saved=row({player:'Existing crop card'});const backend=await fixture(page,[saved]);await page.goto(`/card/${saved.id}`);
 const image=await cardImage(page);const url='http://127.0.0.1:54321/storage/v1/object/public/card-images/'+userId+'/front/existing.jpg';
 await page.route(url.replace('/public/','/'), route => route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,x-client-info,x-supabase-api-version,content-type,cache-control,pragma'},contentType:'image/png',body:image.buffer}));
 backend.rows[0].front_image_url=url;backend.rows[0].back_image_url=url;await page.reload();
 await page.getByRole('button',{name:'Edit card',exact:true}).click();
 await page.getByRole('button',{name:'Crop front photo',exact:true}).click();await expect(page.getByRole('dialog',{name:'Crop front photo',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Cancel photo crop',exact:true}).click();await expect(page.locator('.photoEditorSide').first().locator('img')).toHaveAttribute('src',/^blob:/);
 await page.getByRole('button',{name:'Crop front photo',exact:true}).click();await page.getByRole('button',{name:'Use cropped photo',exact:true}).click();await expect(page.locator('.photoEditorSide').first().locator('img')).toHaveAttribute('src',/^data:image/);expect(backend.rows[0].front_image_url).toBe(url);
 await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Edit card',exact:true}).click();await expect(page.locator('.photoEditorSide').first().locator('img')).toHaveAttribute('src',/^blob:/);
 await page.getByRole('button',{name:'Crop back photo',exact:true}).click();await expect(page.getByRole('dialog',{name:'Crop back photo',exact:true})).toBeVisible();await page.getByRole('button',{name:'Use cropped photo',exact:true}).click();await expect(page.locator('.photoEditorSide').last().locator('img')).toHaveAttribute('src',/^data:image/);
 await page.getByRole('button',{name:'Save Changes',exact:true}).click();await expect(page.getByRole('button',{name:'Edit card',exact:true})).toBeVisible();expect(backend.rows[0].front_image_url).toBe(url);expect(backend.rows[0].back_image_url).not.toBe(url);
});

test('AI service outages use both photos and distinguish read details from actually missing values',async({page})=>{
 await fixture(page);await page.route('**/api/identify',route=>route.fulfill({status:502,json:{code:'AI_CREDITS_EXHAUSTED',error:'AI scanning is temporarily unavailable because the service has run out of credits. Text reading is still available.'}}));
 await page.goto('/scan');await page.getByLabel('Upload front image').setInputFiles(await cardImage(page,'CONNOR MCDAVID','','Upper Deck',''));await acceptFullPhoto(page);
 await page.getByLabel('Upload back image').setInputFiles(await cardImage(page,'CONNOR MCDAVID','2023','Upper Deck','201'));await acceptFullPhoto(page);
 await page.getByRole('button',{name:'Identify Card',exact:true}).click();
 await expect(page.getByLabel('Card Number',{exact:true})).toHaveValue('201',{timeout:60000});await expect(page.getByLabel('Year',{exact:true})).toHaveValue('2023');
 await expect(page.getByText('AI scanning is temporarily unavailable because the service has run out of credits. Text reading is still available.',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Scan fields to review'})).toContainText('1 detail could not be read');
 await expect(page.getByRole('region',{name:'Scan fields to review'})).toContainText('SetText recognition could not read');
 await expect(page.getByRole('region',{name:'Scan fields to review'})).toContainText('Card numberRead from the photo');
});

test('collection welcomes the collector and clears search and quick views together', async ({page}) => {
  await fixture(page, [row({player:'Alex',quantity:2}), row({player:'Jules'})]);
  await page.route('**/rest/v1/profiles?select=username**', route => route.fulfill({
    headers: {'access-control-allow-origin':'*'}, json: [{username:'Anne-Marie Chen'}]
  }));
  await page.goto('/collection');
  await expect(page.locator('.collectionHeading .overviewGreeting')).toHaveText('Welcome back, Anne-Marie!');
  const view = page.getByLabel('Quick collection views');
  const search = page.getByLabel('Search your collection');
  const clear = page.getByRole('button',{name:'Clear filters',exact:true});
  await view.selectOption('duplicates');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(1);
  await search.fill('Alex');
  await clear.click();
  await expect(view).toHaveValue('all');
  await expect(search).toHaveValue('');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(2);
  await view.selectOption('duplicates');
  await search.fill('Jules');
  await expect(page.getByRole('heading',{name:'No matching cards'})).toBeVisible();
  await clear.click();
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(2);
});

test('overview and collection fit phone and desktop widths',async({page})=>{
  await fixture(page,['Gretzky','Roy','Crosby','Price','McDavid','Suzuki'].map(player=>row({player,estimated_value_cad:55})));
  for(const url of ['collection','vault']){
    await page.goto('/'+url);
    await page.locator('.vaultCollectionCard').first().waitFor();
    for(const width of [1290,375]){
      await page.setViewportSize({width,height:800});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});

test('Sync Centre confirms device acknowledgements and safely recovers missing entries',async({page})=>{
  const backend=await fixture(page);
  const owned='["2026-27","Base Set","1"]',lost='["2026-27","Base Set","2"]',hidden='["2026-27","Base Set","","hide"]';
  let inventory={revision:randomUUID(),entries:{[owned]:4}};
  const initial=inventory.revision;
  const backup={saved_on:'2026-12-25',saved_at:new Date().toISOString(),cards:[row({player:'Recovered card'})],tims:{[owned]:1,[lost]:2,[hidden]:1}};
  let devices:any[]=[];
  await page.route('http://127.0.0.1:54321/rest/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),table=url.pathname.split('/').pop();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(!['vault_devices','tims_inventory','vault_recovery'].includes(table!))return route.fallback();
    if(req.method()==='OPTIONS')return route.fulfill({headers,body:''});
    if(table==='vault_devices'){
      if(req.method()==='POST')devices=[{...req.postDataJSON(),last_sync:new Date().toISOString(),last_seen:new Date().toISOString()}];
      return route.fulfill({headers,json:devices});
    }
    expect(url.searchParams.get('user_id')).toBe('eq.'+userId);
    if(table==='vault_recovery')return route.fulfill({headers,json:url.searchParams.has('saved_on')?backup:[backup]});
    if(req.method()==='PATCH'){
      expect(url.searchParams.get('revision')).toBe('eq.'+initial);
      inventory=req.postDataJSON();
      return route.fulfill({headers,json:inventory});
    }
    return route.fulfill({headers,json:[inventory]});
  });
  await page.route('https://shadowfox-tims-tracker.vercel.app/**',r=>r.fulfill({contentType:'text/html',body:'<script>window.onmessage=e=>{if(e.ports[0])e.ports[0].postMessage({action:"device",state:"synced",revision:"'+initial+'"})};parent.postMessage({type:"shadowfox-tracker",status:"ready"},"*")</script>'}));
  await page.goto('/backup');
  await page.getByRole('button',{name:'Sync Now'}).click();
  await expect(page.getByText('Synced',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Review restore'}).click();
  await expect(page.getByText(/1 missing card entries/)).toBeVisible();
  expect(backend.rows).toHaveLength(0);
  await page.getByRole('button',{name:'Restore missing entries'}).click();
  await expect(page.getByText(/Restore complete/)).toBeVisible();
  expect(backend.rows).toHaveLength(1);
  expect(inventory.entries).toEqual({[owned]:4,[lost]:2});
  const downloading=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download collection backup'}).click();
  expect(JSON.parse(await readFile(await (await downloading).path(),'utf8')).tims).toEqual(inventory.entries);
  await page.setViewportSize({width:375,height:810});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('offline manual cards survive navigation and upload once on reconnect',async({page,context})=>{
  const db=await fixture(page);
  await page.goto('/manual');
  const player=page.getByLabel('Player',{exact:true});
  await player.fill('First Offline');
  await context.setOffline(true);
  await page.getByRole('button',{name:'Save Card',exact:true}).click();
  await expect(page.getByText(/1 entry saved on this device/)).toBeVisible();
  await expect(player).toHaveValue('');
  await player.fill('Second Offline');
  await page.getByRole('button',{name:'Save Card',exact:true}).click();
  await expect(page.getByText(/2 entries saved on this device/)).toBeVisible();
  expect(db.rows).toHaveLength(0);
  await context.setOffline(false);
  await expect.poll(()=>db.rows.length).toBe(2);
  await expect(page.getByText('Offline cards synced.')).toBeVisible();
  await page.reload();
  await expect(player).toBeVisible();
  await context.setOffline(true);
  await context.setOffline(false);
  await page.goto('/collection');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(2);
  expect(db.rows.map(c=>c.player).sort()).toEqual(['First Offline','Second Offline']);
});
test('a lost save response never inserts a second copy',async({page})=>{
  const db=await fixture(page);
  await page.route('**/rest/v1/cards?*',async route=>{
    if(route.request().method()!=='POST')return route.fallback();
    db.rows.push(route.request().postDataJSON());
    return route.abort('failed');
  });
  await page.goto('/manual');
  await page.getByLabel('Player',{exact:true}).fill('Saved Already');
  await page.getByRole('button',{name:'Save Card',exact:true}).click();
  await expect(page.getByText('Offline cards synced.')).toBeVisible();
  expect(db.rows).toHaveLength(1);
});

test('stale edits and deletes keep newer card data and the unsaved draft',async({page})=>{
  const original=row({player:'Original'});
  const db=await fixture(page,[original]);
  await page.goto('/card/'+original.id);
  await page.getByRole('button',{name:'Edit card',exact:true}).click();
  const player=page.getByLabel('Player',{exact:true});
  await player.fill('My draft');
  db.rows[0].updated_at='2030-01-01T00:00:00.000Z';
  db.rows[0].player='New cloud value';
  await page.getByRole('button',{name:'Save Changes',exact:true}).click();
  await expect(page.getByText(/Nothing was overwritten/)).toBeVisible();
  await expect(player).toHaveValue('My draft');
  expect(db.rows[0].player).toBe('New cloud value');
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  await expect(page.getByRole('button',{name:'Delete',exact:true})).toBeEnabled();
  expect(db.rows).toHaveLength(1);
  expect(db.calls).toContain('DELETE /rest/v1/cards');
});
test('deleted card recovery requires a preview and an explicit action',async({page})=>{
  const original=row({player:'Recovered'});
  await fixture(page,[original]);
  let restored=false;
  const entry={id:randomUUID(),title:'Recovered',action:'deleted',previous:original,following:null,happened_at:new Date().toISOString()};
  await page.route('**/rest/v1/card_history?*',route=>route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},json:route.request().url().includes('id=eq.'+entry.id)?entry:restored?[]:[entry]}));
  await page.route('**/rest/v1/rpc/undo_card_change',route=>{
    if(route.request().method()==='POST'){expect(route.request().postDataJSON().change_id).toBe(entry.id);restored=true;}
    return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:''});
  });
  await page.goto('/card/'+original.id);
  await page.getByRole('button',{name:'Edit card',exact:true}).click();
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('link',{name:'Recover card'}).click();
  await page.setViewportSize({width:375,height:812});
  await page.getByRole('button',{name:'Review',exact:true}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  expect(restored).toBe(false);
  await page.getByRole('button',{name:'Review',exact:true}).click();
  await page.getByRole('button',{name:'Recover card',exact:true}).click();
  await expect(page.getByText(/Card recovered/)).toBeVisible();
  expect(restored).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('large collection benchmark',async({page})=>{
  test.setTimeout(150000);
  const count=10050;
  const cards=Array.from({length:count},(_,i)=>row({player:'Benchmark '+i,card_number:String(i),created_at:new Date(1700000000000-i*1000).toISOString()}));
  await fixture(page,cards);
  let start=0,requests=0;
  page.on('request',request=>{if(request.method()==='GET'&&request.url().includes('/rest/v1/cards?')){if(!start)start=Date.now();requests++;}});
  await page.goto('/collection');
  await expect(page.locator('.collectionActions').getByText(count+' entries',{exact:true})).toBeVisible({timeout:90000});
  const load=Date.now()-start;
  const rendered=await page.locator('.vaultCollectionCard').count();
  const search=page.getByLabel('Search your collection');
  const before=Date.now();
  await search.fill('Benchmark 10049');
  await expect(page.getByRole('link',{name:'View Benchmark 10049',exact:true})).toBeVisible({timeout:30000});
  console.log(JSON.stringify({load,rendered,requests,search:Date.now()-before}));
  expect(rendered).toBe(60);
  await search.fill('');
  await page.setViewportSize({width:360,height:800});
  await page.getByLabel('Go to page top').selectOption('168');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(30);
  await expect(page.getByRole('link',{name:'View Benchmark 10049',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'List',exact:true}).click();
  await expect(page.locator('tbody tr')).toHaveCount(30);
  await page.getByLabel('Collection pages bottom').getByRole('button',{name:'Previous'}).click();
  await expect(page.locator('tbody tr')).toHaveCount(60);
});

test('phone and desktop edits preserve both the saved entry and stale draft',async({page,browser})=>{
  const shared=row({player:'Shared entry'});
  const phone=await browser.newPage({viewport:{width:375,height:812}});
  try{
    for(const tab of [page,phone]){
      await fixture(tab,[shared]);
      await tab.goto('/card/'+shared.id);
      await tab.getByRole('button',{name:'Edit card',exact:true}).click();
    }
    await phone.getByLabel('Notes',{exact:true}).fill('Phone draft');
    await page.getByLabel('Notes',{exact:true}).fill('Desktop saved');
    await page.getByRole('button',{name:'Save Changes',exact:true}).click();
    await expect(page.getByText('Saved.',{exact:true})).toBeVisible();
    await phone.getByRole('button',{name:'Save Changes',exact:true}).click();
    await expect(phone.getByText(/Nothing was overwritten/)).toBeVisible();
    await expect(phone.getByLabel('Notes',{exact:true})).toHaveValue('Phone draft');
    expect(shared.notes).toBe('Desktop saved');
  }finally{await phone.close();}
});

test('interrupted collection fetch recovers without showing partial totals',async({page})=>{
  await fixture(page,Array.from({length:132},()=>row()));
  let failing=true;
  await page.route('**/rest/v1/cards?*',route=>{
    if(failing&&route.request().method()==='GET'&&new URL(route.request().url()).searchParams.get('offset')==='100')
      return route.fulfill({status:400,headers:{'access-control-allow-origin':'*'},json:{message:'Interrupted'}});
    return route.fallback();
  });
  await page.goto('/collection');
  await expect(page.getByRole('button',{name:'Retry loading cards'})).toBeVisible();
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(0);
  failing=false;
  await page.getByRole('button',{name:'Retry loading cards'}).click();
  await expect(page.locator('.kpiValue').first()).toHaveText('132');
});

test('overview loads totals and six recent cards without downloading the full collection',async({page})=>{
  const {calls}=await fixture(page,Array.from({length:10050},(_,i)=>row({player:'Home '+i,quantity:2,estimated_value_cad:1})));
  await page.goto('/vault');
  await expect(page.locator('.kpiValue').first()).toHaveText('20100');
  await expect(page.locator('.vaultCollectionCard')).toHaveCount(6);
  await expect(page.getByText('10050 of 10050 entries valued')).toBeVisible();
  expect(calls).not.toContain('GET /rest/v1/cards');
});

test('guided entry from empty collection saves once and shows the new card on mobile',async({page})=>{
  const backend=await fixture(page);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/collection');
  await page.getByRole('link',{name:'Guide me through it'}).click();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.getByRole('alert').filter({hasText:'name to continue'})).toBeVisible();
  await page.getByLabel('Sport',{exact:true}).selectOption('Baseball');
  await page.getByLabel('Player or team',{exact:true}).fill('First Player');
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.getByLabel('Card number',{exact:true}).fill('RC-42');
  await page.getByLabel('Quantity',{exact:true}).fill('0');
  await page.getByRole('button',{name:'Review card'}).click();
  await expect(page.getByText(/whole quantity/)).toBeVisible();
  await page.getByLabel('Quantity',{exact:true}).fill('2');
  await page.getByRole('button',{name:'Review card'}).click();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.getByLabel('Card number',{exact:true})).toHaveValue('RC-42');
  await page.getByRole('button',{name:'Review card'}).click();
  expect(backend.rows).toHaveLength(0);
  await page.getByRole('button',{name:'Save card',exact:true}).click();
  await expect(page.getByText('Your card is in the Vault')).toBeVisible();
  expect(backend.rows).toHaveLength(1);
  expect(backend.rows[0]).toMatchObject({quantity:2,player:'First Player',sport:'Baseball',card_number:'RC-42'});
  await expect(page.getByRole('link',{name:'View saved card'})).toHaveAttribute('href','/card/'+backend.rows[0].id);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('link',{name:'View collection',exact:true}).click();
  await expect(page.getByRole('link',{name:'View First Player'})).toBeVisible();
  await expect(page.getByText('Welcome to Card Vault',{exact:true})).toHaveCount(0);
});
test('welcome can be skipped and guided entry reopened from settings',async({page})=>{
  await fixture(page);
  await page.goto('/vault');
  await page.getByRole('button',{name:'Skip welcome on this device'}).click();
  await page.goto('/collection');
  await expect(page.getByRole('link',{name:'Scan your first card'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Guide me through it'})).toHaveCount(0);
  await page.goto('/account');
  await page.getByRole('link',{name:'Guided card entry'}).click();
  await page.getByLabel('Player or team',{exact:true}).fill('Keep My Draft');
  await page.getByRole('button',{name:'Switch to full form'}).click();
  await expect(page.getByLabel('Player',{exact:true})).toHaveValue('Keep My Draft');
});
test('guided entry keeps offline status distinct from a cloud save',async({page,context})=>{
  const db=await fixture(page);
  await page.goto('/manual?guide=1');
  await page.getByLabel('Player or team',{exact:true}).fill('Offline guided');
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.getByRole('button',{name:'Review card'}).click();
  await context.setOffline(true);
  await page.getByRole('button',{name:'Save card',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Saved on this device'})).toBeVisible();
  expect(db.rows).toHaveLength(0);
  await context.setOffline(false);
  await expect.poll(()=>db.rows.length).toBe(1);
  await expect(page.getByText('Your card is in the Vault')).toBeVisible();
});
test('welcome scanner includes photo tips and manual alternative',async({page})=>{
  await fixture(page);
  await page.goto('/vault');
  await page.getByRole('link',{name:'Scan your first card'}).click();
  await expect(page.getByText('Start with the front',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Enter manually',exact:true}).click();
  await expect(page.getByLabel('Player or team',{exact:true})).toBeVisible();
});

test('guided entry checks duplicates and preserves a draft when saving fails',async({page})=>{
  const db=await fixture(page,[row({player:'Known Player',year:'2023',card_number:'42'})]);
  const requests:URL[]=[];
  page.on('request',req=>{
    const url=new URL(req.url());
    if(req.method()==="GET"&&url.pathname==="/rest/v1/cards")requests.push(url);
  });
  await page.goto('/manual?guide=1');
  await page.getByLabel('Player or team',{exact:true}).fill('Known Player');
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.getByLabel('Year or season').fill('2023');
  await page.getByLabel('Card number',{exact:true}).fill('42');
  db.rows[0].brand='';
  await page.getByRole('button',{name:'Review card'}).click();
  await page.getByRole('button',{name:'Save card',exact:true}).click();
  await expect(page.getByRole('button',{name:'Add to existing quantity'})).toBeVisible();
  const candidates=requests.find(u=>u.searchParams.get("card_number")==="like.%42%")?.searchParams;
  expect(candidates?.get("year")).toBe("like.%2023%");
  expect(candidates?.get("user_id")).toBe("eq."+userId);
  expect(candidates?.get("select")).not.toMatch(/[*]|notes|image_url|price_evidence/);
  await page.route('**/rest/v1/cards?*',route=>route.request().method()==='POST'?route.fulfill({status:400,headers:{'access-control-allow-origin':'*'},json:{message:'Please retry this save'}}):route.fallback());
  await page.getByRole('button',{name:'Save separately'}).click();
  await expect(page.getByText('Please retry this save')).toBeVisible();
  await expect(page.getByText('Known Player',{exact:true})).toBeVisible();
  expect(db.rows.length).toBe(1);
});

test('simultaneous collector reconnects upload once and share empty cleanup checks',async({browser})=>{
  test.setTimeout(120000);
  const sessions=await Promise.all(Array.from({length:6},async(_,i)=>{
    const page=await browser.newPage({viewport:{width:i%2?390:1280,height:840}});
    const account={...user,id:randomUUID(),email:'collector'+i+'@example.test'};
    const db=await fixture(page,[],account);
    return {page,account,db};
  }));
  try {
    await Promise.all(sessions.map(async({page,db},i)=>{
      await page.goto('/manual');
      const player=page.getByLabel('Player',{exact:true});
      await expect(player).toBeVisible({timeout:45000});
      await page.context().setOffline(true);
      for(let j=0;j<5;j++){
        await player.fill('Collector '+i+' Player '+j);
        await page.getByRole('button',{name:'Save Card',exact:true}).click();
        await expect(player).toHaveValue('');
      }
      expect(db.rows).toHaveLength(0);
    }));
    await Promise.all(sessions.map(({page})=>page.context().setOffline(false)));
    await Promise.all(sessions.map(async({page,account,db},i)=>{
      await expect(page.getByText('Offline cards synced.')).toBeVisible({timeout:30000});
      expect(db.rows).toHaveLength(5);
      expect(db.rows.every(r=>r.user_id===account.id && r.player.startsWith('Collector '+i+' '))).toBe(true);
      expect(new Set(db.rows.map(r=>r.id)).size).toBe(5);
      expect(db.calls.filter(c=>c==='POST /rest/v1/cards')).toHaveLength(5);
    }));
    const checks=sessions.map(({db})=>db.calls.filter(c=>c==='GET /rest/v1/card_image_cleanup').length);
    console.log('Cleanup requests per collector',checks);
    expect(checks).toEqual(sessions.map(()=>1));
  }finally{await Promise.all(sessions.map(({page})=>page.close()));}
});

for(const action of ['Got it','Report a bug','Give feedback']){
  test('private beta welcome '+action,async({page})=>{
    await page.setViewportSize({width:360,height:720});
    await fixture(page,[row({quantity:1})]);
    let pending=true,checks=0,displays=0;
    await page.route('**/rpc/beta_welcome_seen',route=>{
      if(route.request().method()==='OPTIONS')return route.fallback();
      displays++;
      return route.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
    });
    await page.route('**/rpc/beta_welcome',route=>{
      if(route.request().method()==='OPTIONS')return route.fallback();
      if(route.request().postDataJSON().dismiss)pending=false;
      else checks++;
      return route.fulfill({json:pending,headers:{'access-control-allow-origin':'*'}});
    });
    await page.route('**/rpc/beta_reports',route=>route.request().method()==='OPTIONS'?route.fallback():route.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
    await page.goto('/');
    const dialog=page.getByRole('dialog',{name:/private beta/i});
    await expect(dialog).toBeVisible();
    await expect.poll(()=>displays).toBe(1);
    expect(pending).toBe(true);
    await dialog.getByRole('button',{name:action}).click();
    await expect(dialog).toBeHidden();
    expect(pending).toBe(false);
    if(action!=='Got it')await expect(page.getByLabel('Report type')).toHaveValue(action==='Report a bug'?'bug':'feedback');
    const before=checks;
    await page.reload();
    await expect.poll(()=>checks).toBeGreaterThan(before);
    await expect(dialog).toBeHidden();
  });
}

test("tester checklist saves progress and lets testers flag a blocker",async({page})=>{
  await fixture(page,[row({quantity:1})]);
  await page.setViewportSize({width:320,height:760});
  const saved:Record<string,string>={};
  await page.route('**/rpc/beta_checklist',route=>{
    if(route.request().method()==='OPTIONS')return route.fallback();
    const {task,choice,previous}=route.request().postDataJSON();
    if(task){
      expect(saved[task]??"todo").toBe(previous);
      saved[task]=choice;
    }
    return route.fulfill({json:saved,headers:{'access-control-allow-origin':'*'}});
  });
  await page.goto('/vault');
  await page.getByText('Beta testing checklist').click();
  await page.getByLabel('Add a card status').selectOption('done');
  await expect(page.getByText('1 of 6 done',{exact:true})).toBeVisible();
  await page.getByLabel('Scan a card status').selectOption('blocked');
  await expect(page.getByText('1 of 6 done · 1 blocked')).toBeVisible();
  await expect(page.getByRole('link',{name:'Report a bug'})).toHaveAttribute('href','/beta?type=bug#send-report');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.reload();
  await page.getByText('Beta testing checklist').click();
  await expect(page.getByLabel('Scan a card status')).toHaveValue("blocked");
  await page.getByLabel('Scan a card status').selectOption('todo');
  await expect(page.getByText('1 of 6 done',{exact:true})).toBeVisible();
});

for(const persistent of [false,true]){
  test("offline queue storage recovery "+(persistent?"persistent":"transient"),async({page})=>{
    await fixture(page);
    const events:string[]=[];
    await page.route('**/api/incidents',r=>{
      events.push(r.request().headers()['x-vault-event']);
      return r.fulfill({status:204});
    });
    await page.addInitScript((persist)=>{
      const open=IDBFactory.prototype.open;
      let failed=false;
      IDBFactory.prototype.open=function(name:string,version?:number){
        if(name==="shadowfox-pending-cards" && (!failed||persist) && !sessionStorage.getItem("allow-storage")){
          failed=true;
          throw new DOMException("Storage unavailable","InvalidStateError");
        }
        if(name==="shadowfox-pending-cards")sessionStorage.setItem("queue-opened","1");
        return open.call(this,name,version);
      };
    },persistent);
    await page.goto("/manual");
    await expect(page.getByLabel("Player",{exact:true})).toBeVisible();
    if(persistent){
      await expect(page.getByText("Offline storage unavailable")).toBeVisible();
      await expect.poll(()=>events.includes("queue")).toBe(true);
      await page.evaluate(()=>sessionStorage.setItem("allow-storage","1"));
      await page.getByRole("button",{name:"Retry storage check"}).click();
      await expect(page.getByText("Offline storage unavailable")).toHaveCount(0);
    }
    await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem("queue-opened"))).toBe("1");
    expect(events).not.toContain("upload");
    if(!persistent)expect(events).not.toContain("queue");
  });
}
test("offline queue retains a refused card and retries without duplicates",async({page,context})=>{
  const db=await fixture(page);
  const events:string[]=[];
  let refuse=true;
  await page.route("**/api/incidents",r=>{
    events.push(r.request().headers()['x-vault-event']);
    return r.fulfill({status:204});
  });
  await page.route("**/rest/v1/cards?*",r=>refuse&&r.request().method()==="POST"
    ?r.fulfill({status:403,json:{message:"Insert refused"},headers:{"access-control-allow-origin":"*"}}):r.fallback());
  await page.goto('/manual');
  await page.getByLabel('Player',{exact:true}).fill("Pending entry");
  await context.setOffline(true);
  await page.getByRole("button",{name:"Save Card",exact:true}).click();
  await expect(page.getByText(/1 entry saved on this device/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/Upload paused/)).toBeVisible();
  await expect.poll(()=>events.includes("upload")).toBe(true);
  expect(events).not.toContain("queue");
  expect(db.rows).toHaveLength(0);
  refuse=false;
  await page.getByRole("button",{name:"Retry upload"}).click();
  await expect(page.getByText("Offline cards synced.")).toBeVisible();
  expect(db.rows).toHaveLength(1);
});
