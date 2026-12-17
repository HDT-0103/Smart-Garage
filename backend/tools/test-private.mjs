import assert from 'node:assert/strict';
process.env.GARAGE_PRIVATE = 'true';
const {handleRoute} = await import('../src/api/routes.js');
const call = (path, method='GET', auth=null, ticket='') =>
  handleRoute({method,path,auth,body:{},params:new URLSearchParams({ticket})});
assert.equal((await call('/api/health')).status, 200);
assert.equal((await call('/api/auth/register','POST')).status,403);
for (const path of ['/api/status','/api/events','/api/history/events'])
  assert.equal((await call(path)).status,401);
assert.equal((await call('/api/stream-ticket','POST')).status,401);
for (let i=0;i<2;i++) {
  const {data:{ticket}} = await call('/api/stream-ticket','POST',{uid:1});
  assert.ok(ticket);
  assert.ok((await call('/api/events','GET',null,ticket)).stream);
  assert.equal((await call('/api/events','GET',null,ticket)).status,401);
}
console.log('Private API checks passed');
