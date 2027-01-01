import { test, expect } from '@playwright/test';
import {mockRange} from './password-range';
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'collector@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const token = [Buffer.from('{"alg":"HS256"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now()/1000)+3600, role: 'authenticated' })).toString('base64url'), 'fixture'].join('.');
const session = { access_token: token, refresh_token: 'fixture-refresh', expires_at: Math.floor(Date.now()/1000)+3600, expires_in: 3600, token_type: 'bearer', user };

test('Tim Hortons sign-in returns to the tracker on the same domain', async ({page}) => {
  await page.route('http://127.0.0.1:54321/**', route => {
    const path=new URL(route.request().url()).pathname;
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    return route.fulfill({headers,json:route.request().method()==='OPTIONS'?{}:path==='/auth/v1/token'?session:path==='/auth/v1/user'?user:path==='/rest/v1/profiles'?[{username:'Alex Chen'}]:[]});
  });
  await page.route('https://shadowfox-tims-tracker.vercel.app/**', route => route.abort());
  await page.goto('/tim-hortons');
  await expect(page).toHaveURL(/\/login\?next=tim-hortons$/);
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.locator('form').getByRole('button',{name:'Log In',exact:true}).click();
  await expect(page).toHaveURL('http://127.0.0.1:3001/tim-hortons');
  await expect(page.locator('.overviewGreeting')).toHaveText('Welcome back, Alex!');
});

test('password visibility and remember me choose tab storage or persistent storage', async ({ page, browser }) => {
  await page.route('http://127.0.0.1:54321/**', route => {
    const path = new URL(route.request().url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
    return route.fulfill({ headers, json: path === '/auth/v1/token' ? session : path === '/auth/v1/user' ? user : [] });
  });
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByRole('button', { name: 'Show password', exact: true }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password', exact: true }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByRole('checkbox', { name: 'Remember me on this device' }).uncheck();
  await page.locator('form').getByRole('button', { name: 'Log In', exact: true }).click();
  await expect(page).toHaveURL(/\/vault$/);
  expect(await page.evaluate(() => localStorage.getItem('sb-127-auth-token'))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem('sb-127-auth-token'))).toBeTruthy();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
  await page.goto('/account');
  const stay = page.getByLabel('Stay signed in on this device');
  await expect(stay).toBeEnabled();
  await expect(stay).not.toBeChecked();
  await stay.check();
  expect(await page.evaluate(() => !!localStorage.getItem('sb-127-auth-token'))).toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem('sb-127-auth-token'))).toBeNull();
  await page.reload();
  await expect(stay).toBeChecked();
  await stay.uncheck();
  expect(await page.evaluate(() => localStorage.getItem('sb-127-auth-token'))).toBeNull();
  expect(await page.evaluate(() => !!sessionStorage.getItem('sb-127-auth-token'))).toBe(true);
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByRole('checkbox', { name: 'Remember me on this device' }).check();
  await page.locator('form').getByRole('button', { name: 'Log In', exact: true }).click();
  await expect(page).toHaveURL(/\/vault$/);
  expect(await page.evaluate(() => localStorage.getItem('sb-127-auth-token'))).toBeTruthy();
  expect(await page.evaluate(() => sessionStorage.getItem('sb-127-auth-token'))).toBeNull();
  const saved = await page.context().storageState();
  const context = await browser.newContext({ storageState: saved });
  const reopened = await context.newPage();
  await reopened.route('http://127.0.0.1:54321/**', route => route.fulfill({ json: [] }));
  await reopened.goto('http://127.0.0.1:3001/login');
  await expect(reopened).toHaveURL(/\/vault$/);
  await context.close();
});

