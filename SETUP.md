# Gambit — the self-hosted version

Your site runs these files from GitHub Pages: the repository is
**github.com/bmarb/gambit** and the site is **https://bmarb.github.io/gambit/**
(or **gambetchess.com** once the domain points there). Online play works
**browser-to-browser**: nothing to sign up for, no keys to paste, no server.
Two people open the site, one creates a game, the other joins with the code —
and the moves travel directly between the two browsers.

## Updating the site

Commit your changes and push them to the `main` branch of the repository:

```
git add -A
git commit -m "Describe the change"
git push
```

GitHub Pages rebuilds the site automatically, usually within a minute. Without
git, you can also open the repository on github.com, click **Add file →
Upload files**, and drag the changed files in.

After pushing, check that online play still works by opening the site in two
different browsers (or a normal and a private window) and playing a move.

## Pointing gambetchess.com at it

1. In the repository, open **Settings → Pages → Custom domain**, enter
   `gambetchess.com`, and save. GitHub adds a `CNAME` file to the repository.
2. Where you bought the domain, change its DNS records to the ones GitHub
   lists in its Pages docs under "Managing a custom domain" (four `A` records
   for the bare domain, and a `CNAME` for `www` pointing to `bmarb.github.io`).
   Remove the old Netlify records.
3. Once GitHub shows the domain as verified, tick **Enforce HTTPS**.

DNS changes can take up to a day to spread. Until then the site keeps working
at https://bmarb.github.io/gambit/.

## What works, and what it costs you

**Works:** the full rules, online games with a friend by code or link, clocks
(3, 5 or 10 minutes, or 10+5, or untimed), a computer opponent at four
strengths, two players on one screen, ratings, five piece styles and eight
board colours, phones and desktops. If you leave the tab while it is your
move, the title flashes and a chime plays. Reloading mid-game puts you back
into it.

**The trade-offs of having no server:**

- **Both players must be on the page at once.** The code is a live address for
  your browser, not a row in a database. Close the tab and the code dies.
- **No public list of open games.** The code or the invite link is the way in.
- **Reloading works, as long as your opponent stayed.** Your browser keeps the
  position and steps back into the game; if the other person closed their tab
  there is nobody left to play.
- **Clocks rely on both computers' clocks being roughly right.** They are kept
  in step through the shared game rather than a time server, so a machine whose
  clock is badly wrong will show times that disagree by the same amount.
- **Ratings are per browser.** Your record lives in your own browser and your
  opponent's lives in theirs. The Rankings page shows you and the people you
  have played — it is your own record, not a world ranking — and clearing your
  browser data wipes it.
- **A few networks block direct connections.** Some school and corporate
  networks don't allow it, and there it simply won't connect.

If you later want a permanent shared leaderboard, the Firebase route below
gives you one. It needs a Google account and about ten minutes.

---

## Optional: accounts and a global leaderboard

Without this, players are per-browser: a name they type, a rating that lives in
that browser, and a Rankings page showing only people they have played. That is
a perfectly good site and costs nothing.

Switching accounts on adds Google sign-in, a rating that follows a player to any
device they sign in on, and one global leaderboard everyone shares. Games still
run browser-to-browser either way, so **a signed-in player and a guest can still
play each other** — signing in only changes where your record is kept.

It needs a Google account and about ten minutes. No card at any point.

**1. Make a Firebase project.** Go to console.firebase.google.com, click
**Create a project**, name it anything, and turn Google Analytics **off**. You
will have to tick **I accept the Firebase terms** yourself.

**2. Create the database.** Sidebar: **Firestore Database → Create database →
Start in production mode →** nearest location **→ Enable**.

**3. Turn on Google sign-in.** Sidebar: **Security → Authentication → Sign-in
method →** enable the **Google** provider, pick a support email, save.

