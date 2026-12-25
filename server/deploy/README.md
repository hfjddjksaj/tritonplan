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

```sh
ssh "$TP_SSH"
ls /srv/tritonplan/releases                      # find the previous release
R=/srv/tritonplan/releases/<previous>
ln -sfn $R/web /srv/tritonplan/web
ln -sfn $R/app /srv/tritonplan/app
systemctl restart tritonplan
curl -fsS http://127.0.0.1:8787/api/health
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
quarter, instructors, state), not the pages. After a lost disk or a restore the
files that are gone have to be uploaded again.

### Restore from a backup

```sh
systemctl stop tritonplan
cp /srv/tritonplan/backups/tritonplan-<date>.db /srv/tritonplan/data/tritonplan.db
rm -f /srv/tritonplan/data/tritonplan.db-wal /srv/tritonplan/data/tritonplan.db-shm
chown tritonplan:tritonplan /srv/tritonplan/data/tritonplan.db
chmod 640 /srv/tritonplan/data/tritonplan.db
systemctl start tritonplan
curl -fsS http://127.0.0.1:8787/api/health
```

Stale `-wal`/`-shm` files must go, or SQLite would replay old journal pages
over the restored file.

A restore also costs gallery files: those uploaded since that backup have no row
in the restored database, so they are deleted within an hour of the start. If
they matter, copy them aside before you start the service:
`cp -a /srv/tritonplan/data/gallery /root/gallery-aside` (check `df -h /` first).
Delete that copy (`rm -rf /root/gallery-aside`) as soon as you have taken from it
what you need: nothing the gallery deletes later is deleted there. It must hold
nothing that "Suspected sexual images of minors" below is about, so leave the
directory of such a file, `gallery/<id>`, out of it. If that file is newer than
the backup, the restored server would delete it: then set `TP_GALLERY=off` before
you start the service, and leave it so until the matter is settled.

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

In this order:

1. Provision: `TP_SSH=... bash server/deploy/provision-remote.sh`.
2. Deploy: `TP_SSH=... bash server/deploy/deploy.sh`.
3. Have the new privacy policy live (`PRIVACY.md` and
   `web/public/privacy.html`). It has to say that the content of an upload goes
   to Anthropic for review with the course, title and instructors' names typed
   for it, without anything about the uploader, and that files stay after their
   uploader's account is deleted.
4. Dry run with a file of your own. This works while the gallery is off, and
   tries the converter alone. On the server, as root:

   ```sh
   id=$(cat /proc/sys/kernel/random/uuid)
   q=/srv/tritonplan/convert
   install -m 660 -o tpconvert -g tpconvert /root/mine.pptx $q/in/$id.part
   mv $q/in/$id.part $q/in/$id.pptx          # .pdf .doc .docx .ppt .pptx
   journalctl -u tritonplan-convert -f       # wait for "<id> pptx ok 12s"
   cat $q/out/$id/result.json                # pages are beside it: p-0001.jpg ...
   rm -rf $q/out/$id
   ```

   Office files need LibreOffice's AppArmor profiles in complain mode, which is
   Debian's default. Enforced, they all end as `broken`, while PDFs convert. To
   tell: `aa-status` lists `libreoffice-soffice` and `libreoffice-oosplash`
   under "complain mode", not under "enforce mode".

5. Put these into `/etc/tritonplan/env` by hand (`nano`), then
   `systemctl restart tritonplan`:
   - `TP_GALLERY=on`
   - `TP_GALLERY_ADMIN_EMAIL=`: the email of your own account. The address must
     be verified.
   - `ANTHROPIC_API_KEY=`: a key from a workspace of its own in the Claude
     Console, with a spend limit of 5 dollars a month. Without a key, or past the
     limit, every upload waits for you.

Upload one file on the site and check that it shows.

### The owner's actions

A report changes nothing by itself. Only the owner acts, signed in with the
account above. Mail tells of reports (at most 10 a day), and a daily one says
what waits. The daily one also comes when files have waited more than an hour for
the converter (it does not run, or the disk is under 6 GB free) and when uploads
are off because the disk is nearly full. The routes are under `/api/gallery/owner`; the review page that uses
them (`/gallery/review`) belongs to the web side of the gallery.

- `GET /queue`: held files and open reports.
- `GET /files?state=hidden` (or `blocked`, `refused`, `shown`): the files in that
  state, the last to change first. The queue does not list them, so this is where
  you find the id of a file to `restore`. A hidden one with a `reason` was hidden
  while it was held.
- `POST /files/:id` with `{"action": ...}`:
  - `approve`: show a held file. It can end elsewhere: `asking` when the document
    names another quarter, course or instructor than its uploader, who is asked
    first; `refused` when it is a copy of a blocked file; `merged` when a better
    copy is shown already.
  - `refuse`: delete a held, shown or hidden file. For 30 days the same document
    is held for you when it comes again; after that it goes through the review
    like any other. To keep it away for good, `block` it.
  - `refuse_ban`: refuse, and turn uploads off for its uploader. `banned` in the
    answer says whether they are off now: not when the account is gone, and never
    for you.
  - `hide`, `restore`: take a file out of sight and back. A held file can be
    hidden too: it is then kept without a time limit, and `restore` puts it back
    among the held ones, not into the gallery.
  - `block`: delete the pages and turn away the same document from then on. For
    an instructor's request, and for exams. A document that only holds most of a
    blocked one, or is a part of it, is held as `like_blocked` for you to decide:
    next year's syllabus, the same slides with pages added, or one lecture out of
    a blocked file of ten.
  - `hide` and `block` take down this one file, and the same document can be
    listed under another course, quarter or instructor. Their answer names what is
    still shown and like it in `alsoShown`: go through that list before you tell
    anybody that their slides are gone.
  - `remove`: delete without that. For a file that is wrong or out of date.
  - `move`, with `placement`: correct course, quarter, kind or instructors.
- `POST /reports/:id/close`.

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
would otherwise copy them into `/var/log/syslog` (about 4 weeks of retention), so
`/etc/rsyslog.d/10-tritonplan.conf` drops messages from `tritonplan`,
`tritonplan-backup`, `tritonplan-convert` and `caddy`; rsyslog itself stays (the
host security agent reads auth logs). Do not add an access log without updating the policy.
