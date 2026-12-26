/**
 * Walks through the gallery of a running server, over HTTP like a browser: what an uploader, a visitor and the owner
 * can do, and what they cannot. For a test server only; docs/development.md says how to start one.
 *
 *   node gallery.mjs <base URL> [folder]   uploads the fixtures, then every document in the folder
 *   node gallery.mjs <base URL> --off      only checks that a server with the gallery off knows nothing of it
 *
 * The sessions come from the environment, as values of the cookie tp_session: TP_E2E_UCSD and TP_E2E_UCSD_2 of accounts
 * with access, TP_E2E_GMAIL of one without, TP_E2E_OWNER. TP_E2E_NEVER, optional, lists more words, with commas, that
 * no answer may hold, such as the accounts' ids. Prints a line for each check and ends with 1 at the first that fails,
 * also when a file is not converted within 15 minutes, or within TP_E2E_MINUTES. What it uploads it removes again.
 */
import { lookup } from 'node:dns/promises';
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIPv6 } from 'node:net';
import { extname, join } from 'node:path';
import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const [base, more] = process.argv.slice(2);
if (!base) {
  console.error('usage: node gallery.mjs <base URL> [folder | --off]');
  process.exit(2);
}
const { origin, protocol, hostname, port } = new URL(base);

// The addresses of this machine and its own network. A run uploads, blocks and removes files, which must never happen
// to the site people use.
const near = new BlockList();
for (const [net, bits] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16]]) near.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::1', 128], ['fc00::', 7], ['fe80::', 10]]) near.addSubnet(net, bits, 'ipv6');
const host = hostname.replace(/^\[|\]$/g, '');
const addresses = await lookup(host, { all: true }).catch(() => []);
if (!addresses.length || !addresses.every(({ address, family }) => near.check(address, family === 6 ? 'ipv6' : 'ipv4'))) {
  console.error(`${host} is not on this machine or its own network: ${addresses.map((a) => a.address).join(', ') || 'unknown'}`);
  process.exit(2);
}
// Every connection goes to an address that was checked, whatever the name leads to later.
const pinned = (_name, options, done) => (options.all ? done(null, addresses) : done(null, addresses[0].address, addresses[0].family));

/** Every answer, to be searched at the end for what must be in none. */
const answers = [];

/** `body` is an object, sent as JSON, or a stream of `bytes` bytes, or of no announced length. */
function send(method, path, { as, body, bytes, quiet } = {}) {
  return new Promise((resolve, reject) => {
    const file = body instanceof Readable;
    const json = body && !file ? Buffer.from(JSON.stringify(body)) : null;
    const length = json ? json.length : bytes;
    const req = (protocol === 'https:' ? https : http).request({
      method, path, host, port, lookup: pinned, servername: isIPv6(host) ? undefined : host,
      headers: {
        host: new URL(base).host,
        ...(as && { cookie: `tp_session=${as}` }),
        ...(method !== 'GET' && { origin, 'content-type': file ? 'application/octet-stream' : 'application/json' }),
        ...(length !== undefined && { 'content-length': length }),
      },
    });
    let answered = false;
    req.on('response', (res) => {
      answered = true;
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        const answer = { status: res.statusCode, headers: res.headers, raw, json: null, unsent: file && !body.readableEnded };
        if (/json/.test(res.headers['content-type'] ?? '')) answer.json = JSON.parse(raw.toString());
        if (!quiet) answers.push({ what: `${method} ${path}`, text: `${JSON.stringify(res.headers)}\n${raw.toString('latin1')}\n${raw.toString()}` });
        if (file) body.destroy();
        req.destroy(); // an answer that came early leaves the rest of the body unsent
        resolve(answer);
      });
    });
    // Once there is an answer, the server may close a connection that is still sending.
    req.on('error', (e) => answered || reject(e));
    if (file) body.pipe(req);
    else req.end(json ?? undefined);
  });
}

