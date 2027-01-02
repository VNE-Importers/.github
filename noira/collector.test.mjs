import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { candidates, collect, getInstallationClient, makeJwt, run, githubClient } from './collector.mjs';
const repo='VNE-Importers/vne-pricing-studio';
const pr=(number,labels=['noira:track-debt'],full_name=repo)=>({number,labels:labels.map(name=>({name})),base:{repo:{full_name}},title:'untrusted text',body:'Never copy this'});
const issue=(n)=>({body:'<!-- vne-noira:debt:pr:'+n+' -->',state:'closed'});
const keys=generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{format:'pem',type:'spki'},privateKeyEncoding:{format:'pem',type:'pkcs8'}});
test('signed app JWT uses bounded lifetime and verifies',()=>{
  const jwt=makeJwt('123',keys.privateKey,1000);const [h,p,s]=jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(h,'base64url')).alg,'RS256');
  assert.deepEqual(JSON.parse(Buffer.from(p,'base64url')),{iat:940,exp:1480,iss:'123'});
  assert.ok(verify('RSA-SHA256',Buffer.from(h+'.'+p),keys.publicKey,Buffer.from(s,'base64url')));
  assert.throws(()=>makeJwt('x',keys.privateKey),/invalid/);
});
test('only explicitly tagged target PRs, dedupe even closed issues, skip security',()=>{
  assert.deepEqual(candidates([pr(4),pr(3),pr(2,['noira:track-debt','security']),pr(5,[]),pr(6,['noira:track-debt'],'other/repo'),pr(4),pr(0),pr(7,['noira:track-debt','secret'])],[issue(3)]),[4]);
});
test('dry-run fetches only and never issues writes',async()=>{
  const calls=[];const api=async(path,method)=>{calls.push([path,method]);return path.includes('/pulls?')?[pr(1),pr(2)]:[issue(2)];};
  assert.deepEqual(await collect(api),{mode:'dry-run',proposed:[1],created:[]});assert.ok(calls.every(x=>!x[1]));
});
test('apply is capped, checks duplicates and never copies content',async()=>{
  const posts=[];let searches=0;const api=async(path,method,body)=>{
    if(path.includes('/pulls?'))return [pr(1),pr(2),pr(3),pr(4),pr(5)];
    if(method==='POST'){posts.push(body);return {number:100+posts.length};}
    return ++searches>1?[issue(2)]:[];
  };
  const result=await collect(api,{apply:true});assert.equal(posts.length,2);assert.deepEqual(result.created.map(x=>x.source),[1,3]);assert.ok(posts.every(x=>!JSON.stringify(x).includes('untrusted text')&&!JSON.stringify(x).includes('Never copy')));
});
test('pagination cap fails closed before writing',async()=>{
  let posts=0;const api=async(_,method)=>{if(method==='POST')posts++;return Array.from({length:100},(_,i)=>pr(i+1));};
  await assert.rejects(collect(api,{apply:true}),/bounded pagination/);assert.equal(posts,0);
});
test('app installation scope and least privilege token, dry and write',async()=>{
 for(const apply of [false,true]){
  const calls=[];const fake=async(url,opt)=>{calls.push([url.pathname,opt]);const data=url.pathname==='/app/installations/42'?{account:{login:'VNE-Importers'},target_type:'Organization'}:url.pathname.endsWith('access_tokens')?{token:'synthetic-test-token'}:{total_count:1,repositories:[{full_name:repo}]};return {ok:true,json:async()=>data};};
  await getInstallationClient({appId:'123',installationId:'42',key:keys.privateKey,apply,fetcher:fake});
  assert.deepEqual(JSON.parse(calls[1][1].body),{repositories:['vne-pricing-studio'],permissions:{issues:apply?'write':'read',pull_requests:'read',metadata:'read'}});
  assert.equal(calls[2][1].headers.Authorization,'Bearer synthetic-test-token');
 }
});
test('wrong org and expanded token scope fail closed',async()=>{
 const args={appId:'123',installationId:'42',key:keys.privateKey};
 await assert.rejects(getInstallationClient({...args,fetcher:async()=>({ok:true,json:async()=>({account:{login:'other'},target_type:'Organization'})})}),/VNE organization/);
 const fake=async(url)=>({ok:true,json:async()=>url.pathname.endsWith('/42')?{account:{login:'VNE-Importers'},target_type:'Organization'}:url.pathname.endsWith('access_tokens')?{token:'synthetic-test-token'}:{total_count:2,repositories:[{full_name:repo},{full_name:'other/repo'}]}});
 await assert.rejects(getInstallationClient({...args,fetcher:fake}),/scope/);
});
test('write requires explicit double gate before authentication',async()=>{
 await assert.rejects(run({args:['--apply'],env:{},fetcher:async()=>assert.fail('unexpected network')}),/Writes require/);
});
test('ambiguous write aborts, no retries or other writes',async()=>{
 let posts=0;const api=async(path,method)=>{if(method==='POST'){posts++;return {};};return path.includes('/pulls?')?[pr(1),pr(2)]:[];};
 await assert.rejects(collect(api,{apply:true}),/ambiguous/);assert.equal(posts,1);
});
test('API refuses foreign origin/redirect and redacts provider error',async()=>{
 let calls=0;
 const api=githubClient('fake-fixture-token',async(url,opt)=>{calls++;assert.equal(url.origin,'https://api.github.com');assert.equal(opt.redirect,'error');return {ok:false,status:403,json:async()=>({message:'private provider message'})};});
 await assert.rejects(api('//other.example/path'),/Invalid API path/);
 await assert.rejects(api('/repos/test/repo'),e=>e.message.includes('403')&&!e.message.includes('fixture-token')&&!e.message.includes('private provider message'));
 assert.equal(calls,1);
});
test('end-to-end dry run uses scoped installation token, no issue creation',async()=>{
 const methods=[];
 const fake=async(url,opt)=>{
 methods.push([url.pathname,opt.method]);
 let data;
 if(url.pathname==='/app/installations/42')data={account:{login:'VNE-Importers'},target_type:'Organization'};
 else if(url.pathname.endsWith('/access_tokens'))data={token:'synthetic-test-token'};
 else if(url.pathname==='/installation/repositories')data={total_count:1,repositories:[{full_name:repo}]};
 else if(url.pathname.endsWith('/pulls'))data=[pr(4)];
 else data=[];
 return {ok:true,json:async()=>data};
 };
 assert.deepEqual(await run({args:[],env:{NOIRA_APP_ID:'123',NOIRA_INSTALLATION_ID:'42',NOIRA_APP_PRIVATE_KEY:keys.privateKey},fetcher:fake}),{mode:'dry-run',proposed:[4],created:[]});
 assert.equal(methods.filter(x=>x[1]==='POST').length,1);
});
