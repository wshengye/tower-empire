# Tower Empire — Game Design Document

*Working title. Version 0.1, 2 December 2026.*

## 1. Pitch

You are the developer and operator of a near-future supertall skyscraper. Start with a single lobby on an empty city lot. Then build it into a vertical city: offices, homes, restaurants, shops, transit links, venues and, eventually, a twin tower joined by sky bridges.

Every person in the tower is simulated. Each one has a schedule, a commute and a patience level. The core skill is designing **flow**, so that thousands of people reach where they're going without the tower seizing up at rush hour.

The game is original and set in the vertical tower-sim genre. It shares genre mechanics (a cross-section view, floors, elevators, tenants and a star rating), but has its own name, setting, art, rooms and systems.

## 2. Pillars

1. **Flow is the puzzle.** Elevators, escalators, sky lobbies and arrival routes (street, car, metro and later drones) are the main gameplay. Rush hours are the exam.
2. **A living cross-section.** Zoom in and watch real people work, eat, queue and ride. Zoom out to see a glowing night skyline.
3. **Transparent systems.** Every number has a "why": breakdown tooltips, heatmap overlays and an advisor feed. You're never confused about what went wrong.
4. **Play anywhere.** It runs in a browser on desktop or phone. Autosaves locally, syncs to the cloud and catches up when you return.

## 3. Player experience

- **First 10 minutes:** build a lobby and a few offices and apartments, add stairs and a lift, and watch the first workers arrive at 8:30. Learn that one lift isn't enough.
- **First hour:** reach ★2. Unlock restaurants and the car park. Discover lunch rush and noise conflicts. Start using express lifts and sky lobbies.
- **Long term:** metro station, then the hotel, venues and events, utilities, emergencies, the twin tower and the final rank, **Icon**.

## 4. Camera, view and controls

- **2.5D cutaway:** the tower is seen from the front with the front wall removed. Rooms are real 3D models, viewed with a narrow-angle camera and a slight tilt for depth.
- **Level of detail (LOD):** zoomed far out, the tower shows its glass curtain wall with lit windows. Zoomed in, it opens into the interior cutaway with people.
- **Desktop:** drag (right or middle button) or WASD to pan, scroll wheel to zoom, left click to select or build, Esc to cancel, Space to pause, 1–4 to change speed.
- **Phone:** one finger pans, pinch zooms, tap selects. In build mode, tap to place a ghost preview, drag to adjust, then tap ✓ to confirm. Held upright, tools sit in a bottom bar and menus are bottom sheets; held sideways, the side rail returns with a slim one-line top bar and panels open full height beside it.
- **Fitting the screen (5 Dec 2026):** the tool rail keeps Inspect, Build, Demolish, Views, Site and Menu/More; Finances, Cleaning, Rank, Press, Pets, Advisor and Undo take the space left under the top bar in that order, and the rest move into a grid at the top of More (hooks.ts useRailSlots measures the real rail; rail buttons shrink on shorter screens). Build categories are wrapping chips, all visible. Panels start under the top bar wherever it ends.
- **Site view (data/site.ts):** the Site button flies out to a 3D view of every tower on your site; tap a tower to fly back into its side-on view. Drag pans, scroll or pinch zooms, Q / E turn the view.

## 5. World rules

| Rule | Value (tweakable in `src/data/balance.ts`) |
|---|---|
| Tile width | 2 m |
| Floor height | 4 m |
| Lot width | 80 tiles (160 m) |
| Room depth | 8 m, with a 2 m walkway in front |
| Max floors above ground | 20 (★1), 40 (★2), 60 (★3), 100 (★4), 120 (★5) |
| Basement levels | down to B5 in Milestone 1 |

- **Floors are continuous strips.** A floor can only grow sideways from its existing edge. Each tile must sit on a tile below (or the ground). Basement tiles are dug down from the level above, and digging costs extra.
- **Rooms sit on floors.** Building a room auto-builds the floor under it if that floor is supported. People walk along the walkway in front of rooms, so rooms never block walking.
- **Floor 0 is the street level.** People on foot enter at either end of the ground floor. Only **lobby** tiles can be built on floor 0 until ★2, when shops and cafés are also allowed there.

## 6. Time

