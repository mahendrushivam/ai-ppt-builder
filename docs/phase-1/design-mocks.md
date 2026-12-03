# Design mocks: Phase 1

Status: **built** (Phase 1, see [M7](milestones/M7-completion.md)). Scope: login, AI streaming, real-time updates of the presentation, plus export.
All Phase 1 screens in one file: [Phase1-design-mocks.pdf](../mocks/Phase1-design-mocks.pdf). The images and their source are in [`docs/mocks/`](../mocks/README.md).

**Review 3 changes:** All presentations uses **cards with audience/tone chips** (03b) · Home recents use the same card (03) · the outline review is now a **storyboard of draft slide previews** with a visual slide editor (04).

**Review 2 changes:** collapsible Claude-style sidebar on every signed-in page · Home shows only **3 recent** presentations · new **All presentations** screen (03b) · new **sidebar states board** (10) · editor top bars use a breadcrumb. Screens 01, 02 and 04–09 keep their numbers.

- Built on the app's real design tokens (`app/globals.css`, Sarvam "Tatva" colours, 10 px radius). Slides
  use the same `cqw` scale as the slide themes, so the mocks look like the real product.
- **Orange numbered circles are design notes, not UI.** Each one is explained below the screen.

## User flow

![User flow](../mocks/flow/user-flow.png)

---

## 01 · Sign in
![01](../mocks/png/01-sign-in.png)

1. **Sign in / Create account** tabs on one route (`/sign-in`), so there's no page jump between them.
2. Email is validated with zod on the client and again on the server. It's stored lower-cased.
3. Password has a show/hide toggle. Accounts need at least 10 characters.
4. **"Keep me signed in for 7 days"**: checked gives a cookie with `Max-Age` of 7 days. Unchecked gives a browser-session cookie. The server-side session expires at the same time either way.
5. The primary button is disabled and shows a spinner while submitting (see 02-4), so a double-click can't submit twice.
6. A plain-language cookie note. No third-party sign-in, no tracking.

## 02 · Login flow states
![02](../mocks/png/02-auth-states.png)

1. **Create account**: a strength bar and a live rule checklist. The 7-day retention for AI data is stated at sign-up.
2. **Wrong credentials**: one generic message that doesn't reveal whether the email exists.
3. **Lockout**: after 5 failed attempts per email in 15 minutes, sign-in pauses, with a countdown.
4. **Submitting**: fields and button are locked.
5. **Session expired mid-edit**: a modal over the editor. Slides are already saved on the server, and "Copy my last message" keeps any unsent chat text. Signing in returns to the same deck.
6. **Account menu**: name, email, appearance, sign out. Sign out deletes the server session and clears the cookie.

## 03 · Home (with the collapsible sidebar) · *updated in review 2*
![03](../mocks/png/03-home.png)