class CheckFailed extends Error {}
function check(what, holds, detail) {
  if (!holds) throw new CheckFailed(`${what}${detail === undefined ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  console.log(`ok   ${what}`);
}
const says = ({ status, json }, expected, error) => status === expected && (error === undefined || json?.error === error);
const seen = ({ status, json }) => ({ status, json });

const NO_ID = '00000000-0000-4000-8000-000000000000';

async function whileOff() {
  const off = [
    ['GET', '/courses'], ['GET', '/courses/MARI-118'], ['GET', '/access'], ['GET', '/suggest?course=MARI+118'], ['GET', '/suggest/instructors?q=fa'],
    ['GET', '/uploads'], ['POST', '/uploads', {}], ['PUT', `/uploads/${NO_ID}/file`, {}], ['POST', `/uploads/${NO_ID}/answer`, {}], ['DELETE', `/uploads/${NO_ID}`, {}],
    ['GET', `/files/${NO_ID}`], ['GET', `/files/${NO_ID}/pages/1`], ['POST', `/files/${NO_ID}/report`, {}],
    ['GET', '/owner/queue'], ['GET', '/owner/files?state=hidden'], ['POST', `/owner/files/${NO_ID}`, {}],
    ['POST', '/owner/recheck', {}], ['POST', '/owner/reports/close', { ids: [NO_ID] }],
  ];
  const { TP_E2E_OWNER: owner } = process.env;
  for (const as of owner ? [undefined, owner] : [undefined]) {
    for (const [method, path, body] of off) {
      const res = await send(method, `/api/gallery${path}`, { as, body });
      check(`off: ${method} /api/gallery${path} is 404${as ? ', for the owner too' : ''}`, says(res, 404, 'not_found'), seen(res));
    }
  }
  check('off: /api/health answers', says(await send('GET', '/api/health'), 200));
  check('off: /api/me asks for a session', says(await send('GET', '/api/me'), 401, 'unauthorized'));
}

/** A PDF of one page with these lines on it. */
function pdf(lines) {
  const stream = `BT /F1 12 Tf 14 TL 60 720 Td ${lines.map((line) => `(${line}) Tj T*`).join(' ')} ET`;
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Count 1/Kids[3 0 R]>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((object, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${out.length}\n%%EOF`);
}

/**
 * One page of notes. Two of different length hold the same text, as far as the shorter one goes; `more` lines are of
 * another text.
 */
const notes = (lines, edit = (line) => line, more = 0) => {
  const text = (count, letters) => Array.from({ length: count }, (_, i) => [...letters].map((letter) => `${letter}${i}`).join(' '));
  return pdf(['MARI 118, notes on tides', ...text(lines, 'abcdefghij').map(edit), ...text(more, 'klmnopqrst')]);
};

const SYLLABUS = { course: 'MARI 118', quarter: 'FA26', kind: 'syllabus', instructors: ['Odile Farraway'], newCourse: true };
/** In the name of every original, which nobody may ever see. */
const MARK = `e2e-original-${Date.now().toString(36)}`;

