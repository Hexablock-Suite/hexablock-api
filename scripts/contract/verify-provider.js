// Verifies the client pact against a running API (spec S9).
// BACKEND_URL names the API. PACT_FILE names a local pact; without it, the
// pact comes from the main branch of the client repository.
// The API must be the provider composition of
// scripts/contract/start-provider.js: before and after each interaction, the
// verifier posts to its state-change endpoint (#151).
// A missing or empty pact fails the run. It never counts as a pass.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Verifier } from '@pact-foundation/pact';

const CLIENT_PACT_URL =
  'https://raw.githubusercontent.com/Hexablock-Suite/hexablock-app/main/pacts/hexablock-app-hexablock-api.json';

const providerBaseUrl = process.env.BACKEND_URL ?? 'http://localhost:3000';
// Only the provider composition mounts this route. The verifier calls it
// for every interaction, also for one with no state.
const providerStatesSetupUrl = new URL('/v1/_pact/provider-states', providerBaseUrl).href;
const pactFile = process.env.PACT_FILE;

// Reads the raw pact content of the chosen source. The local branch keeps its
// refusal of a missing file; the URL branch replaces the old HEAD probe with
// a GET, so the same fetch also delivers the pact body.
async function readPactBody() {
  if (pactFile) {
    const path = resolve(pactFile);
    if (!existsSync(path)) {
      throw new Error(`No pact file at ${path}.`);
    }
    return { pactSource: path, body: readFileSync(path, 'utf8') };
  }
  const response = await fetch(CLIENT_PACT_URL);
  if (!response.ok) {
    throw new Error(`No client pact at ${CLIENT_PACT_URL} (HTTP ${response.status}).`);
  }
  return { pactSource: CLIENT_PACT_URL, body: await response.text() };
}

// A pact that JSON.parse rejects, or that carries no interaction, fails the
// run before the verifier starts: the empty-pact check needs no running API.
function parseInteractions(body, pactSource) {
  let pact;
  try {
    pact = JSON.parse(body);
  } catch {
    throw new Error(`The pact at ${pactSource} is not valid JSON.`);
  }
  if (!Array.isArray(pact.interactions) || pact.interactions.length === 0) {
    throw new Error(`The pact at ${pactSource} has no interactions.`);
  }
  return pact.interactions;
}

try {
  const { pactSource, body } = await readPactBody();
  parseInteractions(body, pactSource);
  // The Verifier of Pact JS 17 reads pacts from paths only, so the fetched
  // body reaches it through a temp file: this fetch stays the single source
  // of the pact content.
  const scratch = mkdtempSync(join(tmpdir(), 'hexablock-pact-'));
  try {
    let pactPath = pactSource;
    if (!pactFile) {
      pactPath = join(scratch, 'pact.json');
      writeFileSync(pactPath, body);
    }
    console.log(`Verifying ${pactSource} against ${providerBaseUrl}.`);
    await new Verifier({
      provider: 'hexablock-api',
      providerBaseUrl,
      pactUrls: [pactPath],
      failIfNoPactsFound: true,
      // Pact JS 17 logs that this option is deprecated, but it still applies
      // it. The other way, stateHandlers, runs in this process, and this
      // process cannot reach the stores of the API that the job started: they
      // are doubles in the memory of that API (#498).
      providerStatesSetupUrl,
    }).verifyProvider();
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
