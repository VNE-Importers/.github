import { createSign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const ORG = 'VNE-Importers';
const REPO = 'vne-pricing-studio';
const TARGET = ORG + '/' + REPO;
const BASE = 'https://api.github.com';
const LABEL = 'noira:track-debt';
const MAX_PAGES = 10;
const WRITE_LIMIT = 3;
const marker = n => '<!-- vne-noira:debt:pr:' + n + ' -->';
const safeNumber = n => Number.isSafeInteger(n) && n > 0;
const sameTarget = s => typeof s === 'string' && s.toLowerCase() === TARGET.toLowerCase();
const sensitive = /security|vulnerab|secret|credential|embargo|private/i;

export function makeJwt(appId, privateKey, nowSeconds = Math.floor(Date.now()/1000)) {
  if (!/^\d+$/.test(appId || '') || !privateKey) throw new Error('App credentials missing or invalid');
  const part = v => Buffer.from(JSON.stringify(v)).toString('base64url');
  const data = part({alg:'RS256',typ:'JWT'}) + '.' + part({iat:nowSeconds-60,exp:nowSeconds+480,iss:appId});
  try { return data + '.' + createSign('RSA-SHA256').update(data).sign(privateKey).toString('base64url'); }
  catch { throw new Error('GitHub App key is invalid'); }
}

export function githubClient(token, fetcher=fetch) {
  if (!token) throw new Error('Missing GitHub authorization');
  return async (path, method='GET', body) => {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid API path');
    const url = new URL(path, BASE);
    if (url.origin !== BASE) throw new Error('Invalid API origin');
    let res;
    try {
      res=await fetcher(url, {method, redirect:'error', signal:AbortSignal.timeout(15000), headers:{
        Authorization:'Bearer '+token, Accept:'application/vnd.github+json',
        'X-GitHub-Api-Version':'2022-11-28', 'User-Agent':'vne-noira-collector',
        ...(body ? {'Content-Type':'application/json'} : {})
      }, ...(body ? {body:JSON.stringify(body)} : {})});
    } catch { throw new Error('GitHub request failed; no automatic retry'); }
    if (!res.ok) throw new Error('GitHub request failed with HTTP '+res.status+'; no automatic retry');
    try { return await res.json(); } catch { throw new Error('Invalid GitHub response'); }
  };
}

export async function getInstallationClient({appId, installationId, key, apply=false, fetcher=fetch}) {
  if (!/^\d+$/.test(installationId || '')) throw new Error('Installation ID missing or invalid');
  const app=githubClient(makeJwt(appId,key),fetcher);
  const installation=await app('/app/installations/'+installationId);
  if (installation?.account?.login?.toLowerCase() !== ORG.toLowerCase() || installation?.target_type !== 'Organization' || installation?.suspended_at) throw new Error('Installation is not the active VNE organization installation');
  const result=await app('/app/installations/'+installationId+'/access_tokens','POST',{
    repositories:[REPO],permissions:{issues:apply?'write':'read',pull_requests:'read',metadata:'read'}
  });
  const token=result?.token;
  if (typeof token!=='string'||!token) throw new Error('No installation token received');
  const api=githubClient(token,fetcher);
  const scope=await api('/installation/repositories?per_page=100');
  if(scope?.total_count!==1||scope?.repositories?.length!==1||!sameTarget(scope.repositories[0]?.full_name)) throw new Error('Installation token scope does not match pilot repository');
  return api;
}

async function list(api, endpoint) {
  const out=[];
  for(let page=1;page<=MAX_PAGES;page++){
    const data=await api(endpoint+'&per_page=100&page='+page);
    if(!Array.isArray(data)) throw new Error('Invalid GitHub list response');
    out.push(...data);
    if(data.length<100) return out;
  }
  throw new Error('Scan exceeds bounded pagination; no writes made');
}

export function candidates(pulls, issues){
  const seen=new Set();
  const output=[];
  for(const pr of pulls){
    if(!safeNumber(pr?.number)||!sameTarget(pr?.base?.repo?.full_name)||seen.has(pr.number)) continue;
    const labels=(Array.isArray(pr.labels)?pr.labels:[]).map(x=>typeof x?.name==='string'?x.name.toLowerCase():'');
    // An explicit maintainer-applied label is a positive signal, never infer
    // from PR content. Do not copy titles, bodies, code, or security details.
    if(!labels.includes(LABEL)||labels.some(x=>sensitive.test(x))) continue;
    seen.add(pr.number);
    if(issues.some(i=>typeof i?.body==='string'&&i.body.includes(marker(pr.number)))) continue;
    output.push(pr.number);
  }
  return output.sort((a,b)=>a-b);
}

export async function collect(api,{apply=false}={}){
  const prefix='/repos/'+TARGET;
  const pulls=await list(api,prefix+'/pulls?state=all&sort=updated&direction=desc');
  const issues=await list(api,prefix+'/issues?state=all&sort=updated&direction=desc');
  const proposed=candidates(pulls,issues);
  const created=[];
  if(!apply) return {mode:'dry-run',proposed,created};
  for(const n of proposed.slice(0,WRITE_LIMIT)){
    // Recheck the existing marker immediately before each write. The pilot is
    // single-run/manual only; do not schedule concurrent instances.
    const current=await list(api,prefix+'/issues?state=all&sort=updated&direction=desc');
    if(current.some(i=>typeof i?.body==='string'&&i.body.includes(marker(n)))) continue;
    const result=await api(prefix+'/issues','POST',{
      title:'Technical debt review: PR #'+n,
      body:marker(n)+'\n\nA maintainer explicitly marked PR #'+n+' for technical-debt follow-up. Review the original context, impact, alternatives, risk and acceptance tests. No remediation, release or price change is authorized by this issue.\n\nFor security-sensitive findings, use the private security process instead of public issues.'
    });
    if(!safeNumber(result?.number)) throw new Error('Issue creation response ambiguous; inspect GitHub before retrying');
    created.push({source:n,issue:result.number});
  }
  return {mode:'apply',proposed,created};
}

export async function run({args=process.argv.slice(2),env=process.env,fetcher=fetch}={}){
  if(args.some(x=>x!=='--apply')||args.length>1) throw new Error('Usage: node collector.mjs [--apply]');
  const apply=args.includes('--apply');
  if(apply&&env.NOIRA_ALLOW_WRITE!=='1') throw new Error('Writes require NOIRA_ALLOW_WRITE=1 and --apply');
  const api=await getInstallationClient({appId:env.NOIRA_APP_ID,installationId:env.NOIRA_INSTALLATION_ID,key:env.NOIRA_APP_PRIVATE_KEY,apply,fetcher});
  return collect(api,{apply});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  run().then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.message);process.exitCode=1;});
}