test('account settings persist only the name, verify current password, and expose real logo', async ({ page }) => {
  let username = 'Collector';
  const writes: any[] = [];
  await page.addInitScript(s => localStorage.setItem('sb-127-auth-token', JSON.stringify(s)), session);
  await page.route('http://127.0.0.1:54321/**', async route => {
    const req = route.request(); const path = new URL(req.url()).pathname;
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
    if (path === '/rest/v1/profiles') {
      if (req.method() === 'PATCH') { const body = req.postDataJSON(); writes.push(body); username = body.username; }
      return route.fulfill({ headers, json: { username, role: 'user' } });
    }
    if (path === '/auth/v1/token') {
      const body = req.postDataJSON();
      if (body.password !== 'old-password') return route.fulfill({ status: 400, headers, json: { message: 'Invalid credentials' } });
      return route.fulfill({ headers, json: session });
    }
    if (path === '/auth/v1/user') { if (req.method() === 'PUT') writes.push(req.postDataJSON()); return route.fulfill({ headers, json: user }); }
    return route.fulfill({ headers, json: [] });
  });
  await page.goto('/account');
  await expect(page.getByLabel('Display name')).toHaveValue('Collector');
  await expect(page.locator('.brandRealLogo')).toHaveAttribute('src', '/icons/shadowfox-192.png');
  await page.getByLabel('Display name').fill('My new name');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByRole('status').filter({hasText:'Name saved.'})).toHaveText('Name saved.');
  await expect(page.locator('.overviewGreeting')).toHaveText('Welcome back, My!');
  expect(writes[0]).toEqual({ username: 'My new name' });
  await page.reload();
  await expect(page.getByLabel('Display name')).toHaveValue('My new name');
  const range=await mockRange(page,'new-password');
  await page.getByLabel('Current password', { exact: true }).fill('wrong-password');
  await page.getByLabel('New password', { exact: true }).fill('new-password');
  await page.getByLabel('Confirm new password', { exact: true }).fill('new-password');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByRole('status').filter({hasText:'current password is incorrect'})).toBeVisible();
  expect(writes).toHaveLength(1);
  await page.getByLabel('Current password', { exact: true }).fill('old-password');
  expect(range.calls).toBe(0);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByText(/appeared in a data breach/)).toBeVisible();
  expect(writes).toHaveLength(1);
  range.mode='safe';
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByRole('status').filter({hasText:'Password updated.'})).toHaveText('Password updated.');
  expect(writes[1]).toMatchObject({ password: 'new-password' });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('beta registration checks invitation before signup and keeps login open',async({page})=>{
  let mode='closed',signup='';
  await page.route('http://127.0.0.1:54321/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if(req.method()==='OPTIONS')return route.fulfill({headers,body:''});
    if(path.endsWith('/beta_registration'))return route.fulfill({headers,json:{mode,valid:req.postDataJSON().invitation==='sample-code'}});
    if(path==='/auth/v1/signup')signup=req.postDataJSON().data.beta_code;
    await route.fulfill({headers,json:{}});
  });
  await page.goto('/login');
  await page.locator('.authTabs').getByText('Create Account').click();
  await expect(page.getByText(/Registration is paused/)).toBeVisible();
  await page.getByRole('button',{name:'Log In',exact:true}).first().click();
  await expect(page.getByLabel('Email',{exact:true})).toBeVisible();
  mode='open';
  await page.locator('.authTabs').getByText('Create Account').click();
  await expect(page.getByLabel('Username')).toBeVisible();
  await expect(page.getByLabel('Invitation code')).toHaveCount(0);
  mode='invite';
  const code='abcd'.repeat(8);
  await page.goto('/login#invite='+code);
  await expect(page.getByLabel('Invitation code')).toHaveValue(code);
  await expect(page).toHaveURL(/\/login$/);
  expect(signup).toBe('');
  await page.goto('/login#invite='+'1234'.repeat(8));
  await expect(page.getByLabel('Invitation code')).toHaveValue('1234'.repeat(8));
  await page.getByLabel('Invitation code').fill('bad');
  await page.getByLabel('Username').fill('Collector');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  const range=await mockRange(page,'test-fixture-password');
  await page.locator('input[type=password]').fill('test-fixture-password');
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(/unused invitation/)).toBeVisible();
  expect(signup).toBe('');
  await page.getByLabel('Invitation code').fill('sample-code');
  expect(range.calls).toBe(0);
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(/appeared in a data breach/)).toBeVisible();
  expect(signup).toBe('');
  range.mode='down';
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(/couldn’t check this password/)).toBeVisible();
  expect(signup).toBe('');
  range.mode='safe';
  await page.locator('form button[type=submit]').click();
  await expect.poll(()=>signup).toBe('sample-code');
});