- **1 in-game day takes 12 real minutes at 1×.** Speeds are pause, 1×, 2× and 4×.
- **Weeks have 7 days.** Offices close at weekends, while shops and restaurants get busier.
- **Offline catch-up:** each real hour away equals 1 in-game day, capped at 3 days. Catch-up is calculated in bulk (rent, sales, upkeep, tenants moving out or in) and shown in a "While you were away" report. Each shop, restaurant and attraction carries its usual day across: yesterday's customers stay as they were, and today's count (and a run business's till) is filled in up to the hour you return, so coming back mid-day doesn't look like a dead day.

## 7. People (deep simulation)

Each person is an individual record. They are only simulated as moving agents while they are in the building.

| Type | Comes from | Daily pattern |
|---|---|---|
| Office worker | street / car park / metro | arrives about 8:30, lunch 12:00–13:30 (eats in the tower if food is reachable), leaves about 17:30. Weekdays only. |
| Resident | home | ~60% commute out 7:30–8:30 and return 17:30–19:30. Evenings: restaurant or shop in the tower. Weekends: shopping trips. |
| Visitor | street / car park / metro | Shoppers and diners. How many come depends on the tower's **reputation**, its commercial offering and how easy it is to get in. |

**Trips** are planned as legs: walk, wait for a lift, ride, walk, enter the room. The route planner picks the cheapest path using live lift queue estimates, so people avoid congested lifts. They take stairs for 1–3 floors and escalators for short hops.

**Stress** builds up while waiting (after about 20 s), on long walks and in crowded cabins. It's shown as a colour tint (green → amber → red) and in the stress overlay. At the end of each trip, its quality feeds into the satisfaction of the person's home or workplace.

## 8. Transport

| Type | Width | Span | Notes |
|---|---|---|---|
| Stairs | 2 tiles | 1 floor | Free to run, slow, low capacity |
| Escalator | 3 tiles | 1 floor | High throughput, upkeep cost. Unlocked at ★2 |
| Standard lift | 2 tiles per car | up to 30 floors | 12 people. Up to 6 cars per bank; stops can be toggled per floor |
| Express lift | 2 tiles per car | unlimited | 24 people, fast. Stops only at lobby / sky lobby / transit floors. Unlocked at ★2 |
| Service lift | 2 tiles per car | up to 30 floors | Staff and cargo only. Milestone 2 |

- Lift **banks** share one dispatcher. Hall calls go to the car with the best estimated arrival time. Idle cars return to their home floor, which defaults to the lobby.
- **Sky lobbies** can be built on floors 15, 30, 45 and so on. They are transfer hubs between express and local lifts.
- **Double-deck cars** (★4, standard and express lifts; data DOUBLE_DECK in transport.ts): each car serves two floors at once, so it stops half as often and carries twice the people in the same shaft. The floors pair up from the bottom; the top floor gets a halt of its own when the count is odd.

### Arrivals

- **Street:** always available, at the ground-floor lobby ends.
- **Car park** (★2, basement, 10 tiles, 40 bays): workers, residents and visitors drive if there are free bays. Cars enter by a ramp.
- **Metro station** (★3, basement, 24 tiles): a train arrives every 15 in-game minutes and unloads a burst of people, which creates a surge. Draws many extra visitors.
- **Underground Concourse** (★3, basement, 8 tiles): a walkway to another tower on the site. A tower with no Metro Station or Car Park uses the other tower's through it (data/site.ts).
- **Later:** drone pads (rooftop and mid-tower), sky bridges to the twin tower.

## 9. Rooms (Milestone 1)

Full numbers are in `src/data/rooms.ts`.

| Room | Tiles | Unlock | People | Income |
|---|---|---|---|---|
| Lobby | 1 (paint) | ★1 | — | — |
| Office | 6 | ★1 | 6 workers | daily rent |
| Apartment | 8 | ★1 | 1–4 residents | daily rent |
| Café | 4 | ★1 | 8 seats | rent + sales share |
| Restaurant | 8 | ★2 | 16 seats | rent + sales share |
| Shop | 4 | ★2 | 10 customers | rent + sales share |
| Car park | 10 | ★2 | 40 bays | parking fees |
| Food court | 12 | ★3 | 30 seats | rent + sales share |
| Metro station | 24 | ★3 | — | ticket share |
| Sky lobby | 1 (paint) | ★3 | — | — |

**Rent tiers** (set per room): Low (×0.7 income, +15 satisfaction), Standard, High (×1.3, −10), Premium (×1.6, −25).

## 10. Satisfaction, tenants and reputation

Each room's **satisfaction** (0–100) is the sum of visible parts:

- **Commute:** how its people's recent trips went (wait time and stress)
- **Environment:** noise from neighbours (food and shops next to apartments), height and view, nearby amenities (food for offices, shops for residents)
- **Rent tier**, and **prestige** from the tower's star rank

If satisfaction stays below 30 for 3 days, the tenant gives notice and moves out. Vacant rooms lease up depending on desirability, reputation and rent tier. Shops and restaurants also need **customers**: if they're too quiet for 3 days, they close.

**Reputation** (0–100) is a slow moving average of visitor and tenant satisfaction. It drives visitor numbers and how fast vacant rooms lease up.

## 11. Economy

- Starting funds are $2,000,000. You pay construction costs up front (digging basements costs extra) plus **daily upkeep** for lifts per car, escalators and lobbies.
- Income is paid daily at midnight: rent, sales share, parking and tickets. The finance panel shows a 30-day chart and a breakdown.
- **Bankruptcy:** below −$500,000 for 7 days in a row means game over, with warnings on the way. Loans arrive in Milestone 2.

## 12. Star ranks

| Rank | Requirements | Unlocks |
|---|---|---|
| ★1 | start | lobby, office, apartment, café, stairs, standard lift |
| ★2 | level 5, population 200, 100 visitors a day, average satisfaction ≥ 50, a 2.5★ review | restaurant, shop, car park, escalator, express lift, 40 floors |
| ★3 | level 10, population 500, 600 visitors a day, 2+ food types, car park, average satisfaction ≥ 55, a 3★ review | food court, metro, sky lobby, 60 floors |
| ★4 | level 15, population 1,500, 1,500 visitors a day, metro, hotel, Security HQ, a 3.5★ review | hotel, venues, 100 floors |
| ★5 | level 20, population 3,000, 3,000 visitors a day, an event venue, utilities, a 4★ review | attractions, drone pads, twin tower |
| **Icon** | level 25, population 6,000, 6,000 visitors a day, 100+ floors, twin tower, the Sky Pavilion, a 4.5★ review | final rank |

Population targets were halved on 4 Dec 2026 after play-testing (a ★2 tower tops out around 500–700 people before its 40-floor limit bites); visitor targets went up instead, so drawing a crowd is the stretch goal. Visitors a day is the average of the last 3 days.

Population counts residents plus office workers (plus hotel guests from Milestone 2).

## 13. Modern quality of life

- Undo for the last build action; demolish refunds 50%
- Overlays: satisfaction, stress, traffic (where crowds gather), noise
- Advisor feed with tap-to-jump ("Offices on 12F unhappy: average lift wait 3m 10s")
- Inspector breakdowns for every room, person and lift bank
- Follow-cam on any person
- Graphics quality presets (phone defaults to low)

## 14. Saving

- **Local:** autosave to browser storage (IndexedDB) every 30 s and when the tab is hidden. Three save slots. Export and import as a file.
- **Cloud (Supabase):** play instantly as an anonymous guest. Link an email to keep saves across devices. Saves sync every 2 minutes and on manual save. The newest revision wins, and you're asked if both changed.
- **Save contents:** the tower layout, tenants, people records, finances, stats and the clock. People in mid-trip are not saved: on load, everyone is placed where their schedule says they'd be.

## 15. Art and audio

- **Sleek semi-realistic:** brushed metals, tinted glass, warm wood and stone, LED light strips. Bevelled edges catch the light. Image-based lighting, a sun-and-sky day/night cycle and bloom at night (desktop).
- **Built in Blender:** every room, vehicle, person and skyline building is generated by Python scripts in `blender/` and exported as `.glb`. Blender also renders the build-menu thumbnails.
- **Audio:** Milestone 2, with ambient city sound, lift chimes and crowd murmur that scales with traffic.

## 16. Milestones

| # | Focus | Contents |
|---|---|---|
| **M1** | Core loop | everything in sections 4–14 marked ★1–★3, phone + desktop, local + cloud saves |
| M2 | Hospitality & polish | hotel (check-in, housekeeping), service lifts, loans, audio, tutorial |
| M3 | Infrastructure | power, water, data and waste networks; plant rooms; blackouts; security, maintenance and medics; emergencies (fires, failures, incidents) |
| M4 | Destinations | event venues (sky arena, expo hall, observation deck), booked events calendar, promoter offers, attractions |
| M5 | Future transit | ropeless maglev cabins (sideways travel), drone pads, cargo tubes |
| M6 | Twin tower | second tower, sky bridges, shared services, Icon rank |

### Where things stand (3 Dec 2026)

- **M1: done.**
- **M2: done.** Hotels (check-in, housekeeping, a front desk), conference rooms and ballrooms with booked events, service lifts, simple bank loans, the getting-started goals, and audio.
- **M3: done.**
  - Power, water and data plant rooms, with plant floors.
  - Rubbish: a Bin Store, and a truck every morning.
  - Power cuts tied to how much power the tower uses, and a Backup Generator that keeps lifts running.
  - Security HQ (★3, needed for 4★), with guards patrolling.
  - Medical Bay, with medics for the "someone collapsed" emergency.
  - Lift wear, with servicing at night by the Maintenance Room's crew.
  - "Utility networks" are needed for 5★.
- **Also shipped along the way:**
  - Floors build themselves under new rooms.
  - A setting for what happens while you're away: keep running for up to X days (1 real hour = 1 game day), or pause.
  - Five more restaurants.
  - A "What's new" pop-up for open games when an update goes live.
- **M4: done.**
  - Observation Deck (tickets; more visitors the higher it is; lease or run it) and Sky Garden (free green space, a new amenity homes and offices value).
  - Expo Hall (trade fairs, careers fairs, fan expos, art fairs; visitors drift in and out all day) and Sky Arena (450 fans; doors open about two hours before the show).
  - Promoter offers on event cards (flat fee or a share of tickets), booking real shows.
  - ★5 asks for an Expo Hall or a Sky Arena.
- **Also: levels.** Every star tier has five levels; XP from tenants, profit, visitors, reviews and emergencies opens rooms level by level, and each star switches on new systems (see src/data/levels.ts).
- **M5: done.**
  - Maglev Lift: cabins circulate in a loop of two shafts (up one, across, down the other), up to 12 cabins in 4 tiles, 200 floors, no wear; empty cabins hold back to stay evenly spaced; a jammed cabin is passed by the others.
  - Drone Port: an air-taxi terminal with an open-air pad (nothing may be built above it). A share of visitors fly in to its floor and leave the same way; landing fees; adds to the tower's reach.
  - Cargo Hub (basement): Bin Stores hold twice as much; run businesses' stock 15% cheaper.
  - ★5 levels 21–23 open them; levels 24–25 come with M6.
- **M6: done.**
  - Twin tower: from ★5 level 24, the Floor tool laying floor at least 6 tiles from a floor's existing floor (floor 1 up) starts a second tower; the ground floor stays one shared podium. Rooms built over the open air carry the twin up; placing rooms never starts one, so towers aren't split by accident. Each floor's strip keeps one gap (src/sim/floors.ts).
  - People walk between the towers only on the ground floor or across a Sky Bridge painted over the whole gap on a floor; route planning, amenity times (per tower on split floors) and replanning all respect the gap. Plant rooms serve both towers' floors (shared services).
  - Sky Pavilion (level 25): a landmark crown with open sky above; a run-or-lease venue that draws visitors, more the higher it is.
  - Icon (★6) asks for level 25, 6,000 people, 6,000 visitors a day, 100+ floors, 20 twin floors joined by a sky bridge, and the Sky Pavilion (targets as changed on 4 Dec 2026).
- **Seasons & life round (picked 3 Dec 2026):** M7 Seasons, M8 Outdoors, M9 Pets, M10 Kids. Unlocks go into the existing levels (★1–★4) so star timing doesn't change.
- **M7: done.**
  - Seasons: spring → summer → autumn → winter, 30 game days each (a year is 120 days); a new tower starts in spring. Season and weather sit by the clock; the Season panel has a 3-day forecast. All numbers in src/data/seasons.ts.
  - Demand swings from day one: summer tourists (more visitors, hotel bookings, attractions), winter holiday shopping (retail) and parties, spring weddings, autumn conferences and careers fairs.
  - Weather every day, from the season's odds (sunny, cloudy, rain, storm, heatwave, snow). From ★2 it brings trouble: rain and snow cut visitors, storms ground air taxis, heatwaves and snow raise power use (bigger bills; shortages and power cuts at ★3), snow makes commuters late, and each season tilts which emergencies come (spring/winter burst pipes, summer power cuts and fires, winter collapses). Weather and seasonal event cards (water in the basement, heatwave, storm warning, snow on the pavement, a lobby tree, spring clean, tour buses, back to work).
  - Season goals from ★2: three per season picked to suit the tower (visitors, profit, leases, happiness, nobody moving out, no power cut, hotel nights, weddings, booked events, shoppers, sightseers); targets from the tower's recent numbers; cash and XP when the season ends.
  - Festivals from ★3: Blossom Festival, Summer Nights, Harvest Market, Winter Lights, offered about day 8 of the season; hosting brings crowds, extra customers for the season's places and lights along the lobby.
  - Looks and sound: blossom, green, autumn and bare trees; grey skies, rain, lightning, falling and lying snow (ground and roofs); rain and thunder in the ambience.
- **M8: done.**
  - Six open-air rooms (`outdoor: true` in rooms.ts), none of which can have anything built above them:
    - Street plaza, on the ground floor beside the tower where there's open sky (new floor rule `plaza`, allowed from ★1): Pocket Park (free green space, level 2) and Market Stalls (groceries and shops, level 4).
    - Terraces, on any roof or setback (floor rule `roof`): Terrace Café (coffee and food, level 7) and Terrace Garden (free green space, level 9).
    - Rooftop rooms (also `roof`): Rooftop Pool (counts as a gym, level 13) and Open-Air Cinema (evenings, nightlife, level 15).
  - The season sets how busy they are from day one: spring ×1.1, summer ×1.5, autumn ×0.85, winter ×0.5 (customers, and the visitors they draw).
  - From ★2 the weather matters too: sunny ×1.15, cloudy ×0.9, rain ×0.35, heatwave ×0.75 (the pool ×1.8), snow ×0.4. Storms shut every outdoor place for the day; rain and snow also cancel the open-air film, and snow packs up the market. The pool is shut all winter.
  - Shut days cost no wages (staff stay home), and a leased place isn't judged on a shut day; on a quiet day its tenant expects fewer customers. A place shut for the season doesn't count as an amenity.
  - Festivals favour them: Blossom Festival the parks and gardens, Summer Nights the pool and cinema, Harvest Market and Winter Lights the market.
  - Two event cards: Caught in the rain (rainy days) and Sunrise yoga (spring and summer offer).
  - Looks: no roof slab, parapet, end cladding or far-zoom glass over them; no shutter when closed; the lobby keeps its doors next to the plaza; park and garden trees blossom, turn and go bare with the seasons.
  - Fix: staff (and office workers) still on their way out from the night before when their shift starts now come in once they're out, instead of missing the whole day.
- **Play-test fixes (4 Dec 2026), shipped before M9:**
  - Offline catch-up carries each venue's usual day across (yesterday's customers, today's share up to the return hour, a run business's till), so shops no longer show 0 customers after time away.
  - Star targets: population halved, visitors raised (table in §12).
  - Visitors: a live "in the tower now" count in the top bar and Finance, the busiest moment each day, and a visitors-per-day chart with the next star's target. Each day the city's mood (data VISITOR_DAYS in balance.ts) sends more or fewer: an ordinary day drifts ±15%, a busy day (12%: a big match, a cruise ship in…) ×1.35, a quiet day (12%: a transport strike…) ×0.7, on top of weekends ×1.4, season, weather, festivals and press. Fixed per day from the tower's seed.
  - Roof deck: rooftop rooms (floor rule `roof`) and the lifts or stairs that reach them may use the level just above the floor limit, so a tower built up to its limit still has a roof to build on.
  - Land: buy the plot next door on either side (Build → Lobbies → Land), 10 tiles (20 m) a plot, up to 4 a side; $40k for the first, ×1.35 for each after. Land bought on the left has x below 0 (tile grids cover all buyable land). Build mode marks your land's edges and the plots for sale.