**4. Paste these rules.** In **Firestore Database → Rules**, replace everything
and press **Publish**. These are stricter than the old friends-only rules,
because now each player has a real identity to check against:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /players/{uid} {
      allow read: if true;

      function validShape(d) {
        return d.keys().hasOnly(['id', 'name', 'rating', 'wins', 'losses', 'draws', 'games', 'updatedAt'])
          && d.id == uid
          && d.name is string && d.name.size() >= 1 && d.name.size() <= 24
          && d.rating is number && d.rating >= 100 && d.rating <= 3500
          && d.wins is number && d.losses is number && d.draws is number && d.games is number
          && d.wins >= 0 && d.losses >= 0 && d.draws >= 0
          && d.games == d.wins + d.losses + d.draws;
      }

      allow create: if request.auth != null && request.auth.uid == uid
        && validShape(request.resource.data)
        && request.resource.data.rating == 1200
        && request.resource.data.games == 0;

      allow update: if request.auth != null && request.auth.uid == uid
        && validShape(request.resource.data)
        && request.resource.data.games - resource.data.games >= 0
        && request.resource.data.games - resource.data.games <= 1
        && request.resource.data.rating - resource.data.rating <= 50
        && resource.data.rating - request.resource.data.rating <= 50;

      allow delete: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

That means anyone can see the leaderboard, nobody can edit anyone else's entry,
new players start at 1200, and one save can add only one game and move a rating
by at most 50 points.

**This is already set up** for gambetchess.com, in the Firebase project
`gambit-chess-927c9`; these steps are here in case you ever need to redo it.

**5. Copy your settings in.** Gear icon → **Project settings** → scroll to
**Your apps** → click **`</>`** → register → copy the values from the
`firebaseConfig` block into `firebase-config.js`, replacing each `PASTE_`.

**6. Authorise your domain.** **Authentication → Settings → Authorised
domains → Add domain →** `bmarb.github.io`, and `gambetchess.com` too once the
domain points at GitHub. Without this, sign-in is refused on the live site.

**7. Re-publish.** Commit and push, as in *Updating the site* above.

Then a **Sign in** button appears at the top right of your site. Until step 5 is
done it stays hidden and nothing breaks.

### What signing in does and doesn't do

- A player's rating follows them between phone and laptop.
- The Rankings page becomes one board everyone shares.
- Ratings are still calculated by the two players' browsers and posted to each
  account, so this is honest-friends scoring, not a tamper-proof system. The
  rules stop anyone editing *someone else's* rating; they can't stop a
  determined person from editing their own.
- Guests keep working exactly as before.

---

## Optional: Firebase (shared, permanent leaderboard)

Only do this if you want ratings stored centrally rather than per browser.
When you finish, open `index.html` and replace the `cloud-p2p.js` script line
with these five lines:

```html
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
<script src="firebase-config.js"></script>
<script src="cloud-firebase.js"></script>
```

### Part 1 — Firebase (the part that connects players)

**1. Make a project**
Go to <https://console.firebase.google.com> and sign in with a Google account.
Click **Create a project**, give it any name (`gambit-chess` is fine), and turn
**Google Analytics off** when it offers — you don't need it.

**2. Turn on the database**
In the left sidebar: **Build → Firestore Database → Create database**.
Choose **Start in production mode** (you'll paste proper rules in a moment),
pick the location closest to you, and click Enable.

**3. Turn on anonymous sign-in**
Left sidebar: **Security → Authentication**, then the **Sign-in method** tab, and enable the **Anonymous** provider.
This gives every visitor an invisible account, so nobody has to register to play.

**4. Paste the security rules**
Back in **Firestore Database**, open the **Rules** tab, replace everything there
with this, and press **Publish**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // games anyone signed in can read and play
    match /games/{code} {
      allow read, write: if request.auth != null;
    }

    // ratings
    match /players/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth != null;
    }

    // display names — you can only set your own
    match /names/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

**5. Copy your settings into the site**
Click the **gear icon → Project settings**. Scroll to **Your apps** and click the
web icon **`</>`**. Give it a nickname, click **Register app**, and Firebase shows
a block of code containing `const firebaseConfig = { apiKey: "...", ... }`.

Open **`firebase-config.js`** from this folder in any text editor and replace the
`PASTE_...` placeholders with the matching values from that block. Keep the quotes.

Those values are *meant* to be public — they identify your project, they don't
grant access. The rules you pasted in step 4 are what actually protect it.

---

## Part 2 — Putting the files online

The site is already on GitHub Pages (repository `bmarb/gambit`, deployed from
the `main` branch, root folder). After editing `index.html` and
`firebase-config.js`, push the change as in *Updating the site* at the top.

**Allow your address in Firebase**
Back in Firebase: **Authentication → Settings → Authorised domains → Add domain**,
and add `bmarb.github.io` (plus `gambetchess.com` once the domain points at
GitHub). Without this, sign-in is refused on the live site.

---

## Checking it works

1. Open your link. You'll be asked for a display name.
2. Click **Play a friend online → Random**. You'll get a four-character code.
3. Open the same link in a private/incognito window, enter a different name,
   type the code into **Join**, and press Join.
4. Make a move in one window — it should appear in the other within a second.

If online play doesn't light up, open the browser console (F12) — the page prints
a plain-language reason there, usually an unfilled value in `firebase-config.js`
or the missing authorised domain from step 4.

---

## Part 3 — Getting it to show up in search (optional, also free)

Only the self-hosted version can appear in search results. Do Parts 1 and 2 first.

**1. Put your real address in three files.** Search for `gambetchess.com` in
`index.html`, `robots.txt` and `sitemap.xml`, and replace every one with your actual
GitHub Pages address. Getting this wrong is the usual reason a site never appears.

**2. Register it with Google.** Go to <https://search.google.com/search-console>, sign
in, and add your address as a **URL prefix** property. Google will ask you to prove you
own it — choose the **HTML file** method, download the small file it gives you, upload
it to your repository alongside `index.html`, and click Verify.

**3. Hand Google your sitemap.** In Search Console, open **Sitemaps** in the left menu,
enter `sitemap.xml`, and submit. Then open **URL Inspection**, paste your address, and
click **Request indexing**.

**4. Do the same at Bing** (five minutes, covers Bing, Yahoo and DuckDuckGo):
<https://www.bing.com/webmasters>. It can import everything straight from Search Console.

**What to expect, honestly.** Indexing a brand-new address usually takes one to four
weeks. Being indexed means Google *knows about* your site — it does not mean people
will find it by searching "chess". That word is one of the most contested on the
internet, held by sites with millions of backlinks; a new page will not rank for it,
and no amount of free SEO work changes that. What you can realistically expect is:

- Searching your site's exact name finds it (give it a distinctive name — "Gambit"
  alone is used by many chess sites; something like "Brady's Gambit Chess" is findable).
