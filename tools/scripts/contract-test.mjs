import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function run(args) {
  return spawnSync(process.execPath, ['tools/scripts/contract.mjs', ...args], {
    encoding: 'utf8',
  });
}

// 1. list returns indexed modules across domains
const listAll = run(['list']);
assert.equal(listAll.status, 0, listAll.stderr);
assert.match(listAll.stdout, /daemon\/modules\/agent\t/);
assert.match(listAll.stdout, /IAgentDataService\t/);
assert.match(listAll.stdout, /server\/core\/conversation\t/);
assert.match(listAll.stdout, /sandboxes\/runtime\t/);

// 2. list filters by domain
const listDaemon = run(['list', 'daemon']);
assert.equal(listDaemon.status, 0, listDaemon.stderr);
assert.match(listDaemon.stdout, /daemon\/infra\/filestore\t/);
assert.doesNotMatch(listDaemon.stdout, /server\/core\/conversation\t/);

// 3. read directory-based Go module contract + sibling .md (never internal/)
const readAgent = run(['read', 'daemon/modules/agent']);
assert.equal(readAgent.status, 0, readAgent.stderr);
assert.match(readAgent.stdout, /===== daemon\/internal\/modules\/agent\/contract\/agent\.go =====/);
assert.match(readAgent.stdout, /===== daemon\/internal\/modules\/agent\/contract\/agent\.md =====/);
assert.doesNotMatch(readAgent.stdout, /===== daemon\/internal\/modules\/agent\/internal\//);

// 4. read single-file Go infra contract + sibling .md (never *impl/)
const readFilestore = run(['read', 'filestore']);
assert.equal(readFilestore.status, 0, readFilestore.stderr);
assert.match(readFilestore.stdout, /===== daemon\/internal\/infra\/filestore\/filestore\.go =====/);
assert.match(readFilestore.stdout, /===== daemon\/internal\/infra\/filestore\/filestore\.md =====/);
assert.doesNotMatch(readFilestore.stdout, /===== .*filestoreimpl\//);

// 5. read TS interface contract by service name (never internal/)
const readTs = run(['read', 'IAgentDataService']);
assert.equal(readTs.status, 0, readTs.stderr);
assert.match(
  readTs.stdout,
  /===== frontend\/packages\/data-service\/src\/agent-data\/contract\/agent-data\.interface\.ts =====/,
);
assert.doesNotMatch(readTs.stdout, /===== .*\/internal\//);

// 6. ambiguous short name fails cleanly with candidates
const ambiguous = run(['read', 'store']);
assert.notEqual(ambiguous.status, 0);
assert.match(ambiguous.stderr, /Multiple modules match "store"/);
assert.match(ambiguous.stderr, /daemon\/infra\/store/);
assert.match(ambiguous.stderr, /server\/store/);

// 7. search hits only contracts, sibling .md, and proto — never module internal/ or *impl/
const searchRes = run(['search', 'ErrInvalidSkillName']);
assert.equal(searchRes.status, 0, searchRes.stderr);
assert.match(searchRes.stdout, /daemon\/internal\/modules\/agent\/contract\/agent\.go:/);
assert.match(searchRes.stdout, /daemon\/internal\/modules\/agent\/contract\/agent\.md:/);
assert.doesNotMatch(searchRes.stdout, /\/modules\/[^/]+\/internal\//);
assert.doesNotMatch(searchRes.stdout, /\/src\/[^/]+\/internal\//);
assert.doesNotMatch(searchRes.stdout, /impl\//);

// 8. read daemon/infra/store includes both store.go and store.md
const readStore = run(['read', 'daemon/infra/store']);
assert.equal(readStore.status, 0, readStore.stderr);
assert.match(readStore.stdout, /===== daemon\/internal\/infra\/store\/store\.go =====/);
assert.match(readStore.stdout, /===== daemon\/internal\/infra\/store\/store\.md =====/);
assert.doesNotMatch(readStore.stdout, /===== .*storeimpl\//);

// 9. domain-scoped search restricts hits
const searchProto = run(['search', 'ListSkills', '--domain', 'proto']);
assert.equal(searchProto.status, 0, searchProto.stderr);
assert.match(searchProto.stdout, /^proto\//m);
assert.doesNotMatch(searchProto.stdout, /^daemon\//m);

console.log('contract.mjs tests passed.');