- **Time well spent, critics and lobbies (4 Dec 2026), shipped before M9:**
  - Every trip is timed against a fair one (data "Time well spent" in balance.ts): lift waits over 8 game minutes and travel over a fair time (by trip kind and floors climbed) cost happiness, quick trips earn a little. Homes and offices show two lines, Lift waits and Travel time. A visitor's trip score feeds reputation; a shop whose customers had long trips sells less (spend 70–100%) and its tenant sees "Customers arrive fed up".
  - Critics: each paper sends the same named critic with their own weights, favourite venues, patience, price sense and voice (data CRITICS in reviews.ts): city columnist, food critic, business columnist, bargain hunter, family blogger, design columnist. Articles give concrete detail: arrival time, weekday, weather and season, what they had at each stop and what it cost, staff names, exact lift waits and crowding, trips that took too long, the highest floor, and a fact each critic always mentions (average wait, total spent, dishes tried…). The Press tab lists the critics and their last score.
  - Lobby: four looks for the whole lobby (Standard, Modern ★2, Luxe ★3, Future ★4; sky lobbies follow) with growing bonuses to tenant happiness, visitors, rents and critics' first impression, and five features: concierge (visitors look 30% further, +5 trip score), robot cleaners (lobbies get dirty 60% slower), media wall (+6% visitors, ad money per visitor), destination dispatch (lobby boarding twice as fast; when a car can't take everyone, it takes people bound for nearby floors) and moving walkways (60% faster on lobby floors). Data in lobby.ts; tap the ground-floor lobby (or Build → Lobbies) to upgrade.
- **M9 Pets (4 Dec 2026):** a Pet-Friendly Certificate instead of free-for-all pets. Data in pets.ts, logic in sim/pets.ts, UI in PetsView.tsx (a Pets panel from ★2, and a "Pet floor" section on floors and homes).
  - Certificate: apply (fee), the inspector visits 2 days later and checks the tier's list. Bronze ($2k, 2 pet floors): somewhere for dogs to go, a Pet Shop or Vet, cleaners, ≤3 complaints a week. Silver ($6k, 5 floors): 2 places for dogs, Pet Shop and Vet, ≤2 complaints, pet-floor homes average 55+. Gold ($15k, 12 floors): 3 places incl. a Dog Run, Pet Shop, Vet and Groomer, in-house cleaners, ≤1 complaint, average 65+, ★3. Re-inspection every 14 days (a warning 2 days before); failing drops a tier and the newest pet floors over the limit lose their status (their pets are rehomed: −15 happiness for a week).
  - Pet floors: households there keep a pet by tenant type (families 55% … students 25%; 60% dogs). Owners pay +15% "Pet rent" and get +6 "Pets welcome"; empty homes lease 30% faster. Dislike by tenant type (retirees 0.8, law 0.6, wealthy 0.5, corporate 0.4 …): −10 × dislike on a pet floor, −4 × dislike next door, and they're less likely to move onto one.
  - Mess: per hour, 0.7 a dog (×3 with no relief spot within a 160 s trip) and 0.25 a cat, in each pet floor's corridor; each cleaner on shift clears 8 an hour shared across the pet floors. Above 25 it costs happiness on that floor; at 50 it brings a complaint (one per floor per 12 h). Unhappy pet-haters next to dogs complain about barking (15% a night).
  - Dogs are walked morning and evening to a Pet Relief Room or Dog Run (new amenity "Somewhere to walk the dog"); with none in reach, an accident adds mess. Pet owners also visit the Pet Shop, Vet and Groomer (amenity "Pet shop or vet"). Dogs are drawn beside their walkers (corridors, lift queues and cars), on the turf, and at home with cats.
  - New rooms: Pet Relief Room (★2 L6, 2 tiles, run by the tower), Dog Run (★2 L6, 8 tiles, outdoor, plaza or roof: new floor rule "open"), Pet Shop (L7), Vet Clinic (L9), Pet Groomer (★3 L12). Critics mention the certificate, and mess if there were several complaints.
