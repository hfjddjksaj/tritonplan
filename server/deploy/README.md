# TritonPlan server runbook

Host: one Debian 13 box (Tencent Cloud Lighthouse). Caddy terminates TLS for
`tritonplan.cn` (`www` redirects to the apex) and serves the static planner from
`/srv/tritonplan/web`; `/api/*` is proxied to the Hono server on
`127.0.0.1:8787`, run by systemd as user `tritonplan`.

```
/srv/tritonplan/
  releases/<UTC timestamp>[-placeholder]/{web,app,web-assets.list}   root-owned, read-only
  web -> releases/<name>/web      served by Caddy
  app -> releases/<name>/app      main.mjs run by the service, convert.mjs by the converter
  data/      tritonplan.db (+ -wal/-shm), gallery/   tritonplan:tritonplan 750
  convert/   the converter's queue              root:tpconvert 750
    in/ busy/ out/ work/                        tpconvert:tpconvert 2770
  backups/   tritonplan-YYYY-MM-DD.db      tritonplan:tritonplan 750
/etc/tritonplan/env   secrets, root:tritonplan 640
```

`TP_SSH` (e.g. `root@<server-ip>`) always comes from your environment; it is
never stored in the repo. Scripts run in Git Bash on your machine.

## First-time setup

```sh
TP_SSH=... bash server/deploy/provision-remote.sh      # safe to re-run
TP_SSH=... bash server/deploy/placeholder.sh           # "moving soon" site + privacy.html
```

`provision-remote.sh` ships `server/deploy` to `/root/tritonplan-deploy` afresh
each time (so a re-run never installs stale files) and runs `provision.sh` from
that copy (not piped, so no child process can swallow the script).
Provisioning installs Node 24, Caddy, the `tritonplan` user, directories, the
service and nightly backup timer, the Caddyfile, and the log-retention config.
For the gallery it also installs LibreOffice, poppler and ImageMagick, the
`tpconvert` user with its queue, the `tritonplan-convert` unit, and a 2 GB
`/swapfile` if the box has no swap. The services are enabled but skipped until a
deploy ships their bundle (`ConditionPathExists`).

Notes on re-runs: provisioning does not restart `tritonplan` or
`tritonplan-convert`, so a changed unit file takes effect at the next deploy (or
with `systemctl restart`). If DNS
was not resolving when Caddy first started, run `systemctl reload caddy` once it
does so Caddy retries the certificates.

### Filling secrets

Claude never handles secret values. In the Tencent Cloud console open the web
terminal for the instance, then:

```sh
nano /etc/tritonplan/env      # set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, RESEND_API_KEY
systemctl restart tritonplan
```

`provision.sh` never overwrites an existing `env`. Values with spaces or `<>`
are double-quoted (systemd strips the quotes).

With `TP_MAIL_TRANSPORT=resend` (production) the service refuses to start
until `RESEND_API_KEY`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are all
non-empty; the journal names every missing one. Fill all three before the
first deploy, or its health check fails.

## Deploy

```sh
TP_SSH=root@<ip> bash server/deploy/deploy.sh
```

Builds web and server locally, uploads a release, swaps both symlinks
atomically, restarts the service, waits up to 10 s for `/api/health`, and keeps
only the newest 5 releases (never one a live link points at). It prints the
release name.

Then it restarts `tritonplan-convert`, if the box has that unit and it is
enabled. A file being converted is put back and done again. If the restart
fails, the deploy says so with a `WARNING` and still succeeds: the planner is up.

Before the swap, the new release also gets the live release's own
`web/assets/*` files that it lacks (never overwriting one), so a tab opened
before the deploy can still load its code-split chunks. Each release records
the assets it shipped itself in `releases/<name>/web-assets.list`; only those
are carried, so a release serves its own assets plus the previous release's,
and nothing older piles up.

The server bundle names the entry it was built from on its first line
(`// entry: src/main.ts`, or `src/local/main.ts` when the checkout has an entry
of its own; see `server/build.mjs`). Before uploading anything, `deploy.sh`
reads that line off the bundle in production and prints both
(`entry: production …, this build …`). It stops if production was built from a
local entry and this build was not: the plain server would replace it, whatever
that entry adds would be gone, and the health check would still pass. Deploy
from the checkout that has `server/src/local/`, or run with
`TP_REPLACE_LOCAL_ENTRY=1` when the plain server is what you want. The rule is
in `server/deploy/entry.mjs`. A rollback (below) is not checked.

