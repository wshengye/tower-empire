# Tower Empire

A browser game where you build and run a futuristic skyscraper. Every tenant and visitor has their own day, and lifts handle the crowds in real time. The design document is in [docs/GDD.md](docs/GDD.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173  (also on your LAN, so you can open it on a phone)
npm test           # simulation tests
npm run build      # production build in dist/
```

## Controls

| Action | Desktop | Phone |
|---|---|---|
| Pan | Drag (right-drag while building), or W A S D | One-finger drag |
| Zoom | Mouse wheel, or + − | Pinch |
| Build | Pick an item in Build, then click (lobbies, floors and lifts are drags) | Pick, tap where it goes, drag it into place (pull the ◀ ▶ or ▲ ▼ ends of a lobby, floor or lift to stretch it), then tap ✓. One finger on empty space still moves the view. The ↶ button in the build bar undoes the last build |
| Inspect | Click a room, lift or person | Tap. Drag a panel down by its top edge to close it |
| Learn the basics | New towers start with a "Getting started" goal list (bottom right; above the tab bar on phones). Each goal has a hint and a button that picks what to build. Fold it to a chip, skip it, or bring it back from Menu → Getting started goals | Same |
| Level up | A new tower starts at level 1 with a lobby, stairs, a lift, a small office, a studio and a café. Tenants moving in, the first of each kind of room, daily profit and visitors, reviews, emergencies and decisions all earn XP (the "Lv" badge in the top bar). Each level opens new rooms; a card shows what, and tapping one picks it to build. Every fifth level needs the next star, and each star also switches on new challenges (Rank panel → "What ★N brings"). Towers from before levels keep everything their star had opened | Tap the Lv badge for the Rank panel |
| Follow the seasons | The year runs spring, summer, autumn, winter, 30 game days each. The season and today's weather sit next to the clock: tap them for the Season panel (3-day forecast, what the season brings, goals, festival). Summer brings tourists, winter holiday shoppers, spring weddings, autumn conferences. From ★2 the weather bites: rain and snow keep visitors away, storms ground air taxis, heatwaves and snow push power use up, snow makes commuters late. From ★2 each season sets three goals that pay cash and XP; from ★3 the city invites you to a festival once a season | Season is under More → Season |
| Build outdoors | Some places are open to the sky (Build → Outdoors headings). On the street beside your tower, where nothing is built above, put a Pocket Park (from level 2) or Market Stalls (level 4). On any roof or setback, put a Terrace Café or Terrace Garden (★2), a Rooftop Pool or an Open-Air Cinema (★3). Nothing can be built above them. They're busier in summer and quieter in winter; from ★2 storms shut them for the day (rain and snow cancel the open-air film), and the pool closes all winter. Parks and gardens count as green space for homes and offices nearby | Same |
| Move an empty room | Inspect it, then Move | Same |
| Open or close a room for rent | Inspect it, then Open for rent / Not leasing | Same |
| Set a unit's rent | Inspect it, then pick Low / Standard / High / Premium under Rent (each shows the dollars) | Same |
| Run a shop, café or restaurant yourself | Inspect it, then Business → Run it yourself. Hire on the Staff tab, set prices on the Menu tab | Same |
| Renovate a unit | Inspect it, then Upgrades → Show. Quick jobs install any time; big jobs need the unit empty (or your business closed) | Same |
| Keep staff out of guest lifts (level 8) | Build → Transport → Service Lift. Only cleaners, housekeepers, venue staff and emergency crews ride it. Staff rooms (Janitor's Room, Linen Room, Maintenance Room, Security Office) can sit on a floor only the Service Lift reaches | Same |
| Keep the tower clean | Build a Janitor's Room (Build → Services) and hire cleaners there, or book contract cleaners in the Cleaning panel. Views → Cleanliness shows dirty spots | Cleaning is under More |
| Run a hotel (level 12, ★3) | Build → Hotel: a Front Desk on the ground floor or a sky lobby floor, then Standard Rooms, Twin / Family Rooms and Suites. Guests book in the afternoon, check in at the desk and pay for their stay, then check out in the morning. Inspect a room to set its nightly rate and see why guests do or don't book it. Rooms need making up after guests leave: hire housekeepers in a Linen Room, or book contract housekeepers in the Cleaning panel | Cleaning is under More |
| Ride the maglev (★5) | Build → Transport → Maglev Lift (level 21). It's 4 tiles wide however many cabins it has: the cabins circulate, up the left shaft, across the top and down the right shaft, and each stops only where someone gets off or is waiting to go its way. Empty cabins space themselves out so they don't bunch up. It reaches 200 floors, carries 20 a cabin, and has no cables to wear out. Add cabins in its panel (a short loop fits fewer) | Same |
| Fly visitors in (★5) | A **Drone Port** (level 22, Build → Arrivals) is an air-taxi terminal with an open-air landing pad, so nothing can be built above it. While you have one, a share of visitors fly in by air taxi: they land on its floor, skipping the lobby and the lifts up, and fly home the same way. Each passenger pays a landing fee, and a Drone Port brings more visitors to the tower | Same |
| Raise a twin tower (★5) | At level 24, pick Build → Lobbies → **Empty Floor** and lay floor at least 6 tiles from your tower, on floor 1 or higher (the hint says "starts a twin tower"). A second tower rises from the shared ground floor, with open air between. Rooms, lifts and stairs built on top of it carry it up; placing rooms never splits a tower by itself. Each tower needs its own way up, and its tenants judge the amenities they can reach | Same |
| Join the towers (★5) | Build → Lobbies → **Sky Bridge** (level 24): paint it across the whole gap on a floor. People can walk between the towers only on a bridged floor or the ground floor. Building rooms across the gap joins the towers on that floor instead | Same |
| Crown the tower (★5) | Build → Leisure → Destinations → **Sky Pavilion** (level 25): a glass lounge and bar for the very top of a tower, with open sky above it. It draws visitors from across the city, more the higher it is. Lease it or run it yourself | Same |
| Send cargo by tube (★5) | A **Cargo Hub** (level 23, Build → Utilities → Rubbish, basement only) runs cargo tubes to every floor: every Bin Store holds twice as much rubbish, and stock for the businesses you run costs 15% less. One serves the whole tower | Same |
| Build destinations (★4) | Build → Leisure → Destinations. An **Observation Deck** (level 17) sells tickets to the view: the higher it is, the more visitors come; lease it out or run it yourself. A **Sky Garden** (level 19) is free green space that families, retirees and big companies like to have nearby, and it draws visitors. An **Expo Hall** (level 18) hosts trade fairs, careers fairs, fan expos and art fairs; organisers book ahead and pay per visitor, and visitors drift in and out all day. The **Sky Arena** (level 20) holds 450 for concerts, fight nights, esports finals and comedy galas: fans arrive in the two hours before the show and leave together, so it needs serious lifts. Promoters offer shows on event cards (a flat fee, or a gamble on ticket sales). An Expo Hall or a Sky Arena is needed for ★5 | Same |
| Host events (★4) | Build → Hotel → Function rooms: a Conference Room (20 guests, level 16) or a Ballroom (80, level 20). Groups book up to a week ahead and pay when the event starts. Guests arrive together, so you need lifts that can cope; restaurants and a bar nearby, and a hotel, bring more bookings. Inspect the room for its calendar, price level and past events | |
| Keep the lifts running (from ★2) | Lift cars wear out as they stop at floors, and worn cars get stuck more often. A lift's panel shows each car's condition. A Maintenance Room's crew services worn cars from 1am to 5am, with the car's doors open while they work. Fixing a stuck lift also helps: the lift engineer leaves the car like new | Same |
| Handle medical emergencies | Sometimes someone collapses in a busy venue, the lobby or by a lift. A Medical Bay (★3, Build → Services) keeps two medics on call who get there in minutes for free. Without one, call an ambulance (slower) or ask the crowd for a doctor | Same |
| Keep the tower safe | A Security HQ (level 15, Build → Services) has a team of 4: two patrol the lobbies, shops and venues while two watch the cameras. Trouble and thefts happen about a third as often, theft cards get a free camera check, and its team answers emergencies faster. Needed for 4★ | Same |
| Ride out power cuts (from ★3) | Power cuts come more often when floors run short of power or a Substation is flat out, and less often on your own supply (Views → Utilities shows the risk). A Backup Generator (Build → Utilities) keeps the lifts it reaches running at full speed in a cut | Same |
| Deal with rubbish (from ★2) | Homes, offices, hotel guests and busy restaurants make rubbish all day. A truck takes it at 6:00 each morning (a small charge per bag). Build a Bin Store (Build → Utilities, ground floor or basement) to hold it; once the bins are full, bags pile up beside the tower and people grumble. Inspect a Bin Store to see how full it is | Same |
| Supply power, water and data | The city supplies every floor until ★3, then only floors up to 10F (you pay a daily bill). Above that, build plant rooms (Build → Utilities): a Substation, Water Tanks & Pumps and a Comms Room each supply a band of floors around them. Views → Utilities shows who supplies each floor; floors nobody supplies run short and tenants grumble | Same |
| Make a decision (from ★2) | Event cards pop up every few days and pause the game until you pick an option. "Show me where" lets you look first. Some choices play out later: watch for the follow-up message | Same |
| Handle an emergency (from ★2) | Now and then a fire, a jammed lift, a burst pipe, a power cut or a rowdy crowd breaks out. The card pauses the game: call someone out for a fee, or try a free option and take your chances. The chip at the bottom shows how it's going; tap it to look. A Maintenance Room or Security Office (Build → Services, from 2★) sends your own crew for free, and sooner | Same |
| Watch a mystery shopper | When one walks in, tap the notice (or the 🕵️ over their head) to follow them and see what they think. Their article pops up when they leave; reread old ones in the Press tab | Press is under More |
| Build where there's no floor | Just place it: missing floor (underneath, or a gap to the floor already there) shows in blue and is built for you, priced in. Undo takes it back | Same |
| Stretch or trim a floor or lobby | Click it, then drag the ◀ ▶ handles at its ends | Tap it, drag a handle, then tap ✓ |
| Choose what happens while you're away | Menu → When the game is closed: Pause, or keep running for up to 1, 3 or 7 game days (1 real hour = 1 game day) | Menu is under More |
| Pause, 1×, 2×, 4× | Space, 1, 2, 3 | Top bar |
| Undo | Ctrl+Z | Undo button |
| Stop building | Esc | Done on the tool banner |

## Sound

Music, ambience and sound effects are all generated in the browser, with no sound files. The music follows the time of day and grows richer as the tower fills up. The ambience changes as you zoom in on a busy lobby or out to the skyline, and rain patters (with thunder in storms) on wet days. Lifts ding, shutters roll and trains pull in when they're on screen. Sound starts on your first tap or click (browsers require that). Volumes and mute are under Menu → Sound.

## Saving

- **Local:** the game autosaves to the browser (IndexedDB) every 30 s. You have 3 slots, plus export and import to a file under Menu.
- **Cloud (optional):** saves sync to Supabase every 2 minutes. Players sign in with their email from Menu (or **Load my towers** on the first screen of a new device): the game emails a sign-in link, plus a short code to type in once the templates carry one (step 4 below). No password. If both sides changed, the game asks which copy to keep.
- **Away time:** while the game is closed (or left in a background tab or app for 5+ minutes), the tower keeps running at 1 real hour = 1 game day, up to the limit the player picks in Menu → When the game is closed (Pause, 1, 3 or 7 days; 3 by default). You get a report when you return.

### Setting up Supabase

A Supabase project you already use for other apps works fine. Some auth settings apply to the whole project, so the steps below are written to leave your other apps alone.

1. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, from Project Settings → API. The anon key is called the "publishable key" in newer projects; either works.
2. Run [supabase/migrations/0001_tower_saves.sql](supabase/migrations/0001_tower_saves.sql) in the SQL editor. It adds only the `tower_saves` table and one helper function, `touch_tower_saves()`. It's safe to run again, and row-level security means each player sees only their own saves.
3. **Let the sign-in link come back to the game.** Under Authentication → URL Configuration, add `https://wshengye.github.io/tower-empire/**` and `http://localhost:5173/**` to **Redirect URLs**. Without them, the link in the email opens your project's Site URL instead (for example a localhost address). **Leave the Site URL alone**, because your other apps use it. When the link opens the game, the player is signed in and picks a tower to load.
4. **Optional: put a code in the sign-in emails too**, so players can sign in on a device other than the one they read email on. Supabase only lets you edit templates once custom SMTP is set up (step 6). Then, under Authentication → Email Templates, open **Magic Link** and **Confirm signup** and add a line with `{{ .Token }}`, for example `<p>Your Tower Empire code: <b>{{ .Token }}</b></p>`. Keep the `{{ .ConfirmationURL }}` link that's already there, so your other apps' emails still work. (If you turn on guest sign-ins, add it to **Change Email Address** too.) The game asks for at least 6 digits; the code's length is set under Authentication → Sign In / Providers → Email.
5. **Guest cloud saves are optional**, and controlled by **Anonymous sign-ins** under Authentication → Sign In / Providers.
   - **On:** players sync from the first minute, then link an email later.
   - **Off:** players save on their own device until they sign in with email.

   The switch covers the whole project, and every Tower Empire player becomes a signed-in user of it. So before turning it on, run [supabase/check_shared_project.sql](supabase/check_shared_project.sql), which is read-only. It lists any rules in your other apps that let in *any* signed-in user. Fix those first.
6. **Email:** Supabase's built-in mailer only delivers to members of your Supabase team, and only a few per hour. For other players to get sign-in emails, set up custom SMTP under Authentication (a free plan from an email service such as Brevo or Resend works). If your other apps already send email through Supabase, this is done.

Without `.env.local` the game runs local-only, and the cloud section in Menu says so. Guest accounts appear in your project's Authentication → Users list next to your other apps' users, marked as anonymous.

## Publishing on the web

The game is hosted on GitHub Pages at **https://wshengye.github.io/tower-empire/**. Every push to `main` runs the tests, builds the game and publishes it ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)). The Actions tab shows progress.

To turn on cloud saves in the live game, add two repository **variables** (Settings → Secrets and variables → Actions → Variables): `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Then rerun the workflow (Actions → Deploy to GitHub Pages → Run workflow). The anon key is meant to be public; row-level security keeps each player's saves private. Never use the `service_role` key here.

## Tweaking the game

All the numbers live in commented data files. Change one, save, and the dev server reloads.

| File | What's in it |
|---|---|
| [src/data/balance.ts](src/data/balance.ts) | Money, time, walking speed, patience, satisfaction, leasing odds, visitor counts, autosave timing, rent levels, what moves a home's or office's rent (height, amenities nearby, noise, stars) |
| [src/data/rooms.ts](src/data/rooms.ts) | Every room: build cost, fair rent (and rent per customer for leased shops), size, opening hours (and weekdays-only), noise, how many visitors it draws, the star rank that opened it before levels (`unlockStar`, still used by older towers), where it can go |
| [src/data/levels.ts](src/data/levels.ts) | Levels: XP for each way of earning it, the level ladder (XP needed and what each level opens; every fifth level needs the next star), and what each star switches on (emergencies, event cards, rubbish and lift wear at ★2; power cuts, collapses, thefts and the city's height limit at ★3; trouble twice as often at ★4; future transit, then the twin tower, at ★5; ★6 Icon is the top rank) |
| [src/data/tenants.ts](src/data/tenants.ts) | Who rents homes and offices (students, families, startups, law firms…): which units they take, how many people, office hours, which amenities they want, how much noise and high rent bother them; which businesses count as which amenity, and how near is "nearby" |
| [src/data/upgrades.ts](src/data/upgrades.ts) | Renovation add-ons: cost, upkeep, quick or big job, and what each does to rent, happiness, noise, serving speed, prices or footfall |
| [src/data/trips.ts](src/data/trips.ts) | When residents go out for coffee, groceries, the gym, a night out and so on (daily chances, time windows, how far they'll go), school-run drop-offs at the daycare, and office workers' coffee and after-work outings |
| [src/data/cleaning.ts](src/data/cleaning.ts) | How fast offices, shops and lobbies get dirty, how fast cleaners clean, what dirt costs in satisfaction and customers, cleaner wages, contract rates and shifts |
| [src/data/business.ts](src/data/business.ts) | Businesses you run yourself (cafés to cinemas): each menu (cost, fair price, popularity), staff roles (wage, customers served per hour, how many you need; a business with no serving role is self-service), utilities; staff skill, training fees, quitting; how prices change demand |
| [src/data/liftService.ts](src/data/liftService.ts) | Lift wear: how fast cars wear, how much likelier worn cars are to jam, when the Maintenance Room's crew services them and for how long |
| [src/data/security.ts](src/data/security.ts) | Security HQ: guards on patrol, how much rarer trouble and thefts get, how big and fast its emergency team is |
| [src/data/waste.ts](src/data/waste.ts) | Rubbish: bags each resident, worker, guest and customer makes, Bin Store and kerbside room, truck time and charge, how much overflow bothers people |
| [src/data/utilities.ts](src/data/utilities.ts) | Power, water and data: what each room needs, what plant rooms supply and how far they reach, city prices, shortage effects |
| [src/data/tutorial.ts](src/data/tutorial.ts) | The getting-started goals: titles, hints and what each "Show me" button does |
| [src/data/transport.ts](src/data/transport.ts) | Stairs, escalators and lifts (guest, service, express and maglev): speed, capacity, span, cost |
| [src/data/drones.ts](src/data/drones.ts) | Drone Port air taxis: the share of visitors who fly in, seats, how often taxis come, landing fee, how many more visitors a port brings |
| [src/data/cargo.ts](src/data/cargo.ts) | Cargo Hub: how much more a Bin Store holds, and the discount on stock for businesses you run |
| [src/data/twin.ts](src/data/twin.ts) | Twin towers: the narrowest gap that starts a second tower, and how many twin floors the Icon rank asks for |
| [src/data/seasons.ts](src/data/seasons.ts) | Seasons: how long they last, what each does to visitors, venues, hotels, events and power, the weather odds and effects, how outdoor places fare in each season and weather (and when they shut), seasonal goals and festivals |
| [src/data/stars.ts](src/data/stars.ts) | What each star rank needs (population, visitors a day, rooms, and the mystery shopper score) |
| [src/data/events.ts](src/data/events.ts) | Every event card: its text, when it can happen, the options, their costs, odds and effects, and how often events come |
| [src/data/emergencies.ts](src/data/emergencies.ts) | Emergencies: how often they come, each crew (uniform, team size, how long they take to drive over), and every emergency's text, hours, harm while it lasts, options, fees, odds and repair costs |
| [src/data/hotel.ts](src/data/hotel.ts) | The hotel: nightly rate levels, how often rooms are booked, how long guests stay and what they do, Front Desk check-in times, guest reviews, housekeeping speed and wages |
| [src/data/functions.ts](src/data/functions.ts) | Events in the Conference Room, Ballroom, Expo Hall and Sky Arena: each kind of event (days of the week, hours, guests, fee per guest, when doors open, and for expos how visitors drift in and how long they stay), price levels, how far ahead groups book, catering cost, organisers' rating, and the extra hotel bookings events bring |
| [src/data/loans.ts](src/data/loans.ts) | Bank loans: how much you can borrow (share of the tower's value), the term in days and the daily interest |
| [src/data/updates.ts](src/data/updates.ts) | What's new: the notes players see in a pop-up when the game updates. Add an entry at the top for each update |
| [src/data/reviews.ts](src/data/reviews.ts) | Mystery shoppers: when they come, what they judge and how much each part counts, what an article does to reputation and visitors, and the headlines and papers |
| [src/audio/moods.ts](src/audio/moods.ts) | Music and ambience: chords, tempo, instruments and loudness for each time of day, and default volumes |
| [src/render/roomlife.ts](src/render/roomlife.ts) | How people move inside rooms (`LIFE`), and when residents sleep (`SLEEP`) |
| [src/audioBridge.ts](src/audioBridge.ts) | Which tower events make a sound, how far away you can hear them, and how many play per second (`HEAR`) |

## Art (Blender)

Every 3D model is generated by Python scripts in [blender/](blender/). Each room, lift, person, car, train and skyline building is its own `.glb` file in `public/assets/models/`, with a thumbnail in `public/assets/thumbs/`.

```bash
npm run assets                       # rebuild everything (made with Blender 5.2)
npm run assets -- office cafe        # rebuild only some assets
npm run assets:verify                # check every model against the spec (no Blender needed)
BLENDER=/path/to/blender npm run assets
```

Room models also list **anchors**: the seats, standing spots, shop racks and staff spots where people are drawn inside the room. They're written to `public/assets/manifest.json` when the models are built, and `assets:verify` checks that nobody floats, sinks or sits inside the furniture. To see them, run `blender/debug_anchors.py` (instructions are at the top of that file).

The rules the models must follow are in [docs/ASSET_SPEC.md](docs/ASSET_SPEC.md). These include size, origin, and the material prefixes `EMIT_` (glows), `GLASS_` (see-through) and `TINT_` (recoloured per instance). You can also edit a model by hand in Blender and export it over the old file. If a model is missing, the game shows a grey box of the right size instead.

## Code map

```
src/sim/      simulation (no rendering): world, routing, lifts, people, economy, levels and XP (progress.ts), offline catch-up
src/render/   Three.js: environment and sky, tower view, instancing, model loading
src/audio/    music, ambience and sound effects, all generated live with Web Audio (no sound files)
src/save/     local slots, compression, Supabase sync
src/ui/       Preact HUD: top bar, build menu, inspector, finances, menus
src/game.ts   ties it together: input, tools, game loop, autosave
```

## Roadmap

All six milestones are in: the core loop; hotels and service lifts; utilities and emergencies; destinations and events; maglev, drones and cargo tubes; the twin tower and the Icon rank. The seasons & life round is under way: seasons and weather (M7) and outdoor spaces (M8) are in; pets (M9) and kids (M10) come next. Details are in [docs/GDD.md](docs/GDD.md#16-milestones).