- **Venue round (4 Dec 2026), shipped after M9:** parking fees, tenant brands with vendor levels, food quality and a food guide, and variety. Data in parking.ts, brands.ts and guide.ts (all in src/data); logic in sim/parking.ts, sim/brands.ts and sim/guide.ts; UI in VenueView.tsx.
  - Parking fee: one hourly rate for every car park (tap a Car Park), $0–12 in 50¢ steps, fair $2. Drivers pay on the way out, capped at 5 hours a stay (new income line "Parking"; car parks no longer have a flat spend). Visitors who drive = 1.25 ÷ (1 + 0.25 × (fee ÷ fair)²) of the fair-fee number: free parking brings 25% more drivers and a bigger "easy to get to" boost, and dear parking puts drivers off (70% take the metro if there is one, 35% walk, the rest stay away). Tenants in a tower with a car park see a "Parking" line: +3 if it's free, −8 per fair fee above fair (at most −15), scaled by how many of them drive.
  - Brands: a tenant brings its own name and sign (an original name list per kind; no real brands). A fascia sign over each shop and restaurant shows the name in the tenant's colours and lettering, with its spoons. Venues you run get a house brand you can rename (24 characters at most). Old saves get brands on load.
  - Vendor levels (food / retail): 1 Quick & cheap / Discount (rent ×0.75, draw ×0.9, quality 48, easy-going), 2 Neighbourhood favourite / High street (the baseline, quality 62), 3 Acclaimed / Premium (rent ×1.35, draw ×1.2, quality 76, expects ★3, 1.4× fussy), 4 Star chef / Luxury flagship (rent ×1.85, draw ×1.5, quality 88, expects ★4, 1.8× fussy, leaves after 2 unhappy days). Who moves in is rolled from odds by star rank, tilted by reputation, the unit's rent level and the kind (fine dining is always level 3+); an empty unit's inspector shows the odds. Level-4 tenants are named after their chef or founder half the time. Posh tenants below their star rank are unhappy ("Expects a ★4 tower").
  - Food quality (0–100, every café, restaurant and bar): a leased place starts from its level (±6 for the chef's flair); a place you run starts at 38, +11 per staff skill point above 1 and +4 for a support role, minus customers turned away. Both gain +3 per upgrade, lose points for dirt (×fussiness) and fed-up customers, and take event effects. Quality makes customers pick a place more often (×0.75 at 0, ×1.25 at 100).
  - The Brass Spoon Guide 🥄 (made up, from ★2): about every 6–10 days an inspector visits one food place (as an event card: let it be, a $300 deep clean for +3, or a dessert gamble for +5 or −8). It needs 72 for one spoon, 84 for two and 93 for three, ±4 luck. A visit wins at most one spoon, and a place loses one if it scores more than 3 under what keeps it. Each spoon: +35% visitors drawn, +20% customers' pick, +20% rent, +12% fair prices at a place you run, +10% expected trade, +4 tenant pride, +2 reputation and 40 XP when won. The Press tab lists spooned places and recent verdicts; critics mention spoons. New card: a celebrated chef wants an empty food unit (★3; 30% off rent for 30 days, full rent and a chance they walk, or no), and the food scare can now cost quality and a spoon.
  - Variety: the number of different food and shop kinds counts. Goal 3 food + 2 shop kinds, +2 per star; homes and offices get −2…+6 ("Choice of food and shops"); shops and restaurants lose 3 per same-kind rival (at most −9) and gain up to +4 for a good mix; visitors +1.5% per kind (at most +30%) and up to +6 trip score; a second café draws ×0.8, a third ×0.64.
  - New rooms: Dim Sum House (★3, L11), Thai Kitchen (★2, L10), Taqueria (★1, L4), Dessert Parlour (★2, L7), Sports Store (★3, L14), Toy Store (★2, L8), Jewellery (★4, L18), Beauty Store (★2, L8), Department Store (★4, L19, 16 tiles).
- **Building depth (4 Dec 2026), shipped after the venue round:** the tower is 8 m deep and a lift car needs about a third of that (data DEPTH in transport.ts, helpers in sim/depth.ts).
  - Lift banks stand their cars in rows front to back, up to 3 deep, then widen by a shaft: car i is in shaft ⌊i ÷ rows⌋, row i mod rows. A 6-car bank 3 deep takes 2 shafts (8 m) instead of 6 (24 m). The inspector's Depth control sets 1, 2 or 3 deep (free; any floor a wider bank needs is paid for). New banks are set as deep as the rows behind them are free; banks from older saves stay 1 deep until changed.
  - Lifts behind lifts: a lift built on top of another goes in the first free row behind it (the build preview says "goes in behind the Lift"), and the lift in front can then only grow sideways. Lifts clash only when their rows overlap; maglevs and stairs fill the whole depth. One shaft is drawn per spot, in the front lift's colour, and its landing doors open when any car in that shaft (front or behind) arrives. A tap selects the front lift; the inspector lists the lifts sharing the shaft with a Show link.
  - Escalators run in the front atrium, over the walkway in front of the shopfronts (a 1.6 m deep model with no floor or back wall; riders at z 1 m). Rooms can be built behind them and they can be built in front of rooms; lifts and stairs still clash with them, and they still stack with each other and with stairs. A tap near the moving stairs selects the escalator, above or below them the room behind. Stairs are unchanged.
- **M10 Kids (4 Dec 2026), shipped after building depth:** data in data/kids.ts, logic in sim/kids.ts and people.ts (planKid, the 'school', 'camp' and 'back' events).
  - Who the kids are: in a Family home everyone after the two parents is a school-age kid (families of 3–5, so 1–3 kids). Nothing new is saved: old saves get kids on load, and kids stop commuting and driving from their first planned day. Little ones still go to Daycare as before (one parent drops them off). Kids are drawn at 0.6 scale everywhere: walking, in lift queues and cars, on stairs and inside rooms (at the kids' spots of the Tower School, Kids' Club and Playground; dashing between them on the playground).
  - The school run, on school days (weekdays outside the summer holidays): kids set off around 07:30 and a parent who works outside the tower leaves with them (the second parent first; the first does the daycare drop). With a Tower School within 300 s of route time and a seat free (counting kids already on their way), they go there and stay until it closes (leaving 3–30 min before 15:30); otherwise, or if it's full, they walk out to a school in town and come back around 15:40. Their trips count toward the home's trip times, so slow lifts at the school run cost families happiness.
  - After school: if every grown-up in the home commutes, the kids go to a Kids' Club in reach (from the Tower School, or straight from the street when back from town) and stay until shortly before it closes at 18:30. 35% go out to play after school (16:00–18:15).
  - Summer holidays (all of summer, only when seasons are on): the Tower School shuts (no customers expected, so its tenant doesn't mind; staff of a school you run stay home), kids stay home, working families send them to the Kids' Club day camp from about 08:15, and kids go out to play up to twice a day (75% / 50%; weekends 60% / 35%). Play = a Playground or the Arcade within 180 s.
  - Family happiness (bonus lines, not wants, so who moves in is unchanged): Tower School nearby +6 (scaled by seats ÷ kids within reach, with a "full" label), Kids' Club after school (or holiday camp) +4 for all-commuter families, somewhere for the kids to play +3, and in the summer holidays with nowhere to play −6 ("Bored kids"). The inspector says where a home's kids go on school days, after school and in the holidays; the kids' places explain themselves (the Tower School shows seats against kids within reach).
  - New rooms (group "Kids"; Daycare joins it): Playground (★1 L5, 8 tiles, outdoor on the plaza or a roof, free and run by the tower, for the tower's kids only, 12 at a time, 08:00–20:00), Kids' Club (★2 L9, 6 tiles, 14 places, weekdays 08:00–18:30, leased or run with club leaders), Tower School (★3 L13, 12 tiles, 30 seats, weekdays 07:00–15:30, shut in the summer holidays, leased or run with teachers; a full team registers the whole morning rush). The Arcade also counts as play.
  - Event cards: Back to school (autumn: pay for a walking bus, a sign-up sheet, or no), A birthday party (at a kids' place: charge a fee, host it free for goodwill, or no) and Chalk everywhere (summer: leave the lobby drawings, a chalkboard wall, or scrub it off). The family days-out critic likes toy stores.
- **Sign-in release (4 Dec 2026), shipped after M10:** a first screen with two choices on a new device, "Start a new tower" or "Load my towers" (email → sign in → pick one of your cloud towers; no empty tower is made first and no "two different saves" pop-up). Signing in sends an email with a link, and with a 6-digit code once the project's templates carry {{ .Token }} (editing templates needs custom SMTP). The code is typed into the game (signInWithOtp + verifyOtp) and works whichever device the email is read on; the link signs in the device it's opened on and comes back to the game only if the game's address is on Supabase's Redirect URLs list. Opening the link on the first screen goes straight to picking a tower; mid-game it says "Signed in as …" and syncs; a tab still waiting for the code carries on by itself once the link signs in another tab; an expired link says so (a notice mid-game, and in Load my towers). Menu's cloud section uses the same email step and lists towers that are only in the cloud. Loading an unknown email on the first screen doesn't create an account. For other players to get the email at all, the project needs custom SMTP (Supabase's own mailer only reaches the project's team).
- **Tutorial coach (4 Dec 2026, resumes the progression round's paused stage):** data in data/tutorial.ts, logic in sim/tutorial.ts, screen in ui/CoachView.tsx, the outline, ribbon and confetti in render/coachfx.ts.
  - Point at it: a gold ring on the exact button to press next (Build, then the right tab, then the card; Finances or More → Finances; the speed buttons; your stars; the ✓ on touch screens) and a pulsing gold outline on the tower where to build. A one-line tip sits beside the ring (beside the panel when the target is inside one). A room or lift dropped anywhere on the outline snaps onto it (a tap on the lift outline gives its whole span). Each new outline is brought into the clear part of the screen once.
  - The steps (unchanged from the goal list, now 8 "steps"): lobby, office, lift, first tenant, a home, a café, a day in profit, see what ★2 needs. Where the outlines go: a 14-tile lobby in the middle of the lot; the office above it, leaving the middle two tiles for the lift; the lift beside the first office on lobby tiles; the home and café on the floors the lift reaches, next to what's there. Players who build elsewhere get outlines worked out from what they built.
  - A player's first tower (no `goalsDone` yet) always gets the coach, and Skip appears once the lobby, office and lift are done; later towers choose on the welcome screen or Menu → New, and can skip at once. On a new tower the clock waits until the floors are connected (day 1, nobody moved in yet).
  - Grand opening when every step is done: straight away between 09:00 and 18:00, otherwise at 10:00 the next morning (the ribbon stands in the lobby meanwhile). A pop-up asks the player to cut the ribbon: the halves fall, confetti flies from the posts, the city sends $15,000 and 24 first-day visitors come in over 1.5 game hours (if nowhere is open yet they wait, trying every 10 minutes for up to a day). Skipping skips the opening; starting the coach again on a tower that had its opening never gives a second one; towers that had finished the old goal list get none.
  - Tips for later (TIPS in data/tutorial.ts): one short tip the first time each of 10 things turns up (a lift queue of 10, an unhappy tenant below 35, a day in the red after day 1, somewhere dirtier than 55, an emergency under way, rubbish piling up, season goals, pets allowed, a floor running short, a mystery shopper), pointing at where to deal with it, with Show me / Got it / No more tips. Once per player, at least 25 s apart, never while building or while the opening crowd arrives. On for new players; off for players who had been through the old goal list (Menu switch, and "Show every tip again").
- **Building over outdoor rooms, and more land (5 Dec 2026):** numbers in data/clearance.ts; rules in sim/world.ts (planFloors, skyBlock, skyOver, spans); trusses and columns in render/tower.ts; land markings in render/lotfx.ts.
  - Clearance: outdoor rooms (terraces, pool, open-air cinema, plaza, park, playground, dog run) keep 3 empty floors above them; floor can be built from the 4th floor up, and an outdoor room can go under floor that's already high enough. The Drone Port and Sky Pavilion still need open sky all the way up (FULL_SKY).
  - The first floor over that open air needs a structure, and that stretch costs more per tile: resting on two buildings (floor on the level below just outside both ends, i.e. between twin towers) is a deep steel truss at $1,000 a tile; held from one side is a truss on thick columns standing in the outdoor space (one front and back at the outer end, then every 4 tiles at the back) at $1,500 a tile. Floors above stand on it as usual. Two buildings only exist from ★5 (twin towers); before that every floor is one piece, so it's always heavy support at the tower's edges (the plaza beside the tower, a terrace on a setback).
  - Floor under a held-up floor can't be trimmed ("The supports of a floor above stand on it"). Undo refunds the held-up price. A room that hangs past the outdoor room's edge needs floors underneath down to the ground, which would roof the room in: "Floors under it would roof in the Pocket Park". The build hint says how a floor is held up.
  - Not done: a courtyard in the middle of a floor (rooms on both sides at the low floors) below ★5: it needs holes in floors that routing, lifts and fire would all have to understand.
  - Land: plots per side 4 → 10 (up to 560 m; prices still climb 1.35× per plot). Your land always shows: a faint warm tint fading towards the back, a painted line and a bollard at each edge, and a "For sale" board with the price on each plot next door that can be bought (it replaces the build-mode "For sale" label; the dashed edge lines in build mode stay).
  - Explored here, then built in the next round (the site plan, below).
- **The site plan (5 Dec 2026), shipped after clearance:** numbers in data/site.ts; placement maths in sim/site.ts; the shared state in sim/world.ts (host, annex, the accessors); drawing in render/renderer.ts (siteRoot, the site camera and the flight) and render/sitefx.ts (ground, props, city, labels, link beams, the outline); controls in ui/SiteView.tsx.
  - 3D placement, 2D building: every tower is still built side-on. The Site button flies the camera out to an orbiting 3D view of the whole site; tap a tower (or its row in the site panel) to fly back in. Q / E (or the ⟲ ⟳ buttons) turn the site view a quarter; it flattens as you zoom in.
  - Towers: up to 4 (Tower 2 at ★3 for $400k of land, Tower 3 at ★4 for $900k, Tower 4 at ★5 for $2M). Add a tower in the site view: the outline starts on free ground facing your first tower, drag it or tap where it goes, Turn it a quarter, buy. Each tower's land is its lot plus 14 m behind and 6 m in front; land keeps 6 m apart and stays within 700 m of your first tower. Buying plots next door is blocked where it would run into another tower's land (the land card says so, and no "For sale" board shows).
  - Shared: one bank balance, star rating, XP and level, season, loan and message list (the first tower holds them; the others' accessors point to it). One clock: each step runs the other towers first, then the first. Midnight: the loan, XP (the day's profit and visitors from every tower), bankruptcy and the stars run once, at the first tower; event cards and the promotion review happen there too. Stars count every tower (population added up, a checklist room in any tower, satisfaction averaged over every tenant, utilities by the worst tower).
  - Per tower: tenants, people, reputation, happiness, Finances, crises, cleaning, the undo. Messages from another tower start with its name and tapping one goes there.
  - Sky Link (★3, level 11, $25k, $40/day, 2 tiles, upper floors): picks a tower to go to (the nearest at first; tap it to change). Nobody walks across: that tower's shops, cafés, gyms and green space (its own, not through its own links) count as in reach for this tower's homes, offices and hotel rooms, with the walk to the link, LINK_S (10 s) and the distance at 4 m/s added. In the site view each link shows as a glassy beam. Twin-tower Sky Bridges are unchanged.
  - The ground: paving all round, a lawn over the site (radius 700 m) with clumps of park trees, each tower's land paved, street trees, lamps and benches beside each tower (never on another tower's land), and the city in rings beyond the site's edge. Side-on, the ground stops at the front of the tower you're in (the soil cut shows), and towers, trees and city in front of it are left out.
  - Saves: the first tower's save holds the others (annex: id, place, data). Old saves load as a site of one tower. Being away catches every tower up.
- **Connections & depth round (picked 8 Dec 2026):** six releases, each pushed when tested.
  1. Lift fix, ground link, concourse, double-deck lifts.
  2. Unique upgrades for every room kind.
  3. Structure & ageing.
  4. Neighbours & anchors.
  5. City economy & permits.
- **Release 1: towers joined (8 Dec 2026).** Numbers in data/site.ts and data/transport.ts (DOUBLE_DECK); logic in sim/site.ts (groundSeconds, concourseSeconds, sharedVia), sim/units.ts (refreshAmenities), sim/people.ts (arrivals and exits through a concourse) and sim/lifts.ts (halts); tests in sim/connections.test.ts.
  - The lift fix: making a lift or shaft longer (setSpan) builds any floor the new span needs and charges for it (the inspector says what it cost). Loading a save repairs any shaft that reaches unbuilt floors, free (repairShafts).
  - The ground link: every two towers on the site are joined across the lawn from the start.
    - The other tower's shops, cafés, gyms and green space count as in reach for this tower's people, from the ground floor.
    - The walk adds GROUND_S (25 s) plus the distance at walking pace. Rain makes it ×1.6, storm ×2.5, snow ×2 and heat ×1.3 (WEATHER_MUL); amenities refresh hourly, so a storm cuts reach that day.
    - Nobody actually walks across. The site view draws a 4 m paved path between the towers' front pavements.
  - Underground Concourse (★3 level 11, $40k, $60/day, 8 tiles, basement only, needs a second tower; Core group):
    - It points at the nearest tower (tap it to change) and crosses in CONCOURSE_S (8 s) plus the distance at 6 m/s, whatever the weather.
    - Like a Sky Link, it adds that tower's amenities.
    - If this tower has no reachable Metro Station (or no Car Park with a free bay) and the tower it goes to has one, then:
      - commuters, residents and visitors who'd come by train or car arrive and leave through the concourse;
      - drivers park in that tower's car park and pay its fee to that tower;
      - visitor access gains 60% (SHARED_ACCESS) of what the station or car park would give.
    - The site view marks it with amber dashes over the walkway. The model is a tiled hall with a moving walkway, a tunnel mouth and a TOWER LINK sign.
  - Double-deck cars (★4, standard and express lifts, $12k a car to convert, +$12 a day upkeep a car; half back on the way back):
    - The bank stops at halts (bottom, bottom+2 …; the last halt covers the top floor). Each car's lower deck serves the halt and its upper deck the floor above.
    - Calls, car calls and assignments are by halt. Riders board from either floor and get off at their own; capacity doubles.
    - Drawn as two cabins per car, with riders on their deck. The inspector has a Decks switch.
    - The Depth section explains that a shaft fits 3 cars one behind another, so more cars widen the bank, and suggests double-deck instead.
- **Release 2: every kind of room has its own upgrades (8 Dec 2026).** Data in data/upgrades.ts (SHARED, plus BY_KIND with ids `kind.name`); sums in sim/upgrades.ts (installed, bonus, capacity, mul); install rules in sim/units.ts; what they look like in render/upgradefx.ts; tests in sim/upgrades.test.ts.
  - The numbers: 92 kinds have 2–3 upgrades of their own (lobbies, sky lobbies and Sky Bridges have none): 196 own, 207 counting the 11 shared ones, which stay. Free parks the tower runs no longer get tills and décor. A few open at a star rank (`star`).
  - Big jobs:
    - homes, offices and leased shops need to be empty;
    - a business you run must be closed;
    - a hotel room must have no guests;
    - a function room must have no event that day;
    - any other room the tower runs (plant, staff, transit, links, parks) takes them any time.
  - Effects (shares unless noted). Each one is wired where the number is worked out:
    - rent: as before (a leased shop's tenant also pays a `price` upgrade as rent);
    - sat: tenants, as before; now also customers of a business you run (runSat), hotel guests (hotel.appeal) and event organisers (functions.appeal);
    - speed: as before for run businesses; now also cleaners and housekeepers based in that Janitor's Room or Linen Room (cleaning rate), maintenance crews (lift service time), crews sent from a staff room to an emergency (work time), and Front Desk check-in;
    - price: run-business prices, a hotel room's nightly rate, a function room's fee, Metro tickets, air-taxi fares;
    - quality: points of food quality (an upgrade with no `quality` that improves prices or happiness still adds GUIDE.UPGRADE);
    - draw: drawOf(room); a Metro Station, Car Park or Drone Port's visitor access;
    - cap: capacity(room), used everywhere a room's capacity was read (venue doors, choosing a venue, school seats, car park bays, hotel parties, function guests, critics); hotel parties and function crowds also grow by the share; air-taxi seats;
    - output: plant supply, Backup Generator cars, Bin Store bags, Cargo Hub stock saving (at most 50%);
    - reach: amenity route time ÷ (1 + reach) for that room; link crossing time ÷ (1 + reach);
    - weather: an outdoor room wins back that share of a poor day's or season's loss (seasons.outdoorMul `cover`);
    - safety: a Security HQ cuts trouble and thefts that much more (at most 60%);
    - upkeep below 0 saves money.
  - Looks, drawn as instanced props over the room model:
    - plants by the front corners;
    - warm pendant lights;
    - a screen or framed art on the back wall;
    - a neon strip;
    - an equipment rack;
    - a fabric canopy on poles;
    - a fountain.
    They're hidden at far zoom.
  - UI: the Upgrades section lists "Only for a [kind]" first, then "General". Effects are worded for the room (nightly rate, event fees, cleaners based here, bays, supply, crossing quicker …). The note under the list says when big jobs can go in.
- **Release 3: structure & ageing (8 Dec 2026).** Numbers in data/structure.ts (STRUCTURE, AGEING); logic in sim/structure.ts; UI in ui/StructureView.tsx; tests in sim/structure.test.ts. Each tower (World) has its own frame.
  - Outrigger Truss (`outrigger`, ★2 at level 6, 4 tiles, $15k, $5/day, floor 1 and up):
    - The frame rises SPAN (25) floors above the street or the highest truss at or below a floor. Homes, offices, hotel rooms and function rooms past that lose 0.6 a floor (at most 12): "The floor sways".
    - Its floor is a plant floor: Substations, Water Tanks & Pumps and Comms Rooms there supply +25% (plus the truss's `output` upgrades) and reach 5 floors further each way (utilities.supplyOf / reachOf).
    - Upgrades: Service ducting (+15% on the plant floor), Anti-rust coating (−$2/day).
  - Wind Damper (`windDamper`, ★4 at level 16, 6 tiles, $120k, $40/day):
    - A tower whose top room is above floor 60 needs one within TOP_BAND (15) floors of the top; `output` upgrades stretch the band (Active damping +60%, Sway sensors +25%).
    - Without one, those people above 60 lose SAT (10) × the day's wind (clear 0.3 … storm 1.6; 0.5 with seasons off). In a storm (weather trouble on), lifts reaching above 60 run at 60% (emergencies.update via structure.liftWind).
  - Wear (`Room.wear`, 0–100, saved):
    - Ages at the end of each day, before customer counts roll over: home 0.3, office 0.35, venue 0.45, hotel 0.5, function 0.4, plant 0.35 a day, plus 0.004 per customer; empty or closed units ×0.3. Steel, staff rooms, lobbies, transit, parks and links don't wear. Away time ages rooms too (by yesterday's customers).
    - From 35 ("A bit tired") people lose up to 14 at 100 (tenants, leased venues, run businesses, hotel guests, organisers); 70+ is "Worn out" and the advisor says so when the count grows. Worn plant rooms and generators supply up to 30% less.
    - Refurbish (Condition section, from wear 10): cost × 0.4 × wear/100 (at least $200), instant; wear back to 0, upgrades kept, and "Just refurbished" +4 for 7 days.
  - Old saves get `structGrace` (10 days) before swaying counts; rooms start at 0 wear. Offline upkeep now includes upgrade upkeep.
  - UI: the Condition view (Views) colours rooms by wear, marks swaying floors with a purple band and lists trusses, swaying floors, the damper and the refurbishing bill. Truss and damper panels say what they hold up. Daily advisor notes for swaying floors and a missing damper.
  - Models: rooms_structure.py (`outrigger`: yellow X-braced truss with gusset plates, risers and a safety rail; `wind_damper`: a gold steel ball on cables with hydraulic dampers, a railing and a monitoring desk).
- **Release 4: neighbours & anchors (8 Dec 2026).** Numbers in data/neighbours.ts; logic in sim/neighbours.ts (cached on stateVersion); UI in ui/NeighbourView.tsx; festoon lights in render/upgradefx.ts; tests in sim/neighbours.test.ts. "Trading" = leased, or run and not closed, and reachable. "Same floor" = same tower on a split floor (World.amenityKey).
  - Food halls: food venues on one floor with gaps of at most 3 tiles form a run; with 3+ trading it's a food hall. Each trading member's venue-choice weight × (1 + 0.08 per other trading member, at most +30%), and each adds 0.3 draw to the tower's visitors. Festoon lights hang along the hall's front.
  - Anchors (Supermarket, Department Store, Cinema, Food Court): shops, services and leisure venues on the anchor's floor get +25% weight, up to 2 floors away +12.5%; the best anchor counts.
  - Empty units: lease chance × (1 + 1.5 × the pull they'd get) (economy.hourly).
  - Happiness: offices +4 "Coffee on this floor" (Café, Bakery, Bubble Tea, Terrace Café trading on it); homes +3 "Corner shop on this floor" (Convenience Store); homes −3 "Cooking smells next door" when a food venue other than the coffee kinds touches them.
  - UI: a Neighbours section on venue panels (food hall size and pull, the anchor nearby, how much sooner an empty unit leases; an anchor explains what it does).
- **Release 5: city economy & planning permission (8 Dec 2026).** Numbers in data/city.ts; logic in sim/city.ts; UI in ui/CityView.tsx; tests in sim/city.test.ts. New star features `economy` and `planning` (★3).
  - Booms and slumps: worked out day by day from the site's seed (nothing saved; every tower on a site shares one city). 30-day chapters, each 30% boom, 30% slump, else steady; a spell starts 8–16 days in and lasts 8–12; none before day 20.
    - Boom: office rent ×1.15, home rent ×1.07 (a "City boom" line in fair rent), lease chance ×1.6 (homes, offices, shops; offline too), visitors ×1.12 (visitors.todayMul, with a reason line in Finance). Slump: ×0.85, ×0.94, ×0.5, ×0.88.
    - The Metro Ledger's business column (top of the Press panel) shows today's spell and the next one within 5 days. Notes: the warning 5 days ahead (with a tip), the start (headline and effects), the end.
  - Planning permission: above 40 floors (FREE_FLOORS) World.levelAllowed says "Above 40 floors needs planning permission (Rank → Planning)". Permits raise the limit to 70, 110, then any height (the star limit still applies); fees $25k, $75k, $200k; the first needs any one public benefit, the second any two, the third all three:
    - a public plaza: 12 tiles of Pocket Park, Playground or Dog Run at street level;
    - affordable homes: max(4, 15% of homes) at Low rent;
    - a transit upgrade: a Metro Station with any upgrade, or a Drone Port.
    Granted on the spot when met; kept for good. Not in sandbox. Old saves get permitsFor(their floors). ★6's 100 floors needs permit 2.
  - UI: the Rank panel's Planning permission section (current limit, the three benefits with progress bars, Apply).
- **Round finished.**
- **Hotfix: visitors with two towers (9 Dec 2026).** After adding a second tower, the first got no visitors. people.spawnVisitors cached the draw once a game minute in one module-level variable shared by every tower; the other towers step first, so the first tower reused theirs (zero for a new, empty tower). Now there's one cache per World (a WeakMap), and the same for visitors.inTowerNow. Test in sim/site.test.ts.
- **Hotfix: other towers' emergency cards (9 Dec 2026).** Each tower has its own emergencies (by design), but the game only showed, paused for and answered the first tower's card, so a crisis in another tower sat at "Waiting for your decision" for ever. Now `World.cardTower` is whichever tower's card is up: the game pauses for it, the card shows with the tower's name, and choose/dismiss/peek act on that tower. Only one card at a time across the site (emergencies and event cards don't start while another tower's card is up). Test in sim/site.test.ts.
- **Send help by hand (9 Dec 2026: your own staff plus paid call-outs).** The user found they couldn't send anyone to a worn lift or a dirty room: lifts were only serviced from 1am to 5am, cleaners chose their own jobs, and only an emergency's card asked who to send. Numbers in data/liftService.ts (ENGINEER_FEE $400, ENGINEER_DRIVE_MIN 20–35, MANUAL_FROM 5%) and data/cleaning.ts (NOW_FROM 5, CALL_OUT_FEE $120, CALL_OUT_MIN 10–20). UI in ui/ServiceView.tsx and ui/CleaningView.tsx.
  - Lift panel, Condition: each car has a row with its state and a **Service** button, which opens two choices:
    - **Send your crew**: free. The nearest Maintenance Room whose crew has nothing on comes now, at any hour.
    - **Call a lift engineer**: $400, paid when you call. They drive over (20–35 min), so no Maintenance Room is needed. If the job can't go ahead before they start (the car jams or is removed), the fee is refunded.
    - Either way, the car is marked `due`: it takes no new calls (LiftBank.eta treats it as unavailable), drops off its riders, then is held at its landing while they work. A note says when it's done.
    - A car under 5% worn isn't offered a service. A crew called away to an emergency drops the job.
    - If you're away, a paid engineer's job counts as done (resync).
  - Cleanliness (room panels, and now the floor panel for a lobby):
    - **Clean now**: the nearest cleaner on shift (in-house or contract, not housekeepers) drops their job and goes there.
    - **Call a cleaner**: shown instead when nobody's on shift. $120; a cleaner from a cleaning firm walks in after 10–20 min, cleans that one place, and leaves.
    - Call-out cleaners (`Person.callout`) aren't saved, and their job is claimed while they travel, so nobody doubles up.
  - **Send help**: an emergency you're waiting out, by choice or because the game chose for you, can have help sent later.
    - The stuck car's row, the room's emergency callout and the emergency chip ("tap to send help") all bring its card back up. The card offers the crews you can send at the same prices as before, plus **Keep waiting**, which changes nothing.
    - Under the hood: emergencies.helpChoices and reopen, with `PendingEvent.again`.
  - Tests in sim/liftService.test.ts and sim/cleaning.test.ts.
- **Racing round (approved 9 Dec 2026: three stages after the repair fix, each pushed when tested).** Picked: a TV-style race panel; a Stable Block by the tower; racehorses; you pick a tactic, then watch; one horse, up to three later; it pays back with prize money and sales, race-day fans, sponsors, and trophies and reputation. It's something you work at with no guaranteed success, not a score you reach.
  - The loop: buy a horse at auction → train it on a weekly plan → race it with a tactic → score league points → move up or down each season → it ages; retire or sell it → buy the next.
  - Horses: Speed, Stamina and Nerve (0–100). Each has a hidden ceiling. The scout's report gives a range ("Speed could reach 60–85"), which narrows as the horse races, so buying is a gamble. Racing also shows its best distance (sprint, mile, long) and the ground it likes (firm, good, soft). Fitness and tiredness change day to day. A horse ages one year each game year (120 days): it's at its best at 4–5, slows from 6, and retires by 8. Names are made up.
  - Auction: every few days a few horses come up for sale, priced by what they've shown so far and their age. The price runs from about $20k for a Division 5 type to $1M or more for the best prospects.
  - Training: a weekly plan with one session a day: Rest, Canter (light), Gallops (speed), Long work (stamina) or Schooling (nerve and the starting stalls).
    - Hard work gains faster but builds tiredness, and a tired horse on hard work can get hurt: out for 1–6 weeks, with a vet bill.
    - Gains slow down as a stat nears its ceiling.
    - Your trainer runs the plan, also while you're away. You hire one from a few, each with a speciality and a quirk.
  - Stable Block: a ground-level outdoor room beside a tower (like the Dog Run), with stalls for up to 3 horses. Its own upgrades help training: a horse walker means less tiredness, an equine pool builds stamina without the injury risk, all-weather gallops let horses train in any weather, and a vet box speeds recovery.
  - Races:
    - A race runs every 3 days in the league season. The race card comes out 3 days ahead: the distance, the ground (from the weather forecast; rain makes it soft) and 8 runners with their recent form and how they like to run.
    - Your trainer gives a read ("the favourite", "an outside chance"). You pick a tactic: lead from the front, sit just behind, or hold back for a late run.
    - The pace matters: a field full of front-runners goes off fast, which suits a late run.
    - Each runner's speed in each stretch is its stats × how well the distance and ground suit it × fitness, less tiredness, plus luck. The best horse wins often, but not always.
    - Each race has an entry fee, and the first 4 win prize money.
  - Leagues:
    - Five divisions of 10 stables: yours and made-up rivals, each with a name and racing colours.
    - Each game season is one league season of 10 races. Places score points; the top 2 go up and the bottom 2 go down.
    - Higher divisions mean bigger prizes, higher entry fees and stronger rivals. Winter ends with the Skyline Cup for Division 1.
    - A second stall opens at Division 3 and a third at Division 1.
  - Payback:
    - prize money and sales;
    - race days bring fans to the tower's bars, restaurants and shops, more the higher the division, and a win brings a celebration the next day;
    - sponsors (made-up companies) pay weekly from Division 3, more if you finish in the top half;
    - a trophy cabinet in the lobby, reputation, and race reports in The Daily Skyline.
  - Opens at ★3, as a new star feature, `racing`.
  - Stages:
    1. Stables, horses and racing: the auction, training, Division 5 races and the race view.
    2. Leagues and careers: five divisions, moving up and down, the Cup, more horses, ageing, retiring and selling, and the stable's upgrades.
    3. What it gives the tower: fans, sponsors, trophies, reputation and race reports.
- **Racing stage 1: horses and racing (9 Dec 2026).** Numbers in data/racing.ts; logic in sim/racing.ts; UI in ui/RacingView.tsx (Racing panel, Stable Block section, the race view); tests in sim/racing.test.ts. Star feature `racing` (★3). Site-wide: `World.racing` points at the first tower's state, which is saved there; racing.hourly runs from the first tower's hourly tick, and racing.catchUp from offline.catchUp.
  - Stable Block (`stableBlock`): ★3, $60k, $80/day, 10 tiles, street plaza, tower-run. It has 3 stalls; you may own 1 horse for now (MAX_HORSES). Its own upgrades come in stage 2 (it's skipped in the upgrade-catalogue test). Model: blender/tower_assets/rooms_racing.py.
  - Horses: Speed, Stamina and Nerve, with hidden ceilings and the scout's ranges (±18, narrowing by 3 a race to ±3). A hidden best distance and ground: shown after 2 races at the best distance (or 4 in all), and after one race on firm or soft. Fitness and tiredness run 0–100. A horse ages a year every 120 days; young horses learn faster (AGE_GAIN).
  - Auction: 3 horses every 5 days, aged 2–4. Each stat now is 26–46, plus room to grow of 6–44 (skewed low). The price is 60 × value^1.6 × 0.85–1.2, where value is 60% now and 40% the scout's guess. Selling gets 85% of the value (60% if injured).
  - Training: one session a day from a 7-day plan (Rest, Canter, Gallops, Long work, Schooling, with ready-made plans). Gains scale with room to grow (full at 12+), age, tiredness, the trainer and luck.
    - An injury from hard work has a 12% × (tiredness/100)² chance. It lasts 7–42 days, with a $1.5k–$6k vet bill.
    - A race adds 25 tiredness; the race-day morning is easy.
    - Bills each day: $40 care per horse, plus the trainer's wage.
    - Trainers: the head groom (free, ×0.85 gains), Moira Quill (Gallops +35%, hard work tires more), Tobias Wren (Long work +35%, Schooling −25%), Priya Okafor (half the injury risk, better rest, −5% gains) and Dex Halloran (+2% on race day, $170/day).
  - Races:
    - 10 a season, on days 3, 6 … 30 at 3pm at Skyline Park. The card is out as soon as the previous race is over.
    - The distance is a 1000 m sprint, a 1600 m mile or a 2400 m long race. The ground comes from that day's weather (rain, storm or snow: soft; clear or heat: firm). Each card has 8 runners.
    - Enter with a tactic (front, stalk or late). The trainer gives a read on your chances, made from abilities before luck.
    - The simulation runs 12 stretches. Speed = 15.2 + 0.026 × ability, where ability is the stats weighted for the distance × fit × fitness × tiredness × race-day bonus. Luck: day form ±1.4%, stretches ±0.8%. Low nerve risks a slow start, and late runners risk getting stuck in traffic. Pace: each front-runner over 2 costs front-runners 0.5% of their late speed and gives late runners the same.
    - Calibrated so a horse 10 points better than an 8-runner field wins about 40%, and one 15 points better about 56%. Margins are realistic: in an even field the top three are 1–3 lengths apart.
    - The same race always runs the same way, seeded from the site.
  - League: Division 5 with 10 stables (you and 9 of 12 made-up rivals). Points for 1st to 8th are 10, 8, 6, 5, 4, 3, 2, 1. The first four share the purse: 60%, 20%, 12% and 8%. The Division 5 purse is $9k, with a $400 entry fee. Rivals' horses start at 34–50 and gain 0.08 a day. The season ends with a note of your final place, and a new table starts. Moving up and down comes in stage 2.
  - The race view: a TV-style broadcast in a modal, with the game paused.
    - A side-on track whose camera follows the leader and pulls back to keep the field in shot. Horses and jockeys are drawn in their silks, and yours is marked.
    - A running-order strip, commentary (the start, slow starters, leader changes, halfway, traffic, the home straight, the winner by a margin), Skip, and a results table with racing margins (head, ½ L … a distance).
    - About 24 s whatever the distance. With reduced motion it opens on the result. "Watch again" is in Results.
- **Racing stage 2: leagues and careers (9 Dec 2026).** Same files.
  - Up and down: at a season's end, the top 2 go up a division and the bottom 2 go down. Division 5 can't go down; Division 1 can't go up. A stable that never ran isn't promoted.
    - The new division draws new rivals from its band (RIVAL), with its own purse and entry fee.
    - The note at the season's end says promoted or relegated. The table marks the zones with ▲/▼ and a coloured place number.
  - Horses you may own: 1, 1, 2, 2, 3 for Divisions 5 … 1 (MAX_HORSES), and 3 stalls per Stable Block. Relegated stables keep their horses but can't buy more. One runner per stable per race.
  - The Skyline Cup: Division 1's last race of winter, for 3× the purse. It's recorded in `cups`, and shown in "Your stable's record" with retired horses.
  - Ageing: a year per 120 days. From 6 a horse loses 0.03 from each stat a day, 0.06 at 7 (rounded to 0.01, or the loss would round away). At 8 it retires: a riding school pays 25% of its value, and it joins the record. The horse card says "at its peak" or "past its best".
  - The Stable Block's own upgrades (new effects `tiring`, `injury`, `heal`, `allWeather` in data/upgrades.ts; the best over your Stable Blocks counts, racing.stableBonus):
    - horse walker ($12k): hard work tires 20% less;
    - all-weather gallops ($28k, big): hard work goes ahead in storms and snow;
    - vet box and pool ($22k, big): injuries −30%, healing 30% sooner.
    Without the gallops, storms and snow (NO_HARD_WORK_IN, seasons on) turn hard sessions into a canter.
- **Racing stage 3: what it gives the tower (9 Dec 2026).** Same files, plus render/tower.ts (the cabinet), sim/people.ts and sim/visitors.ts (fans), and ui/PressView.tsx (the column). Models: blender/tower_assets/lobby_trophies.py.
  - Fans: racing.visitorMul multiplies every tower's visitors.
    - A race day when you have a runner (entered, or it has run) adds +30/22/15/10/6% for Divisions 1 … 5 (FANS.RACE_DAY).
    - The day after a win, the party adds +25/18/12/8/5% (FANS.WIN_PARTY), doubled after the Cup or a title. A title's party is on the new season's first day.
    - Finance's "today" reasons list both.
  - Sponsors: from Division 3, a made-up company signs on at each season's start. It pays $400/$800/$1,500 a day in Divisions 3/2/1, plus $12k/$30k/$60k for a top-half finish. Income goes to 'Racing'; the table section shows the deal.
  - Titles: finishing first in a division season goes in `titles`. Titles and Cup wins are the trophies (racing.trophies).
  - The trophy cabinet: in the first tower's ground lobby, near the right-hand end and clear of the media wall, against the back wall. A cup stands on its shelves for each trophy, up to 9.
  - Reputation for every tower on the site: a win +1, a title +3, the Cup +4, promotion +2, relegation −2.
  - The Daily Skyline's racing column (Press panel, under the Metro Ledger's): the latest 3 reports (wins with the margin and tactic, the Cup, titles, promotion, the drop). The last 8 are kept.
- **Racing round finished.**
- **Fix: the Stable Block in the Build menu (18 Dec 2026).** The user couldn't build stables: the Build menu lists rooms from data/rooms.ts ROOM_ORDER, and `stableBlock` wasn't in it (the browser checks had placed it from code). It's now in ROOM_ORDER (Leisure, under Racing) and on the level ladder at level 11 (★3), so the level-up screen names it. A new test in sim/progress.test.ts checks every room kind is in ROOM_ORDER exactly once, so a new room can't go missing from the menu again.
- **Fix: people spread themselves across the lifts (9 Dec 2026).** The user found that a crowd stuck to the lift it first picked, even with another one free, because people planned their whole trip once, when they set off. Numbers in data/balance.ts (RETHINK_FIRST_S 0.6, RETHINK_S 2, SWITCH_MIN_S 1.5, SWITCH_SHARE 0.25, SWITCH_MAX 2, RETHINK_PER_STEP 40); logic in sim/people.ts (rethink), sim/lifts.ts (LiftBank.waitFor) and sim/routing.ts (search's `stay`); tests in sim/liftChoice.test.ts.
  - Someone queuing for a lift looks again shortly after joining the queue, then every couple of sim seconds, spread out so a crowd doesn't move at once, and with at most 40 looks in one sim step.
  - Their own wait: the car on its way if they'll fit in it, otherwise half a gap between cars plus a round trip for every carful ahead of them.
  - They re-plan the trip from where they stand, using that wait for this lift and the usual estimates for the others and the stairs. If another way beats staying by at least 1.5 s and 25% of their wait, they walk over.
  - At most 2 switches a trip, and none once their car is under 1.5 s away. Time already waited still counts in the trip's wait.
  - Measured on a crowded 14-floor office morning with three lifts: the average wait per trip fell from 17.5 to 15.9 s, and the lifts' waits evened out (31/28/26 s against 31/32/35). The gain is far bigger when one lift is packed and another is free.