### When the database's schema changes

At the first start of a release with a new migration the server also writes the
whole database file anew (`VACUUM`), so that what was deleted before is gone from
the file as well. The site does not answer meanwhile. It takes about 1 s for
100 MB on a fast disk and a few times that on a slow one, and for that moment
free room on the disk of twice the file's size. Look before such a deploy:

```sh
ls -lh /srv/tritonplan/data/tritonplan.db
df -h /srv/tritonplan/data
```

Over about 300 MB the deploy's 10 s for the health check may run out although
nothing is wrong: ask `/api/health` again before you roll back.

The planner starts without it too, and it is not tried again by itself. If the
journal then has a line that begins `Database: it could not be written anew`,
make room and do it by hand. Do it by hand as well when the server was stopped
or killed during that first start: nothing in the journal says so then.

```sh
systemctl stop tritonplan
runuser -u tritonplan -- sqlite3 /srv/tritonplan/data/tritonplan.db \
  'PRAGMA secure_delete = ON; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);'
systemctl start tritonplan
```

### RateMyProfessors ratings

The server downloads RMP's public UCSD teacher list by itself: right after it
starts (when the stored list is missing or over 30 days old), then re-checked
daily, so in practice about once a month. Nothing to run by hand. Check it:

```sh
journalctl -u tritonplan | grep RMP
```

Shortly after the first start you should see `RMP refreshed: N teachers`, and
again roughly monthly. A failed attempt logs `RMP refresh failed: <reason>`; the
old list stays in use and the next daily check retries. Neither line contains
names or response data. Set `TP_RMP_REFRESH=off` in `/etc/tritonplan/env` to
turn the download off.

## Rollback

To a release without the gallery's pages, switch the gallery off first: set
`TP_GALLERY=off` in `/etc/tritonplan/env`. Files would go on being published
otherwise, with no page to see them on or to answer a question, and the links in
your mails would open the planner.

```sh
ssh "$TP_SSH"
ls /srv/tritonplan/releases                      # find the previous release
R=/srv/tritonplan/releases/<previous>
ln -sfn $R/web /srv/tritonplan/web
ln -sfn $R/app /srv/tritonplan/app
systemctl restart tritonplan
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8787/api/health
systemctl try-restart tritonplan-convert
```

A release from before the gallery has no `convert.mjs`; the converter is then
skipped. `try-restart` leaves a stopped converter stopped, so after you return to
a newer release by hand, run `systemctl start tritonplan-convert`.

A `-placeholder` release has no `app/`; only roll the `web` link to it.

### Cutover rollback (moving from GitHub Pages to tritonplan.cn)

The old site stays on GitHub Pages until the cutover merge. To undo the cutover:
`git revert -m 1 <merge commit>` on `main` and push (never rewrite history).
That redeploys the old Pages site. Old localStorage data was never deleted by
the migration, so users keep their local plans.

## Backups