**Sidebar**, Claude-style (all states on board 10):
1. Logo and **collapse toggle** (`⌘ \` / `Ctrl \`). The choice is remembered.
2. **New presentation** is always one click away, on every page.
3. **Home · All presentations (count) · Search (`⌘K`)**. The current page is highlighted.
4. **Recents** show live status: generating deck (pulsing dot + "5/8"), outline-only draft, failed slide. They update in real time without a reload.
5. **View all 12**: the 10 most recent are listed, and the rest are one click away on screen 03b.
6. **Profile** at the bottom opens the account menu (see 02-6): account, appearance, sign out.

**Home page:**

7. A greeting plus the **prompt composer** with generation settings (fixes UX-1 and UX-3). The deck record is only created when the outline is approved.
8. **Only the 3 most recent presentations**, with a **"View all 12 →"** link to screen 03b.
9. Recent cards use the **same card as All presentations** (03b): live status, progress, and the deck's **audience and tone** chips.

## 03b · All presentations (card view) · *redesigned in review 3*
![03b](../mocks/png/03b-all-presentations.png)

1. The sidebar highlights **All presentations**.
2. **New presentation** in the page header too.
3. **Search** by title or content (`/` focuses it).
4. **Status filter**: All · In progress (generating, outline draft or failed) · Ready.
5. **Audience filter**: presentations are grouped by **who they're for**, taken from the generation settings.
6. **Cards are the default view**, with list as the alternative. **Sort** by last edited, created or name.
7. **A live card**: the status badge sits top-right and never covers the slide title. A progress bar runs along the thumbnail edge, and the subtitle says what is happening ("Writing slide 6 of 8").
8. **Hover actions** on the thumbnail: **Open**, **Present**, and ⋯ (rename, export, delete).
9. **Persona chips**: the **audience** and **tone** each deck was written for, so users can tell similar decks apart at a glance ("Board · Formal" vs "Leadership · Formal").
10. **An outline draft** shows a draft preview of its first slide and a **Continue outline** action that goes straight back to the storyboard (04).
11. **A failed slide** shows a **Retry slide 4** action right on the card.
12. **Show more** loads the next page (paged from the API).

## 04 · Refine draft: storyboard · *redesigned in review 3*
![04](../mocks/png/04-outline-review.png)

> Review 3: the text-field form is replaced by a **storyboard of draft slide previews**. Each outline item is drawn with the real layout rules (title · content · two columns · comparison) and a labelled placeholder for the planned visual, so users see **roughly what they'll get before anything is generated**.

1. A 3-step indicator: Describe → **Review outline** → Generate.
2. **Preview theme**: the drafts render in the deck's theme, so the storyboard already looks like the final deck.
3. **Ask AI to change the whole outline** ("merge the last two slides") creates a new **version**, and the version menu can go back to an earlier one.
4. **Storyboard cards**: a draft preview of every slide. Click to select, drag to reorder (dnd-kit with keyboard support). The selected card shows **move · duplicate · remove** in its caption bar.
5. **Visual placeholders** say exactly what the AI will add: "Photo: AI finds a stock photo", "Chart: AI picks the chart type & data", "Table: AI fills rows and columns".
6. **A live preview** of the selected slide at the top of the editor panel. It updates as you type.
7. **Layout picker** as five small wireframes (Title · Section · Content · 2 columns · Compare) instead of a dropdown of words.
8. **Visual picker** as four icon tiles (None · Image · Chart · Table).
9. **Key points** as a reorderable list with remove and "Add a key point" (4 of 6 used). Comparison slides use "Heading: point" to fill the two columns.
10. **Rework this slide with AI**: changes just this outline item and leaves the others alone.
11. **Generate** shows what will be produced (8 slides · 2 charts · 2 tables · 1 image) and an estimated time.

The card count, **Add slide** and **Start over** stay available. Up to 12 slides is still the limit.

## 05 · Live generation (AI streaming)
![05](../mocks/png/05-live-generation.png)

1. The header shows a **live badge** ("Generating · 4 of 8") and the **save state** (Saving… → Saved).
2. Finished slides can be used straight away: open, edit, reorder. The revision guard keeps the AI from overwriting them.
3. **A progress strip**: one segment per slide (done / writing / waiting), a **Follow new slides** toggle (fixes UX-5) and **Stop** (with confirmation, 09-9).
4. A new **Activity** tab next to AI chat and Slide.
5. Sub-steps stream as they happen, for example "Image found for 'team planning'".
6. **Honest recovery**: an automatic schema correction is shown, not hidden. This comes from the saved step data.
7. The current step shows live sub-steps ("Content drafted → Checking it against the outline").
8. Pending slides show as **skeletons with their outline titles**, so users can see what's coming.
9. **The collapsed sidebar rail**: Expand, New, Home, All, Search and the avatar, with tooltips. Expanding it in the editor opens it as an overlay (10-6).

Footer: "AI activity is kept for 7 days" links to past runs.

## 06 · Refine by chat: real-time changes
![06](../mocks/png/06-chat-realtime.png)

1. A **Skipped** marker on a slide the user was editing while the AI worked (the existing revision check, now visible).
2. **Updated** / **New** markers on slides the AI changed. They fade once the slide has been viewed.
3. **Quick actions** for the selected slide: Shorten · More formal · Add chart · Regenerate (fixes UX-8). Each one sends a structured chat turn through the existing tools.
4. The user's message.
5. **The turn's steps** stream live, then collapse into "Done in 14 s · 3 steps".
6. The AI's reply. Slide ids are never shown.
7. **A change summary card**: **View** and **Revert** for each change, **Apply now** for a skipped change, **Undo all** for the turn, and 👍/👎 feedback (fixes UX-7).
8. A context chip shows the selected slide is sent with the request. It can be removed.
9. An on-canvas highlight, "Updated by AI · just now", around the changed block.

## 07 · Export: report
![07](../mocks/png/07-export-dialog.png)

1. **Report (PDF)** is the new default: a written document made from the deck (decision D0).
2. **PowerPoint** is shown as *Planned* (disabled). **Needs your decision**: keep it visible, hide it, or build it.
3. Report options: cover, contents, speaker notes as body text, captions.
4. Page size (A4/Letter), and whether charts and tables are **redrawn** (sharp text) or embedded as slide images.
5. **An optional AI executive summary** that streams in about 10 s and can be edited. **Needs your decision** on scope.
6. A live preview of the first pages.
7. Open print preview (screen 08) or export directly.

## 08 · Report preview & print
![08](../mocks/png/08-report-preview.png)

1. A **Slides | Report** toggle on the existing print route (`/decks/[id]/print`), so no new export engine is needed.
2. The title slide becomes the **cover page**.
3. An **"Written by AI · review before sharing"** badge on AI-written text. It's not printed.
4. Each content slide becomes a **numbered section**: bullets are kept and **speaker notes become body paragraphs**.
5. Tables and charts are redrawn with numbered captions. AI-invented data is captioned **"Illustrative numbers."**
6. **Print or save as PDF** uses the browser's print, as today. No PDF library is added.

## 09 · Streaming & real-time states
![09](../mocks/png/09-streaming-states.png)

1. **Stream dropped**: auto-reconnects (up to 3 tries). Slides already written are kept, and generation continues from the next pending slide.
2. **Resume after reload**: the server knows the run stopped at slide 5, so the user can continue with the remaining slides.
3. **Provider rate limit**: a visible countdown for the existing automatic retries (`MAX_RETRIES = 2`).
4. **One slide failed**: **Retry slide** or **Write it myself** (adds a blank slide with the outline's title).
5. **Offline editing**: edits queue locally and sync in order. AI features pause. *(Depends on Q2.)*
6. **Changed in another tab**: a cross-tab notice with "Show latest". *(Depends on Q2.)*
7. **Daily AI limit**: a per-user quota. Chat edits keep working.
8. **AI unavailable** (not retryable automatically): nothing changed, "Try again" is offered.
9. **Stop confirmation**: states exactly what is kept.

## 10 · Collapsible sidebar: states & behaviour · *new in review 2*
![10](../mocks/png/10-sidebar-states.png)

1. **Expanded (260 px)**: the default on Home and All presentations. It pushes the content.
2. **Collapsed rail (60 px)**: the default in the editor, with tooltips (including the shortcut) on every icon.
3. **Hover menu** on a recent item: Open in new tab · Rename · Export… · Delete.
4. **Inline rename** in the list: Enter saves, Esc cancels, with the same 1–120 character rule as the editor title.
5. **Live status legend**: generating, outline draft, failed, ready. Updated from the same run events as the editor.
6. **Editor peek**: expanding the rail in the editor opens the sidebar **as an overlay** with a scrim, so the canvas never reflows mid-edit.
7. **Narrow screens (< 1024 px)**: the sidebar becomes a drawer opened from a ☰ button.
8. **New user**: an empty Recents list with a hint. Counts are hidden.
9. **Delete confirmation**: names the deck and says that its AI activity is deleted too.

The rules row at the bottom covers the toggle and remembered state, widths, accessibility (`nav` landmark, `aria-expanded`, labelled icons, keyboard menus) and where the data comes from.

---

