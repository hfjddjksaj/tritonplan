**English** | [中文](./README.zh-CN.md)

# TritonPlan

**A calendar-first course planner for UC San Diego — the WebReg "plan" view that the new Triton Student System (TSS) never shipped.**

**➡️ Open the planner: <https://tritonplan.cn>**
**➡️ Install the extension: [Chrome Web Store](https://chromewebstore.google.com/detail/tritonplan/lnchlccmjhhpbbemlfnpldooeehcmjel)**

The old WebReg showed your week as a calendar — times, locations, professors, sections, final exams — and flagged time conflicts before you enrolled. TSS doesn't. TritonPlan rebuilds that view:

1. **A Chrome / Edge extension** that passively reads the course data TSS already displays to you and puts a **"+ TritonPlan"** button on each bookable section.
2. **A planner website** that draws your week as a calendar and flags conflicts. Sign in and your plans are saved to your account, so they follow you across devices.

> **Unofficial, student-made tool.** Not affiliated with, authorized, or endorsed by UC San Diego. See [Disclaimer](#disclaimer) and [PRIVACY.md](./PRIVACY.md).

---

## Features

- **Weekly calendar grid** — every lecture, discussion, and lab laid out by day and time, with a live "now" line on today.
- **Time-conflict detection** — overlapping meetings light up so clashes are visible at a glance.
- **Finals view** — your final exams in date order plus a finals-week calendar (weekends included), with its own overlap detection.
- **Midterms view** — the same for midterms, for courses whose midterm time shows in TSS.
- **Section switching** — compare a course's lecture/discussion/lab combinations (tagged LEC / DIS / LAB, with seat counts) and switch right in the planner to clear a conflict.
- **Jump back to TSS** — click a course code on the calendar to return to that exact course in TSS, or jump straight to the section's booking page.
- **Campus map** — your classes, midterms and finals pinned on a built-in map of campus, in 2D or 3D. Pick two places to see the walking route between them and about how long it takes.
- **Building lookup** — click a class's location to see which building it is, then show it on the campus map or open Google Maps.
- **Plans and terms** — keep several plans for a term, copy one to try a change, and switch between terms.
- **Enrollment requirements** — the prerequisites TSS lists for a course, on its card once you have opened the course in TSS.
- **Your appointment times** — the "My Appointment Times" windows (First Pass, Second Pass, …) captured from TSS show as a live capsule in the planner topbar, so you always know when you can enroll. Private to your account.
- **Put it in your calendar** — **Calendar** in the top bar → pick a plan → Apple or Google Calendar. Your classes, rooms, finals and midterms show up there and stay in sync as you edit. The calendar link is private (anyone with it can see those plans); reset it any time under **Calendar subscription** in the Account menu.
- **Share with friends** — Account menu → **Share with friends** → pick a plan to get a link. Anyone with it can switch sections in a copy of that plan (no account needed) and everyone sees the change live; they can also save courses from it to their own plans. Your own plan never changes, and the copy is deleted after 7 days.
- **Professor ratings** — RateMyProfessors ratings on every course card. Only instructor names go to our server; nothing about you goes to RMP.
- **Accounts** — sign in with email + password or Google; your plans are stored on our server, not just in one browser.
- **Syllabus Gallery** — syllabi and lecture slides from past quarters, shared by students. Browse by course, quarter and instructor; opening a file takes a UCSD account.
- **Seasonal skins** — a pixel-art scene behind your calendar that follows the seasons and holidays. Pick one, tune the glass of the course blocks or turn it off under **Appearance** in the Account menu.

## Screenshots

![Weekly calendar with a time conflict highlighted](docs/screenshots/calendar.png)

![Switch a section to clear the conflict](docs/screenshots/section-switch.gif)

![Finals view flagging two overlapping final exams](docs/screenshots/finals.png)

![The "+ TritonPlan" button injected on a TSS section card](docs/screenshots/tss-button.png)

![Building popover with map links](docs/screenshots/building-popover.png)

---

## How it works: capturing the OData the server already sends you

TSS is an SAP (SAPUI5 / Fiori) web app. When you browse the Schedule of Classes, the TSS server sends your browser the course data as **OData** (JSON) responses, and the page renders them on screen.

That's all TritonPlan needs. The extension **captures those responses as they arrive in your browser** — a copy of data the server already sent *you* — parses the schedules out of them, and hands the result to the planner page in your browser, which saves it to your account. It never asks the TSS server for anything.

This passive design is the product's hard rule:

- **Zero requests of its own.** The extension only observes responses the TSS page itself fetched (`response.clone()` on the page's own `fetch`/`XHR`). It never issues, replays, retries, prefetches, or polls.
- **Zero automation.** It never clicks TSS buttons or submits anything on your behalf.
- **Indistinguishable traffic.** Because it adds nothing, your traffic is byte-for-byte identical to any other student's.
- **Minimal permissions.** `storage` and `tabs`, plus host access to `tss.ucsd.edu` and the planner site, and one small script on `www.ratemyprofessors.com` that keeps RMP from failing in Chinese-language browsers (it only repairs RMP's own consent cookie). No analytics, no tracking.

---

## How to use

1. **[Install the extension](https://chromewebstore.google.com/detail/tritonplan/lnchlccmjhhpbbemlfnpldooeehcmjel)** (works in Edge too — it installs straight from the Chrome Web Store).
2. Browse the **Schedule of Classes** in TSS as usual.
3. Click **"+ TritonPlan"** on a section you want — you land on the planner with it placed.
4. Arrange sections to avoid conflicts, and check the **Finals** view.
5. Put it in Apple or Google Calendar with **Calendar** in the top bar, or send a link to friends from the Account menu.

<details>
<summary>Manual install (load unpacked)</summary>

1. Build from source: `npm install && npm run build -w @triton/extension` → `extension/dist`.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, select `extension/dist`.

</details>

**Platforms:** the extension runs on Chrome and Edge (MV3) on any OS; the planner site works in any modern browser and has its own layout for phones.

---

## Privacy

You sign in with email + password or Google. We store your email (and Google account ID if you use Google sign-in or the UCSD check), your plans, the courses you browsed, your booked / waitlisted / enrolled marks, and your appointment times on one server (Tencent Cloud, Silicon Valley, USA). Never sold, no ads, no analytics, no third-party trackers. Delete your account from the Account menu at any time. Your calendar link is stored on the server too (anyone holding it can see the plans you put in your calendar; it is deleted with your account). A plan you share is stored as a copy that anyone with the link can read and switch sections in; it is deleted 7 days after creation. Ratings come from a copy, refreshed about once a month, of RateMyProfessors' public UCSD list, so nothing about you is sent to RMP. The extension still only reads what the TSS page already received and sends no requests to TSS. Files added to the Syllabus Gallery are checked before anyone sees them, normally by Anthropic's Claude, never show who added them, and stay after the account is deleted. Full details: [PRIVACY.md](./PRIVACY.md) or <https://tritonplan.cn/privacy.html>.

## Developing

Monorepo: `shared/` (data model + conflict logic), `server/` (API on tritonplan.cn and the gallery's file converter), `web/` (React planner and gallery), `extension/` (MV3). Setup, commands, and architecture: [docs/development.md](./docs/development.md).

## Security

Found a vulnerability? Please report it privately: [SECURITY.md](./SECURITY.md).

## Credits

Built with the help of **Claude AI** — Anthropic's **Claude Code**.

## Disclaimer

TritonPlan is an **unofficial, student-made tool**, not affiliated with, authorized, or endorsed by UC San Diego. It only reads course data already displayed in your own browser; the planner stores your plans in your account on our server (see [PRIVACY.md](./PRIVACY.md)). Provided **as-is, with no warranty — use at your own risk**. You are responsible for using it in accordance with UCSD's Acceptable Use Policy and all applicable UCSD policies.

## License

MIT — see [LICENSE](./LICENSE). Bundled third-party material keeps its own terms: map data from UC San Diego's public GIS services and © OpenStreetMap contributors (ODbL), the Inter font (SIL OFL 1.1), and [elevation tiles](./web/public/map/terrain/README.md).

The small red crab in the seasonal skins is Clawd, the Claude Code mascot. It belongs to Anthropic and the MIT license does not cover it: if you reuse this code, leave out the drawings of it (`web/src/lib/skins/art/clawd.ts` and where the other files in that folder place it). Anthropic does not sponsor or endorse TritonPlan.
