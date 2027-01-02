import test from 'node:test';
import assert from 'node:assert/strict';
import {runFederatedDryRun, main} from './federated-dry-run.mjs';
const env={GITHUB_REPOSITORY:'VNE-Importers/.github',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',NOIRA_PILOT_ENABLED:'true',NOIRA_APP_CLIENT_ID:'synthetic_client_id',ACTIONS_ID_TOKEN_REQUEST_URL:'https://fixture.actions.githubusercontent.com/request',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'synthetic-request'};
const perms={issues:'read',pull_requests:'read',metadata:'read'};
function fixture({permissionOverride,scopeOverride,installationOverride}={}) {
 const calls=[];
 const fetcher=async(raw,opt)=>{
  const u=new URL(raw);calls.push({url:u,method:opt.method||'GET',body:opt.body&&JSON.parse(opt.body),auth:opt.headers.Authorization});
  let value;
  if(u.hostname==='fixture.actions.githubusercontent.com'){assert.equal(u.searchParams.get('audience'),'https://github.com/login/oauth');value={value:'oidc-fixture'};}
  else if(u.pathname==='/orgs/VNE-Importers/installation') {assert.equal(u.searchParams.get('client_id'),env.NOIRA_APP_CLIENT_ID);value={id:42,account:{login:'VNE-Importers'},target_type:'Organization',repository_selection:'selected',...installationOverride};}
  else if(u.pathname==='/app/installations/42/access_tokens') {assert.equal(u.searchParams.get('client_id'),env.NOIRA_APP_CLIENT_ID);value={token:'installation-fixture',permissions:permissionOverride||perms};}
  else if(u.pathname==='/installation/repositories') value=scopeOverride||{total_count:1,repositories:[{full_name:'VNE-Importers/vne-pricing-studio'}]};
  else if(u.pathname.endsWith('/pulls')) value=[{number:987654,base:{repo:{full_name:'VNE-Importers/vne-pricing-studio'}},labels:[{name:'noira:track-debt'}]}];
  else if(u.pathname.endsWith('/issues')) value=[];
  else if(u.pathname==='/installation/token'&&opt.method==='DELETE') return {ok:true,status:204};
  else assert.fail('unexpected URL '+u.pathname);
  return {ok:true,status:200,json:async()=>value};
 };
 return {calls,fetcher};
}
test('manual main dry-run downscopes, never writes an issue, revokes and hides private metadata',async()=>{
 const {calls,fetcher}=fixture();
 assert.deepEqual(await runFederatedDryRun({env,fetcher}),{mode:'dry-run',verified:true});
 assert.deepEqual(calls.filter(c=>c.method==='POST').map(c=>c.body),[{repositories:['vne-pricing-studio'],permissions:perms}]);
 assert.equal(calls.at(-1).method,'DELETE'); assert.equal(calls.at(-1).url.pathname,'/installation/token');
 assert.ok(calls.filter(c=>c.url.pathname.endsWith('/pulls')||c.url.pathname.endsWith('/issues')).every(c=>c.method==='GET'));
});
test('disabled, non-main, wrong repository and untrusted event never authenticate',async()=>{
 for(const change of [{NOIRA_PILOT_ENABLED:'false'},{GITHUB_REF:'refs/heads/other'},{GITHUB_REPOSITORY:'other/repo'},{GITHUB_EVENT_NAME:'pull_request_target'}])
  await assert.rejects(runFederatedDryRun({env:{...env,...change},fetcher:async()=>assert.fail('network')}),/not enabled/);
});
test('untrusted OIDC request URL fails closed',async()=>await assert.rejects(runFederatedDryRun({env:{...env,ACTIONS_ID_TOKEN_REQUEST_URL:'https://evil.example/request'},fetcher:async()=>assert.fail('network')}),/issuer/));
test('wrong or all-repo installation does not mint token',async()=>{
 for(const installationOverride of [{repository_selection:'all'},{account:{login:'other'}},{suspended_at:'today'}]){
  const {calls,fetcher}=fixture({installationOverride});
  await assert.rejects(runFederatedDryRun({env,fetcher}),/Unexpected Noira installation/);
  assert.ok(calls.every(c=>c.method!=='POST'));
 }
});
test('overbroad token permissions or repository scope fails closed and revokes',async()=>{
 for(const opts of [{permissionOverride:{...perms,issues:'write'}},{permissionOverride:{...perms,contents:'read'}},{scopeOverride:{total_count:2,repositories:[{full_name:'VNE-Importers/vne-pricing-studio'},{full_name:'VNE-Importers/other'}]}}]){
  const {calls,fetcher}=fixture(opts);
  await assert.rejects(runFederatedDryRun({env,fetcher}),/Unexpected installation token/);
  assert.equal(calls.at(-1).method,'DELETE');
  assert.ok(calls.every(c=>!c.url.pathname.endsWith('/pulls')&&!c.url.pathname.endsWith('/issues')));
 }
});
test('public log surface exposes only generic pass or failure',async()=>{
 const lines=[];const log=m=>lines.push(m);const error=log;
 assert.equal(await main({runner:async()=>({private:'private provider data'}),log,error}),0);
 assert.equal(await main({runner:async()=>{throw new Error('private token');},log,error}),1);
 assert.deepEqual(lines,['Noira read-only pilot verified; token revoked.','Noira dry run failed. Review the trusted configuration and installation.']);
});
test('OIDC failures and invalid tokens fail before GitHub requests',async()=>{
 for (const fetcher of [async()=>{throw new Error('network')},async()=>({ok:false}),async()=>({ok:true,json:async()=>({})})])
  await assert.rejects(runFederatedDryRun({env,fetcher}),/OIDC/);
 await assert.rejects(runFederatedDryRun({env:{...env,ACTIONS_ID_TOKEN_REQUEST_TOKEN:''},fetcher:async()=>assert.fail('network')}),/Missing/);
});
test('revocation error fails the pilot instead of reporting success',async()=>{
 const {fetcher}=fixture();
 for (const response of [async()=>{throw new Error('network')},async()=>({status:500})]){
   await assert.rejects(runFederatedDryRun({env,fetcher:(u,opt)=>new URL(u).pathname==='/installation/token'?response():fetcher(u,opt)}),/revocation/);
 }
});