test('beta mobile feedback, triage and invitation controls',async({page})=>{
  await page.setViewportSize({width:320,height:790});
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),session);
  const reports:any[]=[],invites:any[]=[];
  let mode='open';
  await page.route('http://127.0.0.1:54321/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if(req.method()==='OPTIONS')return route.fulfill({headers,body:''});
    if(path.endsWith('/beta_reports')){
      const {submission}=req.postDataJSON();
      if(submission)reports.push({...submission,id:'test',created:new Date().toISOString(),status:'New'});
      return route.fulfill({headers,json:reports});
    }
    if(path==='/rest/v1/profiles')return route.fulfill({headers,json:{id:user.id,role:'admin',username:'Admin'}});
    if(path.endsWith('/beta_admin')){
      const {action,payload}=req.postDataJSON();
      if(action==='mode')mode=payload.mode;
      if(action==='status')reports[0].status=payload.status;
      if(action==='issue')invites.push({code:'abcd'.repeat(8),expires:new Date(Date.now()+3600000).toISOString()});
      if(action==='revoke')invites[0].revoked=new Date().toISOString();
      return route.fulfill({headers,json:{reports,invites,mode}});
    }
    return route.fulfill({headers,json:path==='/auth/v1/user'?user:[]});
  });
  await page.goto('/beta');
  await page.getByLabel('Report type').selectOption('bug');
  await page.getByLabel('Title',{exact:true}).fill('Photo preview');
  await page.locator('textarea').fill('The preview was blank after cropping.');
  await page.getByText('Submit bug').click();
  await expect(page.locator('summary').filter({hasText:'Photo preview'})).toBeVisible();
  await page.getByLabel('Report type').selectOption('feedback');
  await page.getByLabel('Title',{exact:true}).fill('Export');
  await page.locator('textarea').fill('Please add an export format.');
  await page.getByText('Send feedback').click();
  await expect(page.locator('summary').filter({hasText:'Export'})).toBeVisible();
  let from='',sent=0;
  const history:any[]=[];
  await page.route('**/api/admin/beta-email',async route=>{
    const req=route.request();
    if(req.method()==='GET')return route.fulfill({json:{from,history}});
    const body=req.postDataJSON();
    if(body.action==='configure')from=body.from;
    if(body.action==='send'){
      sent++;
      history.push({...body,state:'sent',started:new Date().toISOString()});
    }
    return route.fulfill({json:{ok:true}});
  });
  await page.goto('/admin/beta');
  page.on('dialog',d=>d.accept());
  await page.getByLabel('New accounts').selectOption('invite');
  await page.getByText('Save registration').click();
  await expect(page.getByText('Live · Invitation only')).toBeVisible();
  await page.getByText('Generate code').click();
  await expect(page.getByText('Copy code')).toBeVisible();
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async(text:string)=>{document.body.dataset.copied=text}
  }}));
  await page.getByText('Copy invite link').click();
  await expect(page.locator('body')).toHaveAttribute('data-copied','https://www.shadowfoxcards.ca/login#invite='+'abcd'.repeat(8));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Set up sender'}).click();
  await page.getByLabel('Sender email').fill('admin@example.test');
  await page.getByLabel('Resend API key').fill('re_test_dummy_key');
  await page.getByText('Save sender').click();
  await page.getByLabel('Tester name').fill('Alice');
  await page.getByLabel('Tester email').fill('alice@example.test');
  await page.getByText('Preview invitation').click();
  const preview=page.frameLocator('iframe[title="Invitation email preview"]');
  await expect(preview.getByText("Hi Alice,")).toBeVisible();
  await expect(preview.getByRole("link",{name:"Join the Beta"})).toHaveAttribute("href","https://www.shadowfoxcards.ca/login#invite="+"abcd".repeat(8));
  await expect(preview.locator("body")).not.toContainText("#invite=");
  expect(sent).toBe(0);
  await page.getByRole('button',{name:'Send invitation'}).click();
  await expect(page.getByText(/Accepted by email service/)).toBeVisible();
  expect(sent).toBe(1);
  await expect(page.getByText('Preview invitation')).toHaveCount(0);
  await page.getByText('Revoke',{exact:true}).click();
  await page.getByText('Show history').click();
  await expect(page.getByText('Revoked',{exact:true})).toBeVisible();
  await expect(page.getByText('Copy invite link')).toHaveCount(0);
  await page.getByLabel('Show reports').selectOption('bug');
  await page.locator('summary').filter({hasText:'Photo preview'}).click();
  await page.getByLabel('Report status').selectOption('Resolved');
  await expect(page.getByText('Bug · Resolved')).toBeVisible();
});

test('storefront and Vault pages welcome signed-in collectors by first name and keep email private', async ({ page }) => {
  let name = 'Alex Chen';
  await page.route('http://127.0.0.1:54321/**', route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {'access-control-allow-origin':'*', 'access-control-allow-headers':'*, authorization'};
    if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
    if (url.pathname === '/rest/v1/profiles' && url.searchParams.get('select') === 'username') {
      expect(url.searchParams.get('id')).toBe('eq.' + user.id);
      return route.fulfill({ headers, json: request.headers().accept?.includes('vnd.pgrst.object') ? { username: name } : [{ username: name }] });
    }
    return route.fulfill({ headers, json: url.pathname === '/auth/v1/user' ? user : [] });
  });
  await page.goto('/shop');
  await expect(page.getByRole('link', {name:'Sign In', exact:true})).toBeVisible();
  await expect(page.locator('.shopGreeting')).toHaveCount(0);
  await page.evaluate(s => localStorage.setItem('sb-127-auth-token', JSON.stringify(s)), session);
  await page.reload();
  await expect(page.locator('.shopGreeting')).toHaveText('Welcome back, Alex!');
  await page.getByRole('link', { name: 'My Vault', exact: true }).click();
  await expect(page).toHaveURL(/\/vault$/);
  const greeting = page.locator('.overviewGreeting');
  await expect(greeting).toHaveText('Welcome back, Alex!');
  await page.setViewportSize({width:320,height:840});
  name = '  Anne-Marie   Chen  ';
  await page.reload();
  await expect(greeting).toHaveText('Welcome back, Anne-Marie!');
  for (const path of ['/scan', '/binders', '/analytics', '/account', '/help']) {
    await page.goto(path);
    await expect(greeting).toHaveText('Welcome back, Anne-Marie!');
    await expect(greeting).toHaveCount(1);
  }
  await page.goto('/vault');
  name = 'A'.repeat(80);
  await page.reload();
  await expect(greeting).toHaveText('Welcome back, ' + name + '!');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (name of ['', user.email]) {
    const loaded = page.waitForResponse(r => r.url().includes('/rest/v1/profiles?select=username') && r.request().method() === 'GET');
    await page.reload();
    await loaded;
    await expect(greeting).toHaveText('Welcome back!');
  }
});
