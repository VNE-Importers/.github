import { pathToFileURL } from 'node:url';
import { githubClient, collect } from './collector.mjs';

const repo = 'VNE-Importers/vne-pricing-studio';
const perms = { issues:'read', pull_requests:'read', metadata:'read' };
const validId = id => /^[A-Za-z0-9_]{10,100}$/.test(id || '');
function assertContext(env) {
  if (env.GITHUB_REPOSITORY !== 'VNE-Importers/.github' ||
      env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      env.NOIRA_PILOT_ENABLED !== 'true' || !validId(env.NOIRA_APP_CLIENT_ID)) {
    throw new Error('Noira pilot is not enabled for this trusted manual workflow');
  }
}
async function requestOidc(env, fetcher) {
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) throw new Error('Missing Actions OIDC context');
  const endpoint = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  if (endpoint.protocol !== 'https:' || !endpoint.hostname.endsWith('.actions.githubusercontent.com') ||
      endpoint.username || endpoint.password) throw new Error('Unexpected OIDC issuer endpoint');
  endpoint.searchParams.set('audience','https://github.com/login/oauth');
  let response;
  try { response = await fetcher(endpoint,{redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}}); }
  catch { throw new Error('OIDC request failed'); }
  if (!response.ok) throw new Error('OIDC request failed');
  const {value}=await response.json();
  if (typeof value !== 'string' || !value) throw new Error('OIDC response invalid');
  return value;
}
async function revoke(token,fetcher) {
  let response;
  try { response=await fetcher('https://api.github.com/installation/token',{
    method:'DELETE',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
  } catch { throw new Error('Installation token revocation could not be verified'); }
  if (response.status !== 204) throw new Error('Installation token revocation could not be verified');
}
export async function runFederatedDryRun({env=process.env,fetcher=fetch}={}) {
  assertContext(env);
  const app=githubClient(await requestOidc(env,fetcher),fetcher);
  const query='?client_id='+encodeURIComponent(env.NOIRA_APP_CLIENT_ID);
  const i=await app('/orgs/VNE-Importers/installation'+query);
  if (!Number.isSafeInteger(i?.id) || i.id<=0 || i.account?.login?.toLowerCase()!=='vne-importers' ||
      i.target_type!=='Organization' || i.repository_selection!=='selected' || i.suspended_at) {
    throw new Error('Unexpected Noira installation');
  }
  const result=await app('/app/installations/'+i.id+'/access_tokens'+query,'POST',{repositories:['vne-pricing-studio'],permissions:perms});
  if (typeof result?.token!=='string'||!result.token) throw new Error('No installation token received');
  try {
    if (!result.permissions || Object.keys(result.permissions).length!==Object.keys(perms).length ||
        Object.entries(perms).some(([k,v])=>result.permissions[k]!==v)) throw new Error('Unexpected installation token permissions');
    const api=githubClient(result.token,fetcher);
    const scope=await api('/installation/repositories?per_page=100');
    if(scope?.total_count!==1||scope?.repositories?.length!==1||scope.repositories[0]?.full_name?.toLowerCase()!==repo.toLowerCase()) throw new Error('Unexpected installation token scope');
    const r=await collect(api,{apply:false});
    if (r.mode!=='dry-run'||r.created.length) throw new Error('Unexpected collector result');
    // Public runner logs must not reveal private repository PR numbers or counts.
    return {mode:'dry-run',verified:true};
  } finally { await revoke(result.token,fetcher); }
}
export async function main({runner=runFederatedDryRun,log=console.log,error=console.error}={}) {
  try {
    await runner();
    log('Noira read-only pilot verified; token revoked.');
    return 0;
  } catch {
    // Fail closed without exposing claims, tokens, provider bodies or private PR metadata.
    error('Noira dry run failed. Review the trusted configuration and installation.');
    return 1;
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) process.exitCode=await main();