- Searching `site:gambetchess.com` shows what Google has indexed.
- Anyone you send the link to opens it instantly, with a proper title and description
  in the preview.

If the goal is friends playing your site, the link is the thing that works. Search
listings are a nice extra, not the route.

---

## What this version does and doesn't do

**It does:** full chess rules including castling, en passant, under-promotion,
stalemate, the fifty-move rule, threefold repetition and insufficient material;
online games with live moves; Elo ratings and a leaderboard; resign, draw offers
and rematches; five piece styles, eight board colours; a computer opponent at
four strengths; phones and desktops.

**Be aware:**

- **Identity is per browser.** Anonymous accounts live in the browser's storage.
  If someone clears their data or switches device, they get a new identity and a
  fresh 1200 rating. Adding real sign-in (Google, email) is a Firebase setting
  plus a small code change if you ever want it.
- **The rules are friendly, not hardened.** Any signed-in visitor can technically
  write to any game or rating record. That's fine among friends; it is not
  cheat-proof against someone determined. Tightening it means per-field rules or
  moving the rating maths to Cloud Functions, which needs a paid plan.
- **Free tier limits:** 50,000 reads and 20,000 writes a day. A game uses roughly
  one write per move, so this is thousands of games a day — you will not get near
  it with friends.
- **The computer opponent is honest about its strength.** It looks a few moves
  ahead with a simple material-and-position judgement. "Strong" will beat a
  casual player; it is not engine-strength.

---

## Changing things

- **Colours and layout** live in `style.css`. The board palettes are the
  `[data-theme="..."]` lines near the top.
- **Piece artwork** is `pieces.js` — all of it is drawn in the file, so you can
  edit the shapes or add a style of your own to the `STYLES` list.
- **The Daily Puzzle Rush** is `puzzle.js`; its puzzles are in `puzzles.json`, 950
  well-played puzzles from the lichess.org puzzle database (public domain), checked
  move by move. Each day picks the same run for everyone, easy to hard.
- **Opening practice, scenarios and the board editor** are `practice.js`. Add an
  opening or a scenario by copying an entry in the `OPENINGS` or `SCENARIOS` list.
- **The five computer bots** (names, portraits, ratings, chat lines and how
  strongly each plays) are all in `bots.js`; the comments at its top explain
  each setting.
- **Chess rules and the computer opponent** are `engine.js`, which has no
  dependencies and can be tested on its own.
- **Rating maths** is the `eloDelta` function in `app-b.js` (K-factor 40 for the
  first 15 games, then 24).
