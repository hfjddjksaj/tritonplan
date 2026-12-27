# Privacy Policy — TritonPlan

**Effective date: 2026-12-27**

TritonPlan is an unofficial, student-made course-planning tool for UC San Diego. It is **not affiliated with, authorized, or endorsed by UC San Diego**.

**Short version: you sign in, and your plans are stored on our server so they follow you across devices. We keep only what the planner and the Syllabus Gallery need, we never sell it, and there are no ads, no analytics, and no third-party trackers. You can delete your account and your plans at any time. Files you added to the gallery stay there, without any link to you.**

This policy covers the planner and the Syllabus Gallery at `https://tritonplan.cn` and the TritonPlan browser extension.

---

## What we collect

When you create an account and use the planner, we store:

- **Account details:** your email address and whether it is verified. If you sign up with a password, we store it only as an irreversible hash (argon2id) — never the password itself. If you use **Sign in with Google**, we also store Google's account ID (`sub`). We request only the `openid`, `email`, and `profile` scopes, and we do **not** store your name or profile photo.
- **Your plans:** terms and plans (the courses you added, the sections you chose, plan names).
- **Browsed courses:** the courses you looked at on TSS that the extension captured (the "Browsed" pool in the planner).
- **Enrollment marks:** which courses you marked as booked, waitlisted, or enrolled.
- **Appointment times:** your TSS enrollment appointment windows (First Pass, Second Pass, …).
- **Shared plans:** when you choose **Share with friends**, we store a copy of that one plan (its name, term, courses and chosen sections) under a short link for 7 days (see "Calendar link and shared plans" below).
- **Calendar link:** if you add a plan to Apple or Google Calendar (Calendar in the planner's top bar, or Calendar subscription in the Account menu), we store a secret code for your private calendar link and which plan you picked for the calendar in each term.
- **Appearance settings:** the seasonal skin you picked (automatic, off, or a specific one) and how see-through you set the course blocks on your calendar. Once you close the announcement about skins, we also store that you have, so that it is not shown again. Your browser also keeps a copy, so that pages which open without your account (such as the sign-in page) look the same; signing out removes that copy.
- **UCSD check:** the gallery's files are only for people at UCSD. A confirmed UCSD email address shows that, and so does confirming with a UCSD Google account or signing in with one. So that once is enough, we store one-way codes (SHA-256) with your account, made from that address, without anything after a plus sign, and from that Google account's ID (`sub`) and address. If you later confirm or sign in to another TritonPlan account with the same UCSD address or UCSD Google account, the earlier one loses access to the gallery's files. It keeps the codes, also when you disconnect Google sign-in, so that the daily upload limit and a stop to someone's uploads apply to the person and not to one account. Deleting the account deletes them.
- **Gallery uploads:** what we keep when you add a syllabus or slides is described in "The Syllabus Gallery" below.

A few things stay only in your browser (`localStorage`) and are never sent to us: other interface preferences (such as the calendar view), and a number that decides how the seasonal scene is arranged for you; the gallery also keeps your search and where you were reading, in the tab's own storage (`sessionStorage`), until you close the tab. A shared plan you open is not saved anywhere unless you choose **Save to my plans**, which copies the courses you pick into your account.

## Where it is stored

On a single server hosted by Tencent Cloud in Silicon Valley, United States. Nightly backups of the server's data are kept for at most 14 days and then deleted on a rolling basis. The gallery's files are on the same server. The files themselves are not in the backups; what we keep about them is.

## Who can see it

Only you, in the sense that no other user can see your plans, your courses or anything else in your account. The person who runs TritonPlan has technical access to the server and its database, and uses it only to keep the service running and to fix problems. The other exceptions are your calendar link, your shared plans, and files you add to the Syllabus Gallery. Whoever holds one of those links can see what it points to, and everyone at UCSD can open what is in the gallery, as described in the next sections.

## Calendar link and shared plans

**Calendar link.** When you add a plan to Apple or Google Calendar, you get a private address of the form `https://tritonplan.cn/api/cal/<secret>.ics` (the secret is 43 random characters). Anyone who has this address can see the plans you picked for the calendar: your classes, sections, rooms, instructors, final exams and midterms. Treat it like a password. You can reset the link at any time, which stops the old address working immediately. The link is deleted when you delete your account. Calendar apps such as Apple Calendar and Google Calendar fetch the address from their own servers, so if you subscribe in Google Calendar, Google's servers receive that calendar content.

**Shared plans.** When you choose **Share with friends** in the Account menu, we store a copy of one plan on our server and give you a link like `https://tritonplan.cn/s/<code>` (the code is random). The copy holds the plan's name, term, courses, chosen sections and colors; your booked / waitlisted / enrolled marks, appointment times and the rest of your account are never part of it. Anyone who has the link can open the copy and switch a course to another section that course already offers, without an account; everyone who has it open sees the change. They cannot add or remove courses, and nothing they do touches your own plan. The page that serves the copy returns only its name, term, courses and times, never your email address or account ID. The copy is deleted automatically 7 days after you create it (switching sections does not extend that), and also when you delete your account. A person who opens the link can choose to save some of its courses into their own account; that is their own copy and is not tied to yours. Shared links made before 2026-11-06 (static snapshots) and `#p=…` links no longer work.

## The Syllabus Gallery

The gallery at `https://tritonplan.cn/gallery` shows syllabi and lecture slides that students have added. Anyone can look through the list: courses, quarters, instructors' names, and which files there are. Opening a file takes a TritonPlan account with a confirmed UCSD email address, or one that has been confirmed with a UCSD Google account. Each person has it open in one TritonPlan account: the last one they confirmed or signed in to that way.

**What we keep when you add a file.** The course, quarter, kind, title and instructors you enter, the file's type, size and number of pages, the date it was last saved if the file says so, when you sent it, and what became of it. Anyone who looks through the list can see the title. We don't keep the file's name, but for slides the form suggests a title made from it, which you can change. We do keep which account sent it, for as long as that account exists: to show you what became of your files, to limit how much one person adds, and to deal with abuse. The gallery shows it to nobody else. The pages for looking after the gallery tell the person who runs TritonPlan only whether several waiting files came from one person, or that the account is gone, not whose it is.

**What becomes of the file.** Our server makes a picture of each page. Once those are in the gallery, the original file is deleted, together with everything else in its properties, such as an author's name. When two files listed under the same course, quarter, kind and instructor turn out to be the same document, the gallery keeps the pages of one. A file that waits for an answer or a decision is deleted after 30 days without a change; one that we have set aside to look into, or have to keep by law, stays longer. The pictures stay for as long as the file is in the gallery or hidden from it. We also keep a fingerprint of the file and its text, to recognize the same document when it is sent again. When a document is taken down for good, its pictures are deleted, but we keep that fingerprint and the rest of what we noted about the file without a time limit, so that it stays away; which account sent it, only for as long as that account exists.

**Everything on the pages can be read by everyone who can open files**, including names, and a watermark with the name of whoever downloaded the document. Look through a file before you add it.

**A check by Claude.** Before anyone else sees a file, it is checked, normally by Claude, an AI model. For that, small pictures of all its pages and up to 40,000 characters of its text go to Anthropic, the company in the United States that makes Claude, with the course, kind, title and instructors you entered. Claude says whether the file looks like a syllabus or slides, and not, for example, like an exam. We send nothing about you beyond what the document itself says. Anthropic [deletes what we send within 30 days](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), except where the law or enforcing its usage policy takes longer (up to 2 years for content it flags, and up to 7 years for safety scores), and [doesn't train its models on it](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training). The person who runs TritonPlan looks at the files that Claude doesn't clearly pass or couldn't check.

**Whether a course exists.** To tell a real course code from a mistyped one, the server looks at the codes of the courses that all accounts have browsed. Nobody is told who browsed one.

**Reports.** Anyone can report a file, without an account too. We keep the reason, the message, and your email address if you leave one, and send them by email to the person who runs TritonPlan. We delete them from the server 30 days after the report is closed; the email stays in that mailbox.

**If uploads are turned off for someone.** We keep one-way codes (SHA-256) made from the account's email address, the UCSD address it was confirmed with and Google account IDs, without a time limit and also after the account is deleted, so that a new account doesn't get around it. Someone who already has an address could work out whether it is among them.

**If you teach.** Your name appears with your course's files, and a syllabus often shows how to reach you. To have something corrected or taken down, use **Report** on the file; you don't need an account. We take files down when their instructor asks.

**When the law requires it**, we report material to the authorities. For sexual images of children that is the National Center for Missing & Exploited Children.

## Professor ratings

TritonPlan shows RateMyProfessors (RMP) ratings next to instructors. About once a month our server downloads RMP's public list of UC San Diego teachers, with their average ratings, and keeps it in our database. When you look up ratings in the planner, your browser sends only the instructors' names to our own server (you must be signed in), and the server answers from that stored list. Nothing about you is sent to RMP. If you click through to RMP, you leave TritonPlan and RMP's own privacy policy applies on its site.

## The extension

The extension is a *passive observer*. On `tss.ucsd.edu`, it reads the course data that the Triton Student System (TSS) has **already loaded into your browser** and displayed to you, by observing the page's own network responses. It **never makes its own requests to TSS**, never automates the site, and never sends anything to us itself. It keeps the captured courses in the browser's extension storage and passes them to the TritonPlan planner page open in your browser; the planner then saves them to your account. The extension doesn't read your TritonPlan account details.

### Permissions the extension requests, and why

| Permission | Why it's needed |
|---|---|
| `storage` | To keep the captured course data locally in your browser until the planner picks it up. |
| `tabs` | To open or focus the TritonPlan planner tab when you click "+ TritonPlan" or open the planner from the extension popup. |
| Host access to `tss.ucsd.edu` | To read the course data TSS has already displayed to you. Read-only and passive — no extra requests are made to TSS. |
| Host access to `tritonplan.cn` | To hand the captured courses from the extension to the planner page you open. |
| A script on `www.ratemyprofessors.com` | To keep Rate My Professors working in a browser set to Chinese (or another language whose time-zone names aren't English). RMP's own cookie banner saves your consent with the time-zone name written in that language, and RMP's server then fails every page with "Something went wrong". The script removes that time-zone name from that one cookie (`OptanonConsent`) as it is saved. It reads no other cookie or page content, makes no requests, and sends nothing to us or anyone else. |

The extension requests **no** broad web access and **no** access to any site not listed above.

## Cookies

The planner sets one sign-in session cookie, `tp_session`, which lasts 30 days and is renewed while you use the site. During Google sign-in, and during the check with a UCSD Google account, it also sets short-lived cookies that exist only to complete that step. We use no advertising or analytics cookies.

## Logs and IP addresses

We don't log the pages you visit or the gallery files you open. Like any web server, ours sees your IP address: it is held in memory for up to an hour to limit sign-in attempts, repeated requests to the public share, calendar and gallery addresses, and reports; and when a request fails, it can appear in the server's error logs, with the web address you asked for and the one you came from (either can name a gallery file) and your browser's name, version and language. Those logs are deleted automatically within 14 days. How many gallery pages an account has opened is counted in memory for up to an hour, without which ones. The logs also hold the ID, type and outcome of files being converted; an ID can also turn up in the operating system's own log, which is kept for up to about five weeks.

## Third parties

- **Tencent Cloud** hosts the server, including the gallery's files.
- **Anthropic** checks files that are added to the gallery, as described in "The Syllabus Gallery". It receives nothing about who added them.
- **Resend** sends our emails: verification and password reset, so it receives your email address for that purpose; and, to the person who runs TritonPlan, reports about gallery files, with the message and the email address you leave, and reminders of what is waiting there.
- **Google** handles Google sign-in and the check with a UCSD Google account, if you choose them.

We do not sell your data or share it for advertising. There are no ads, no analytics, and no third-party trackers.

## Your control and deleting your data

In the planner, open the Account menu and choose **Delete account**. This immediately removes your account, every plan, your browsed courses, your booked / waitlisted / enrolled marks, your appointment windows, all of your shared plans and your calendar link. Files you added to the gallery stay there, but which account they came from is deleted with the account. If uploads had been turned off for it, the codes described above stay. Server backups made before the deletion roll off within 14 days. You can also remove the extension's locally stored data by uninstalling the extension.

The old site at `https://hfjddjksaj.github.io/tritonplan/` is now a migration page. It reads the plans saved in that browser and hands them to the new site only when you click the migrate button; it never deletes them.

## Children's privacy

TritonPlan is intended for UC San Diego students and is not directed at children.

## Changes to this policy

If this policy changes, the updated version will be posted at `https://tritonplan.cn/privacy.html` and in this file in the project repository, with a new effective date.

## Contact

Questions about this policy: open an issue at <https://github.com/hfjddjksaj/tritonplan/issues>.

---

*Disclaimer: TritonPlan is provided as-is, with no warranty. Use at your own risk, and in accordance with UC San Diego's Acceptable Use Policy.*