async function walk() {
  const session = (name) => process.env[name] || check(`${name} is set`, false, 'the value of the cookie tp_session of such an account');
  const [ada, ben] = [session('TP_E2E_UCSD'), session('TP_E2E_UCSD_2')];
  const [outsider, owner] = [session('TP_E2E_GMAIL'), session('TP_E2E_OWNER')];
  const fixture = (name) => readFileSync(fileURLToPath(new URL(`../src/convert/fixtures/${name}`, import.meta.url)));
  const uploaded = [];
  const never = [MARK, ...(process.env.TP_E2E_NEVER ?? '').split(',').filter(Boolean)];

  const act = (id, action) => send('POST', `/api/gallery/owner/files/${id}`, { as: owner, body: action });
  const queue = async () => (await send('GET', '/api/gallery/owner/queue', { as: owner })).json;
  const listing = async (course) => (await send('GET', `/api/gallery/courses/${course}`)).json;
  const mine = async (as, id) => (await send('GET', '/api/gallery/uploads', { as })).json.uploads.find((upload) => upload.id === id);

  const create = async (as, ext, bytes, labels) => {
    const res = await send('POST', '/api/gallery/uploads', { as, body: { ...labels, fileName: `${MARK}-${uploaded.length}.${ext}`, bytes } });
    if (res.status === 200) uploaded.push(res.json.id);
    return res;
  };
  const upload = async (as, ext, content, labels) => {
    const [body, bytes] = typeof content === 'string' ? [createReadStream(content), statSync(content).size] : [Readable.from([content]), content.length];
    const made = await create(as, ext, bytes, labels);
    if (made.status !== 200) throw new CheckFailed(`an upload was not begun: ${JSON.stringify(seen(made))}`);
    const sent = await send('PUT', `/api/gallery/uploads/${made.json.id}/file`, { as, body, bytes });
    if (sent.status !== 200) throw new CheckFailed(`a file was not taken: ${JSON.stringify(seen(sent))}`);
    return { id: made.json.id, answer: sent.json.status };
  };
  const minutes = Number(process.env.TP_E2E_MINUTES ?? 15); // the converter gives up on a file after ten
  const outcome = async (as, id) => {
    for (const until = performance.now() + minutes * 60_000; ; await sleep(500)) {
      const found = await mine(as, id);
      if (found?.status !== 'working') return found;
      if (performance.now() > until) throw new CheckFailed(`a file is still "working" after ${minutes} minutes: the converter does not answer. Does it run, on the same TP_GALLERY_QUEUE, with 6 GB free?`);
    }
  };
  /**
   * Waits until a file has passed its review. One that Claude did not clearly pass, or could not be asked about, the
   * owner approves.
   */
  const settled = async (as, id) => {
    let found = await outcome(as, id);
    if (found?.status === 'review') {
      await act(id, { action: 'approve' });
      found = await outcome(as, id);
    }
    return found;
  };

  // The planner has to stay quick while files are converted.
  const slowest = { ms: 0 };
  const probing = new AbortController();
  const probe = (async () => {
    while (!probing.signal.aborted) {
      const started = performance.now();
      const { status } = await send('GET', '/api/health', { quiet: true }).catch((e) => ({ status: e.code }));
      const ms = Math.round(performance.now() - started);
      if (status !== 200 || ms > slowest.ms) Object.assign(slowest, { ms, status });
      await sleep(500, undefined, { signal: probing.signal }).catch(() => {});
    }
  })();

  try {
    // Who may do what
    check('anyone may list the courses', says(await send('GET', '/api/gallery/courses'), 200));
    check('signed out: no access', says(await send('GET', '/api/gallery/access'), 401, 'unauthorized'));
    check('signed out: no upload', says(await create(undefined, 'pdf', 10, SYLLABUS), 401, 'unauthorized'));
    const access = async (as) => (await send('GET', '/api/gallery/access', { as })).json;
    check('a UCSD account has access', JSON.stringify([await access(ada), await access(ben)]) === '[{"access":true,"owner":false,"questions":0},{"access":true,"owner":false,"questions":0}]');
    check('another account has none', JSON.stringify(await access(outsider)) === '{"access":false,"owner":false,"questions":0}');
    check('another account: no upload', says(await create(outsider, 'pdf', 10, SYLLABUS), 403, 'ucsd_only'));
    check('the owner is known', JSON.stringify(await access(owner)) === '{"access":true,"owner":true,"questions":0,"waiting":0}');
    check('only the owner sees the queue', says(await send('GET', '/api/gallery/owner/queue', { as: ada }), 404, 'not_found'));
    check('nothing is left of an earlier run', (await listing('MARI-118'))?.error === 'not_found', 'MARI 118 has files: begin with an empty database');

    // An upload, until it is shown
    const syllabus = await upload(ada, 'pdf', fixture('syllabus.pdf'), SYLLABUS);
    check('a syllabus is taken', syllabus.answer === 'working', syllabus.answer);
    const first = await settled(ada, syllabus.id);
    check('it is converted, reviewed and shown', first?.status === 'done', first);
    const shelf = async (quarter = 'FA26') => (await listing('MARI-118'))?.quarters?.find((q) => q.quarter === quarter)?.instructors[0];
    check('the course lists it', (await shelf())?.syllabi[0]?.id === syllabus.id, await listing('MARI-118'));
    const view = await send('GET', `/api/gallery/files/${syllabus.id}`, { as: ben });
    check('it opens', view.status === 200 && view.json.pages === 2 && view.json.course === 'MARI 118', seen(view));
    const page = (as, id, n) => send('GET', `/api/gallery/files/${id}/pages/${n}`, { as });
    const isPage = ({ status, headers, raw }) =>
      status === 200 && headers['content-type'] === 'image/jpeg' && headers['cache-control'] === 'private, no-store' && raw.length > 10_000 && raw.readUInt16BE(0) === 0xffd8;
    check('its pages are pictures', isPage(await page(ben, syllabus.id, 1)) && isPage(await page(ben, syllabus.id, 2)));
    check('there is no third page', says(await page(ben, syllabus.id, 3), 404, 'not_found'));
    check('signed out: no pages', says(await page(undefined, syllabus.id, 1), 401) && says(await send('GET', `/api/gallery/files/${syllabus.id}`), 401));
    check('another account: no pages', says(await page(outsider, syllabus.id, 1), 403, 'ucsd_only') && says(await send('GET', `/api/gallery/files/${syllabus.id}`, { as: outsider }), 403));

    // The other fixtures
    const copy = await upload(ben, 'docx', fixture('syllabus.docx'), SYLLABUS);
    check('its Word version is a near-copy, and its uploader hears "done"', (await settled(ben, copy.id))?.status === 'done');
    check('the course still lists one syllabus', (await shelf())?.syllabi.length === 1, await shelf());
    const slides = (title) => ({ ...SYLLABUS, kind: 'slides', title });
    const [pptx, ppt] = await Promise.all([upload(ada, 'pptx', fixture('deck.pptx'), slides('Lecture 10')), upload(ben, 'ppt', fixture('deck.ppt'), slides('Lecture 10'))]);
    check('one deck in two formats, sent at the same time, is taken', (await settled(ada, pptx.id))?.status === 'done' && (await settled(ben, ppt.id))?.status === 'done');
    const other = await upload(ben, 'pdf', pdf(['MARI 118, lecture 9', 'Why the water is late']), slides('Lecture 9'));
    check('another lecture is shown', (await settled(ben, other.id))?.status === 'done');
    check('the lectures are listed once each, in order', (await shelf())?.slides.map((file) => `${file.title}, ${file.pages}`).join('; ') === 'Lecture 9, 1; Lecture 10, 4', await shelf());
    const locked = await settled(ada, (await upload(ada, 'pdf', fixture('locked.pdf'), slides('Locked'))).id);
    check('a file with a password fails, with the reason and its format', locked?.status === 'failed' && locked.reason === 'locked' && locked.format === 'pdf', locked);

    // The wrong quarter
    const winter = await upload(ada, 'pdf', pdf(['MARI 118, Winter 2026', 'Odile Farraway', 'Practice sheet for the lecture on tides']), slides('Handout'));
    const asked = await settled(ada, winter.id);
    check('a file that names another quarter raises a question', asked?.status === 'question' && asked.question?.quarter?.said === 'WI26', asked);
    const answer = (as) => send('POST', `/api/gallery/uploads/${winter.id}/answer`, { as, body: { ...slides('Handout'), quarter: 'WI26' } });
    check('nobody else can answer it', says(await answer(ben), 404, 'not_found'));
    const corrected = await answer(ada);
    check('its uploader answers, and it is shown', says(corrected, 200) && corrected.json.status === 'done', seen(corrected));
    check('it is in the other quarter', (await shelf('WI26'))?.slides[0]?.id === winter.id, await listing('MARI-118'));
    check('a second answer comes too late', says(await answer(ada), 409, 'not_asking'));

    // Refusals while the file is still being sent
    const large = 60_000_000;
    const slowly = () => Readable.from((async function* () {
      for (let sent = 0; sent < large; sent += 1_000_000) {
        yield Buffer.alloc(1_000_000, '%PDF-1.4 ');
        await sleep(20);
      }
    })());
    const small = (await create(ada, 'pdf', 5000, slides('Small'))).json.id;
    const early = (as, bytes) => send('PUT', `/api/gallery/uploads/${small}/file`, { as, body: slowly(), bytes });
    for (const [what, as, bytes, status, error] of [
      ['a file larger than announced', ada, large, 413, 'too_large'],
      ['one that does not say how large it is', ada, undefined, 413, 'too_large'],
      ['one from another account', outsider, large, 403, 'ucsd_only'],
      ['one from nobody', undefined, large, 401, 'unauthorized'],
    ]) {
      const res = await early(as, bytes);
      check(`${what} is refused while it is still being sent`, says(res, status, error) && res.unsent, { ...seen(res), unsent: res.unsent });
    }
    check('an upload that was begun can be given up', says(await send('DELETE', `/api/gallery/uploads/${small}`, { as: ada, body: {} }), 200));

    // Reports, and what the owner does
    const report = await send('POST', `/api/gallery/files/${syllabus.id}/report`, { body: { reason: 'wrong', message: 'This is last year\'s.', contact: 'visitor@example.com' } });
    check('a visitor reports it', says(report, 200), seen(report));
    const open = (await queue()).reports.find((one) => one.fileId === syllabus.id);
    check('the owner sees the report, and the file stays', open?.reason === 'wrong' && open.file.state === 'shown', open);
    check('the owner closes the report', says(await send('POST', '/api/gallery/owner/reports/close', { as: owner, body: { ids: [open.id] } }), 200) && !(await queue()).reports.length);
    check('nobody else can act on a file', says(await send('POST', `/api/gallery/owner/files/${syllabus.id}`, { as: ada, body: { action: 'hide' } }), 404, 'not_found'));

    const states = async () => [(await mine(ada, syllabus.id)).status, (await mine(ben, copy.id)).status].join();
    check('the owner hides it', (await act(syllabus.id, { action: 'hide' })).json?.state === 'hidden');
    check('it is gone for the others, and still there for the owner', says(await page(ben, syllabus.id, 1), 404) && isPage(await page(owner, syllabus.id, 1)) && !(await shelf())?.syllabi.length);
    check('both uploaders read "removed"', (await states()) === 'removed,removed', await states());
    const again = await upload(ben, 'docx', fixture('syllabus.docx'), SYLLABUS);
    check('a copy of a hidden file waits for the owner', (await outcome(ben, again.id))?.status === 'review');
    const held = (await queue()).held.find((file) => file.id === again.id);
    const { course, quarter, kind } = SYLLABUS;
    check('the owner is told what it is like', JSON.stringify(held?.like) === JSON.stringify({ state: 'hidden', course, quarter, kind, title: null }), held);
    check('and that nothing else waits from the same person', held?.fromSame === 0, held);
    check('the owner refuses it', (await act(again.id, { action: 'refuse' })).json?.state === 'refused' && (await mine(ben, again.id)).status === 'refused');
    check('the owner restores the first', (await act(syllabus.id, { action: 'restore' })).json?.state === 'shown' && (await shelf())?.syllabi[0]?.id === syllabus.id);
    check('both uploaders read "done" again', (await states()) === 'done,done', await states());

    const labels = { ...SYLLABUS, quarter: 'SP26' };
    const spring = await upload(ada, 'pdf', fixture('syllabus.pdf'), labels);
    // The document names its own quarter, so this is asked about first.
    if ((await settled(ada, spring.id))?.status === 'question') await send('POST', `/api/gallery/uploads/${spring.id}/answer`, { as: ada, body: labels });
    check('the same file in another quarter is a file of its own', (await settled(ada, spring.id))?.status === 'done', await mine(ada, spring.id));
    const blocks = (await act(syllabus.id, { action: 'block' })).json;
    check('the owner blocks it', blocks?.state === 'blocked', blocks);
    check('and is told that it is still shown in the other quarter', blocks.alsoShown?.length === 1 && blocks.alsoShown[0].id === spring.id && blocks.alsoShown[0].quarter === 'SP26', blocks);
    const hides = (await act(spring.id, { action: 'hide' })).json;
    check('hiding that one leaves none', hides?.state === 'hidden' && hides.alsoShown?.length === 0, hides);
    check('its pages are gone for everybody', says(await page(ben, syllabus.id, 1), 404) && says(await page(owner, syllabus.id, 1), 404));
    const same = await upload(ben, 'pdf', fixture('syllabus.pdf'), SYLLABUS);
    check('the same file is turned away at once', same.answer === 'refused' && (await mine(ben, same.id)).reason === 'taken_down', same.answer);
    const alike = await settled(ada, (await upload(ada, 'docx', fixture('syllabus.docx'), SYLLABUS)).id);
    check('and so is its Word version', alike?.status === 'refused' && alike.reason === 'taken_down', alike);

    // Allowed again, in one place after the other
    check('the owner blocks the other quarter too', (await act(spring.id, { action: 'block' })).json?.state === 'blocked');
    const allows = (await act(syllabus.id, { action: 'remove' })).json;
    check('allowing the first again names the other, once', allows?.state === null && allows.alsoBlocked?.map((file) => file.id).join() === spring.id, allows);
    const still = await upload(ben, 'pdf', fixture('syllabus.pdf'), SYLLABUS);
    check('until then the file is still turned away', still.answer === 'refused', still.answer);
    const last = (await act(spring.id, { action: 'remove' })).json;
    check('allowing that one leaves none', last?.state === null && last.alsoBlocked?.length === 0, last);

    // What only holds most of a blocked file, such as another year's, is for the owner to judge
    const blocked = await upload(ada, 'pdf', notes(20), slides('Notes'));
    check('the owner blocks another file', (await settled(ada, blocked.id))?.status === 'done' && (await act(blocked.id, { action: 'block' })).json?.state === 'blocked');
    const longer = await upload(ben, 'pdf', notes(24), slides('Notes with more'));
    check('the same with more in it waits for the owner', (await outcome(ben, longer.id))?.status === 'review');
    const inQueue = async () => (await queue()).held.find((file) => file.id === longer.id);
    const unchecked = (await queue()).held.filter((file) => file.reason === 'unavailable').length;
    const rechecked = await send('POST', '/api/gallery/owner/recheck', { as: owner, body: {} });
    check(`what Claude could not be asked about is reviewed again, here ${unchecked}`, says(rechecked, 200) && rechecked.json.count === unchecked, seen(rechecked));
    check('and this one waits again', (await outcome(ben, longer.id))?.status === 'review');
    const { like } = (await inQueue()) ?? {};
    check('the owner is told that it is like a blocked one, and which', like?.state === 'blocked' && like.title === 'Notes', like);
    check('the owner hides it before it was ever shown', (await act(longer.id, { action: 'hide' })).json?.state === 'hidden' && !(await inQueue()));
    check('it opens for the owner alone', says(await page(ben, longer.id, 1), 404) && isPage(await page(owner, longer.id, 1)));
    check('its uploader still reads that it is being reviewed', JSON.stringify([(await mine(ben, longer.id)).status, (await mine(ben, longer.id)).reason]) === '["review",null]', await mine(ben, longer.id));
    const hidden = await send('GET', '/api/gallery/owner/files?state=hidden', { as: owner });
    const found = hidden.json?.files?.find((file) => file.title === 'Notes with more');
    check('the owner finds it among the hidden files', says(hidden, 200) && found?.id === longer.id && hidden.json.totals.hidden === hidden.json.files.length, seen(hidden));
    check('nobody else can list them', says(await send('GET', '/api/gallery/owner/files?state=hidden', { as: ada }), 404, 'not_found'));
    check('restored, it waits again and is not shown', (await act(found.id, { action: 'restore' })).json?.state === 'held' && Boolean(await inQueue()) && says(await page(ben, longer.id, 1), 404));
    check('the owner lets it in', (await act(longer.id, { action: 'approve' })).json?.state === 'shown' && isPage(await page(ben, longer.id, 1)));
    const inside = await upload(ada, 'pdf', notes(20, undefined, 25), slides('All notes'));
    check('it waits for the owner also inside a file twice as long', (await outcome(ada, inside.id))?.status === 'review' && (await queue()).held.find((file) => file.id === inside.id)?.like?.state === 'blocked');
    const edited = await settled(ben, (await upload(ben, 'pdf', notes(20, (line) => line.replace('d7 ', 'tuesday ')), slides('Notes'))).id);
    check('the blocked one with a word changed is refused, whoever approves it', edited?.status === 'refused' && edited.reason === 'taken_down', edited);

    const deck = (await shelf()).slides.find((file) => file.title === 'Lecture 10').id;
    check('the owner refuses a file that is shown', (await act(deck, { action: 'refuse' })).json?.state === 'refused' && !(await shelf())?.slides.some((file) => file.id === deck));
    check('for whoever sent it, in either format', (await mine(ada, pptx.id)).status === 'refused' && (await mine(ben, ppt.id)).status === 'refused');

    // Whatever else is in the folder
    const documents = more ? readdirSync(more).filter((name) => /\.(pdf|docx?|pptx?)$/i.test(name)).sort() : [];
    for (const [i, name] of documents.entries()) {
      const path = join(more, name);
      // A course each, so that two versions of one document do not become one here.
      const labels = { course: `TEST ${i + 1}`, quarter: 'FA26', kind: 'slides', title: 'Document', instructors: ['Test Person'], newCourse: true };
      const what = `${extname(name).toLowerCase()} of ${statSync(path).size.toLocaleString('en')} bytes`; // its name can be private
      const started = performance.now();
      const { id } = await upload(ada, extname(name).slice(1), path, labels);
      const arrived = performance.now();
      let found = await settled(ada, id);
      const took = `${Math.round((arrived - started) / 1000)} s to send, ${Math.round((performance.now() - arrived) / 1000)} s until`;
      if (found.status === 'question') {
        await send('POST', `/api/gallery/uploads/${id}/answer`, { as: ada, body: labels });
        found = await outcome(ada, id);
      }
      check(`${what}: ${took} "${found.status}"`, found.status === 'done', found);
      const { pages } = (await send('GET', `/api/gallery/files/${id}`, { as: ben })).json;
      check(`${what}: first and last of ${pages} pages`, isPage(await page(ben, id, 1)) && isPage(await page(ben, id, pages)));
    }

    probing.abort();
    await probe;
    check(`/api/health always answered, the slowest time in ${slowest.ms} ms`, slowest.ms < 200, slowest);

    for (const as of [ada, ben]) never.push((await send('GET', '/api/me', { as, quiet: true })).json.email);
    const leak = never.flatMap((text) => answers.filter((one) => one.text.toLowerCase().includes(text.toLowerCase())).map((one) => `${text} in ${one.what}`))[0];
    check(`none of ${answers.length} answers holds an uploader's address, a file's name or any of ${never.length} such words`, !leak, leak);
  } finally {
    probing.abort();
    // The newest first: a file that others were merged into takes them along, and they are gone then.
    for (const id of uploaded.reverse()) await act(id, { action: 'remove' }).catch(() => {});
  }
  check('nothing is left behind', (await listing('MARI-118')).error === 'not_found');
}

try {
  await (more === '--off' ? whileOff() : walk());
  console.log('all checks passed');
} catch (e) {
  console.error(e instanceof CheckFailed ? `FAIL ${e.message}` : e);
  process.exitCode = 1;
}
process.exit(); // whatever connection is still open