`tritonplan-backup.timer` runs `/usr/local/bin/tritonplan-backup` daily at
10:30 UTC (Pacific small hours; `Persistent=true` catches up after downtime).
It uses `sqlite3 .backup` (safe on a live WAL db), checks `integrity_check`,
writes `/srv/tritonplan/backups/tritonplan-<date>.db`, deletes any backup 14
days old or more (`-mtime +13`, so none outlives the privacy policy's 14 days),
and exits 0 with a note if the database does not exist yet.

Check: `systemctl list-timers | grep tritonplan-backup`,
`journalctl -u tritonplan-backup -n 20`, or run now:
`systemctl start tritonplan-backup`.

Off-site copy is deferred: it runs only if `/etc/tritonplan/rclone.conf` exists
and `rclone` is installed (destination `cos:tritonplan-backups`; override with
`TP_RCLONE_DEST=...` in `/etc/tritonplan/backup.env`, which the backup unit
reads if present). Set it up once the Tencent COS bucket exists; cutover does
not wait for it.

Gallery files are not backed up. The database backup holds their labels (course,
quarter, instructors, state), not the pages. After a lost disk they have to be
uploaded again: at its start the server takes every file whose pages are gone out
of the listing.

### Restore from a backup

The backup does not know what was decided in the gallery after it was made: what
you have hidden or blocked since would be shown again. So keep the old database,
leave the gallery off, and carry the gallery over from the old one first.

Step 1. Put the old database aside and the backup in its place, with the gallery
off. The planner is back after this step.

```sh
systemctl stop tritonplan
cd /srv/tritonplan/data
mv tritonplan.db old-tritonplan.db
[ ! -e tritonplan.db-wal ] || mv tritonplan.db-wal old-tritonplan.db-wal
rm -f tritonplan.db-shm
cp /srv/tritonplan/backups/tritonplan-<date>.db tritonplan.db
chown tritonplan:tritonplan tritonplan.db
chmod 640 tritonplan.db
grep '^TP_GALLERY=' /etc/tritonplan/env      # on or off: step 3 asks for it
sed -i 's/^TP_GALLERY=.*/TP_GALLERY=off/' /etc/tritonplan/env
systemctl start tritonplan
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8787/api/health
```

No `-wal` or `-shm` file of the old database may stay beside the restored one:
SQLite would replay its pages over it.

Step 2. Carry the gallery over: all files with their state, names, fingerprints
and reports, and the bans. All, and not only what was taken down, because the
rows refer to each other and the files on the disk are those of the old database.

```sh
runuser -u tritonplan -- sqlite3 -bail -cmd '.timeout 5000' /srv/tritonplan/data/tritonplan.db <<'SQL'
ATTACH '/srv/tritonplan/data/old-tritonplan.db' AS old;
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
PRAGMA defer_foreign_keys = ON;
DELETE FROM main.gallery_files;
INSERT INTO main.gallery_files SELECT * FROM old.gallery_files;
UPDATE main.gallery_files SET uploader_id = NULL WHERE uploader_id NOT IN (SELECT id FROM main.users);
INSERT INTO main.gallery_instructors SELECT * FROM old.gallery_instructors;
INSERT INTO main.gallery_prints SELECT * FROM old.gallery_prints;
INSERT INTO main.gallery_reports SELECT * FROM old.gallery_reports;
INSERT OR IGNORE INTO main.gallery_banned SELECT * FROM old.gallery_banned;
COMMIT;
SELECT state, count(*) FROM main.gallery_files GROUP BY state;
SQL
```

It prints the number of files in each state. After an error nothing has
changed. Try once more, as the planner may have been writing at that moment.
Only if it fails again, go on with "When the old database cannot be read" below.

Step 3. Turn the gallery on, only if it was on before (`grep` said so in step 1),
look at the site, and delete the old database. It holds everybody's accounts, and
no copy of them may be kept for over 14 days.

```sh
sed -i 's/^TP_GALLERY=.*/TP_GALLERY=on/' /etc/tritonplan/env   # only if it was on before
systemctl restart tritonplan
journalctl -u tritonplan -n 20
rm -f /srv/tritonplan/data/old-tritonplan.db*
```

#### When the old database cannot be read

Leave the gallery off until you have been through this. All that was taken down
since the backup is `shown` in it, and the bans since are lost.

See what would be listed:

```sh
runuser -u tritonplan -- sqlite3 /srv/tritonplan/data/tritonplan.db \
  "SELECT id, course, quarter, kind, title FROM gallery_files WHERE state = 'shown' ORDER BY course, quarter"
```

Go through your mail since the day of the backup: the reports (the file's id is
the end of the link), requests that reached you otherwise, and what you took
down on your own. Hide each of these files:

```sh
id=<id>
runuser -u tritonplan -- sqlite3 -cmd '.timeout 5000' /srv/tritonplan/data/tritonplan.db \
  "UPDATE gallery_files SET state = 'hidden', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
     state_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
     reason = CASE state WHEN 'shown' THEN NULL ELSE COALESCE(reason, 'unsure') END
   WHERE id = '$id' AND state IN ('shown', 'held', 'asking', 'checking', 'converting'); SELECT changes()"
```

`1`: only you can open it now, and copies of it wait for you. That also holds
for one whose pages were deleted when it was blocked; `block` it again once the
gallery is on. `0`: the backup does not have it to show. If the document is sent
again, it goes through the review like a new one, so `block` it then.

Files uploaded since the backup have no row in it, and are deleted within an
hour after the gallery is on. If they matter, copy them aside first (check
`df -h /`). The copy must hold nothing that "Suspected sexual images of minors"
below is about, so leave out the directory of each such file:

```sh
mkdir /root/gallery-aside
tar -C /srv/tritonplan/data -cf - --exclude='gallery/<id>' gallery | tar -C /root/gallery-aside -xf -
```

Delete the copy (`rm -rf /root/gallery-aside`) as soon as you have taken from it
what you need: nothing the gallery deletes later is deleted there.

If a file that section is about is newer than the backup, the server would delete
it too: leave the gallery off until the matter is settled.

Then turn the gallery on as in step 3.

### Restore drill (do it for real, then record the result in PROGRESS.md)

1. Register a test account and save a plan.
2. `systemctl start tritonplan-backup`
3. `runuser -u tritonplan -- cp /srv/tritonplan/backups/tritonplan-$(date -u +%F).db /tmp/restore.db`
4. `runuser -u tritonplan -- sqlite3 -readonly /tmp/restore.db 'pragma integrity_check'`
   must print `ok`.
   Touch the copy only as `tritonplan`. Backups are WAL-mode files, so even a
   `-readonly` open creates `-wal`/`-shm` next to the copy; as root those would
   be root-owned, and Debian's `fs.protected_regular=2` then stops `tritonplan`
   from opening them in `/tmp` (the second instance dies with "unable to open
   database file").
5. Start a second instance on the copy, as `tritonplan` (the env file is
   readable by that group; the later assignments override port, db and gallery):
   `runuser -u tritonplan -- bash -c 'set -a; . /etc/tritonplan/env; TP_PORT=8788 TP_DB_PATH=/tmp/restore.db TP_GALLERY=off exec node /srv/tritonplan/app/main.mjs' &`
   Keep `TP_GALLERY=off`. With the gallery on, the second instance would work on
   the live files with the old database, and its hourly sweep would delete
   everything uploaded since the backup.
6. `curl -fsS http://127.0.0.1:8788/api/health` is `{"ok":true}`, and
   `runuser -u tritonplan -- sqlite3 -readonly /tmp/restore.db 'select count(*) from plan_docs'`
   matches the live database.
7. Stop the second instance, `rm -f /tmp/restore.db*`.

## Gallery

Course syllabi and slides that students upload. The server takes a file, the
converter (`tritonplan-convert`, user `tpconvert`, no network, no secrets, none
of the planner's data) turns it into page images, Claude reviews them, and what
it does not clearly pass waits for the owner. It is off unless
`/etc/tritonplan/env` says `TP_GALLERY=on`; while off, `/api/gallery/*` answers
404. If its directory or the queue is missing or closed to the server, the
planner starts all the same, with the gallery off, and the journal says why
(`Gallery: off, as ...`). Caddy lets up to 501 MB through to
`/api/gallery/uploads/*`.

### Opening it

Once, in this order. Lines marked "your machine" run in Git Bash in the checkout you deploy from, on `main` with
the gallery merged; "on the server" means as root in its terminal.

1. **Date the policy, provision, deploy** (your machine). The gallery is still off, and the new privacy policy goes
   live with this deploy, so its date is set to this day in both files:

   ```sh
   sed -i "s/Effective date: [0-9-]*/Effective date: $(date +%F)/" PRIVACY.md web/public/privacy.html
   npm test -w @triton/web -- src/privacy          # the two files still say the same
   git commit -m "docs: date the privacy policy" -- PRIVACY.md web/public/privacy.html
   TP_SSH=... bash server/deploy/provision-remote.sh
   TP_SSH=... bash server/deploy/deploy.sh
   curl -s https://tritonplan.cn/privacy.html | grep "Effective date"
   ```

   If there is nothing to commit, the date was today's already. Provisioning installs the converter's tools and the
   new Caddyfile and ends with `provisioning done`; the deploy prints the release's name; the last line shows
   today's date.

2. **Check that search engines are told to stay out, and try the converter alone.** Your machine:

   ```sh
   curl -sI https://tritonplan.cn/gallery | grep -i x-robots-tag      # x-robots-tag: noindex
   curl -sI https://tritonplan.cn/ | grep -ci x-robots-tag            # 0
   ```

   Then a dry run with a file of your own, which works while the gallery is off. Copy it over (your machine):

   ```sh
   scp mine.pptx root@<ip>:/root/mine.pptx
   ```

   and on the server:

   ```sh
   id=$(cat /proc/sys/kernel/random/uuid)
   q=/srv/tritonplan/convert
   install -m 660 -o tpconvert -g tpconvert /root/mine.pptx $q/in/$id.part
   mv $q/in/$id.part $q/in/$id.pptx          # .pdf .doc .docx .ppt .pptx
   journalctl -u tritonplan-convert -f       # wait for "<id> pptx ok 12s", then Ctrl+C
   cat $q/out/$id/result.json                # {"ok":true,"pages":...}; pages are beside it: p-0001.jpg ...
   rm -rf $q/out/$id /root/mine.pptx
   ```

   Office files need LibreOffice's AppArmor profiles in complain mode, which is Debian's default. Enforced, they
   all end as `broken`, while PDFs convert. To tell: `aa-status` lists `libreoffice-soffice` and
   `libreoffice-oosplash` under "complain mode", not under "enforce mode".

   Also on the server, look at how long the system keeps its own log, of which the policy says up to about five
   weeks:

   ```sh
   cat /etc/logrotate.d/rsyslog       # Debian's own: weekly, rotate 4
   ls -la /var/log/syslog*            # nothing older than about five weeks
   ```

   If it is kept longer, shorten the rule or change the sentence in both policy files before going on.

3. **Push** (your machine), so that the policy and the README on GitHub say what the site does. The repository is
   public and everything on `main` goes with it, so read the list first:

   ```sh
   git fetch origin
   git log --oneline origin/main..main       # every commit about to become public
   git push origin main
   ```

   `PRIVACY.md` on GitHub then has the same date as the site. The push also redeploys the old site's move page.

4. **Switch it on** (on the server). Add or fill these in `/etc/tritonplan/env` with `nano`:
   - `TP_GALLERY=on`
   - `TP_GALLERY_ADMIN_EMAIL=`: the email of your own account. The address must be verified.
   - `ANTHROPIC_API_KEY=`: a key from a workspace of its own in the Claude Console, with a spend limit of
     5 dollars a month. Without a key, or past the limit, every upload waits for you. In the Console, make sure that the account has
     not opted in to sharing data for training: the policy says that Anthropic does not train on what is sent.

   ```sh
   systemctl restart tritonplan
   curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8787/api/health
                                                            # {"ok":true}, once the server listens
   curl -fsS http://127.0.0.1:8787/api/gallery/courses       # {"courses":[]}
   journalctl -u tritonplan -n 20 | grep -i gallery         # nothing; "Gallery: off, as ..." says what is missing
   ```

5. **Try what nobody has tried for real**, in a browser. The gallery is open to everybody since step 4: if one of
   these fails, switch it off again ("Turning it off" below) and look into it.
   - The check with UCSD Google. Signed in with an account that has no UCSD address (not the owner's, which needs no
     check), open <https://tritonplan.cn/gallery/upload>. It says "UCSD account needed"; after **Continue with UCSD
     Google** the upload form is there. An account that the same person had the gallery in before is asked again. One with
     a confirmed UCSD address, by its password or Google, is not asked after it has signed in.
   - A file of your own, uploaded there. `journalctl -u tritonplan-convert -n 5` on the server shows
     `<id> pdf ok 12s`, and within a minute or so it is on its course's page, or on <https://tritonplan.cn/gallery/review>
     with the reason it was held. When the document names another quarter, course or instructor than you entered,
     you are asked first, on <https://tritonplan.cn/gallery/uploads>.
   - A report: **Report** on that file, once it is listed. A mail "A file in the TritonPlan gallery was reported"
     reaches the owner's address, with a link to the report. Close it there.

### What the pages ask first

- `GET /api/me`: while the gallery is on it has `"gallery": true`, also in the 401 of somebody signed out.
- `GET /api/gallery/access` (signed in): `access` and `owner`; `questions`, how many of the caller's files wait
  for an answer; for the owner also `waiting`, held files and open reports together.
- `GET /api/prefs` (signed in): the account's preferences, for the skin. Not part of the gallery, so it answers
  with the gallery off too.
- `GET /api/gallery/files/:id` (UCSD): one file's labels, number of pages and their `sizes`. The id of a file that
  was merged into another leads to that one, if it was ever shown.
- `DELETE /api/gallery/uploads/:id` (the uploader): calls off a file still arriving, or takes back one that waits
  for an answer; after that it is not in their list.

Browsing (`/api/gallery/courses`, `/api/gallery/courses/:slug`) and reports share 3,000 requests in 15 minutes per
address; reports also stop at 5 an hour.

### The owner's actions

A report changes nothing by itself. Only the owner acts, signed in with the
account above, on <https://tritonplan.cn/gallery/review> (held files, reports, all files). Mail tells of reports (at most 10 a day), and a daily one says
what waits. The daily one also comes when files have waited more than an hour for
the converter (it does not run, or the disk is under 6 GB free) and when uploads
are off because the disk is nearly full. What that page does goes through the routes under `/api/gallery/owner`,
listed here; in brackets, the name of the button.

To anybody but the owner every one of them answers like an address that does not
exist.

- `GET /queue`: the 200 oldest held files, the 200 newest open reports, and how
  many there are of each (`heldTotal`, `reportsTotal`). A held file has, beside
  its labels:
  - `reason`: why it is held.
  - `like`: the file you have blocked, hidden or refused that it is like, with that
    one's `state`, course, quarter, kind and title; else `null`. It says so
    whatever the reason is: look at it before you approve.
  - `fromSame`: how many other held files the same account sent. Never whose.
  - `question`: which quarter, course or instructor the document names instead of
    the one that was entered. Only when the uploader's account is gone, so that
    nobody can be asked: `move` it, or approve it as it is.
- `POST /recheck` (**Check them again**): has every file reviewed again that is held as `unavailable`,
  because Claude could not be asked or the day's 300 reviews were used up.
  `count` says how many. The 300 a day stay: what is beyond them is held again.
- `GET /files?state=hidden` (or `blocked`, `refused`, `shown`): the 200 files that
  came into that state last, the latest first, each with the day it was added
  (`addedOn`) and the day its state last changed (`changedOn`). `totals` counts all
  four states. The queue does not list these files, so this is where you find the id
  of a file to `restore`. A hidden one with a `reason` was hidden while it was held.
- `POST /files/:id` with `{"action": ...}`:
  - `approve` (**Approve**): show a held file. It can end elsewhere: `asking` when the document
    names another quarter, course or instructor than its uploader, who is asked
    first; `refused` when it is a copy of a blocked file; `merged` when a better
    copy is shown already.
  - `refuse` (**Refuse**): delete a held, shown or hidden file. For 30 days the same document
    is held for you when it comes again; after that it goes through the review
    like any other. To keep it away for good, `block` it.
  - `refuse_ban` (**Refuse and stop this person's uploads**): refuse, and turn uploads off for its uploader. `banned` in the
    answer says whether they are off now: not when the account is gone, and never
    for you.
  - `hide` (**Hide**, **Hide for now**), `restore` (**Put back**): take a file out of sight and back. A held file can be
    hidden too: it is then kept without a time limit, and `restore` puts it back
    among the held ones, not into the gallery.
  - `block` (**Take down for good**): delete the pages and turn away the same document from then on. For
    an instructor's request, and for exams. A document that only holds most of a
    blocked one, or is a part of it, is held as `like_blocked` for you to decide:
    next year's syllabus, the same slides with pages added, or one lecture out of
    a blocked file of ten.
  - `hide` and `block` take down this one file, and the same document can be
    listed under another course, quarter or instructor. Their answer names what is
    still shown and like it in `alsoShown`: go through that list before you tell
    anybody that their slides are gone.
  - `remove` (**Remove**; on a blocked file **Allow it again**): delete without that. For a file that is wrong or out of date. Of a
    blocked file it lifts the ban on the document. The answer then names in
    `alsoBlocked` the other blocked files it is a copy of: while one of them is
    left, the document is still turned away.
  - `move` (**Change course, quarter or instructor**), with `placement`: correct course, quarter, kind or instructors.
    The course's page shows a name the way the course's oldest file has it, so
    correct a spelling on that file.
- `POST /reports/close` (**Close report**) with `{"ids": [...]}`: closes these reports, 200 at most.
  One that came in after you read the queue stays open.

A held file nobody decides on is deleted after 30 days, except one held as
explicit.

### Suspected sexual images of minors

- Do not open the file any further.
- Do not delete it: no `refuse`, `block` or `remove`. Do not copy, mail or
  download it.
- `hide` it, whether it is shown or held. Nobody but you can open it then, and
  all there is of it is kept without a time limit. Whoever uploaded a held one
  still reads that it is being reviewed. Hide what the answer lists in
  `alsoShown` too. Do not `restore` it: a held file is deleted after 30 days,
  unless it was held as explicit.
- Report it to NCMEC's CyberTipline (https://report.cybertip.org). US law
  requires this.
- After a report to NCMEC the material must be preserved, not deleted or copied
  around, for the period the law sets (at present one year, check 18 U.S.C.
  2258A(h)).

### Turning it off

Set `TP_GALLERY=off` in `/etc/tritonplan/env`, then
`systemctl restart tritonplan`. Everything under `/api/gallery` is 404 at once,
and no file is deleted. To stop the converter too:
`systemctl disable --now tritonplan-convert` (provisioning enables it again).

While it is off, nothing is deleted on time either: the privacy policy says that a file waiting for an answer or a
decision, and a closed report, go after 30 days, and the hourly job that does it runs only with the gallery on. Do
not leave it off for long with such files in it.

### Looking at it

```sh
systemctl status tritonplan-convert
journalctl -u tritonplan-convert -n 30     # one line per file: id, type, result, seconds
journalctl -u tritonplan | grep -i gallery
ls /srv/tritonplan/convert/{in,busy,out}   # waiting, being converted, done
df -h /                                    # what is free
du -sh /srv/tritonplan/data/gallery /srv/tritonplan/convert /srv/tritonplan/backups /swapfile
```

The accounts' database is on the same disk, so the gallery stops in steps as it
fills:

| Free space below | What stops |
|---|---|
| 8 GB | New uploads are refused. |
| 6 GB | No new conversion begins. |
| 4 GB | No result is taken in and nothing is queued again. |

## Page CSP

Caddy sends a `Content-Security-Policy` with everything it serves from disk
(the `@pages` line in `Caddyfile`): scripts, styles, fonts, workers and requests
only from this site, plus `data:` and `blob:` images. The API sets its own,
stricter one in the app. A page that needs anything else (a font or script from
another host, an inline `<script>`, a `blob:` worker) is refused by the browser,
and the refusal shows in its console.

To change it: add the new policy as a second header,
`Content-Security-Policy-Report-Only`, run `provision-remote.sh`, and walk the
planner (map in 2D and 3D, the dialogs, `/privacy.html`, `/s/<code>`, `/reset`,
`/verify`, `/migrate`) with this in the console, which lists what the new policy
would refuse, also from before the console was opened:

```js
new ReportingObserver((rs) => console.table(rs.map((r) => r.body)), { types: ['csp-violation'], buffered: true }).observe()
```

Nothing listed: make it the enforced policy and provision again. A Caddyfile
change takes effect only through `provision-remote.sh`, not `deploy.sh`. To back
out, restore the previous line and provision.

## Logs

Caddy has no access log. The journal keeps error logs only;
`/etc/systemd/journald.conf.d/tritonplan.conf` sets `MaxRetentionSec=14day` and
`MaxFileSec=1day` (so the active file rotates daily), matching the privacy
policy's promise that error logs are deleted within 14 days. The host's rsyslog
would otherwise copy them into `/var/log/syslog` (up to about five weeks of retention), so
`/etc/rsyslog.d/10-tritonplan.conf` drops messages from `tritonplan`,
`tritonplan-backup`, `tritonplan-convert` and `caddy`; rsyslog itself stays (the
host security agent reads auth logs). Do not add an access log without updating the policy.
