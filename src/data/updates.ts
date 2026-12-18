/**
 * WHAT'S NEW — the notes players see when the game updates.
 *
 * Newest first. Every update pushed to the live site adds an entry at the TOP with the next `id`
 * (ids only ever go up). Players with the game open get a pop-up with the new entries and an
 * "Update now" button; players who open the game later see the entries they haven't seen yet, once.
 *
 * Keep each item to one short sentence, written for players.
 */

export interface Update {
  /** 1, 2, 3 … one more than the entry below it. */
  id: number;
  /** Shown under the title, e.g. "3 Dec 2026". */
  date: string;
  title: string;
  items: string[];
}

export const UPDATES: Update[] = [
  {
    id: 48,
    date: '18 Dec 2026',
    title: 'Fixed: you can build the Stable Block',
    items: [
      'The Stable Block was missing from the Build menu, so racing couldn\'t start. It\'s now under Build → Leisure → Racing, from ★3.',
      'Put it on the street beside your tower (it\'s 20 m wide and needs open sky), then open the Racing panel to buy your first horse.',
    ],
  },
  {
    id: 47,
    date: '9 Dec 2026',
    title: 'Fixed: crowds now spread across your lifts',
    items: [
      'People waiting for a lift now keep an eye on the others. If another lift (or the stairs) would get them there clearly sooner, they walk over instead of waiting in the one long queue.',
      'They go by their own place in the queue, so nobody leaves a lift that\'s about to arrive, and nobody switches back and forth.',
      'Busy towers with more than one lift should see shorter, more even waits.',
    ],
  },
  {
    id: 46,
    date: '9 Dec 2026',
    title: 'Racing pays off for your towers',
    items: [
      'Race days with a runner bring fans to all your towers: more visitors for your shops, cafés and bars, more the higher your division. A win brings a party the next day.',
      'From Division 3, a sponsor backs your stable each season: money every day, and a bonus for a top-half finish.',
      'Win your division or the Skyline Cup and the trophy goes on show in a cabinet in your first tower\'s lobby.',
      'Wins, titles and promotion lift every tower\'s reputation; relegation costs a little.',
      'The Daily Skyline now has a racing column in the Press panel, covering your wins, titles and promotions (and the bad seasons too).',
    ],
  },
  {
    id: 45,
    date: '9 Dec 2026',
    title: 'Racing: climb the divisions',
    items: [
      'Racing seasons now count: finish in the top two and your stable goes up a division, finish in the bottom two and it goes down. Higher divisions race for bigger purses against better horses.',
      'Own more horses as you climb: two from Division 3, three in Division 1, so you can rest one while another races.',
      'Division 1 ends each winter with the Skyline Cup, for three times the usual purse.',
      'Horses age: they peak at about 4 or 5, slow down from 6 and retire at 8. Retired horses and cups won stay in your stable\'s record.',
      'The Stable Block has its own upgrades: a horse walker (hard work tires less), all-weather gallops (train through storms and snow, which otherwise rule out hard work) and a vet box with a pool (fewer injuries, quicker healing).',
    ],
  },
  {
    id: 44,
    date: '9 Dec 2026',
    title: 'Racing: buy, train and race a racehorse',
    items: [
      'From ★3, build a Stable Block on the street beside your tower (Build → Leisure → Racing) and open the new Racing panel.',
      'Buy a horse at the auction. You see what it can do now. How good it could become is only the scout\'s guess, so a bargain can turn out a star and a dear one a dud.',
      'Train it with a weekly plan: Gallops for Speed, Long work for Stamina, Schooling for Nerve, and rest days. Hard work tires a horse, and a tired horse can get hurt. Hire a trainer for their speciality.',
      'Race at Skyline Park every 3 days. Check the distance, the ground (rain makes it soft) and the rivals, pick a tactic, then watch the race. The first four win prize money and points in the Division 5 table.',
      'Nothing\'s certain: the best horse wins often, not always. Moving up the divisions comes with the next racing update.',
    ],
  },
  {
    id: 43,
    date: '9 Dec 2026',
    title: 'Fixed: emergencies in your other towers',
    items: [
      'Fixed a bug where an emergency in your second (or third, or fourth) tower, like a stuck lift, said "Waiting for your decision" but never showed you the card, so there was nothing you could do.',
      'Its card now comes up like any other, marked with the tower\'s name, and the game pauses until you decide.',
      'If you have one stuck like that in a saved game, its card shows as soon as you play.',
    ],
  },
  {
    id: 42,
    date: '9 Dec 2026',
    title: 'Send someone yourself: lift services, cleaners and help',
    items: [
      'Each car in a lift\'s panel now has a Service button. Send your maintenance crew for free at any hour, or call a lift engineer ($400) if you don\'t have a Maintenance Room. The car finishes its trips, then it\'s out of use while they work.',
      'A dirty room or lobby has a Clean now button: the nearest cleaner on shift drops what they\'re doing and goes there first. If nobody\'s on shift, Call a cleaner ($120) brings someone from a cleaning firm for that one job.',
      'Chose to wait out an emergency, like a stuck lift? You can change your mind. Tap Send help on the stuck car, on the room, or on the emergency\'s chip at the bottom of the screen to bring its card back and send someone.',
    ],
  },
  {
    id: 41,
    date: '9 Dec 2026',
    title: 'Fixed: no visitors after adding a second tower',
    items: [
      'Fixed a bug where your first tower got no visitors at all once you added a second tower. Its shops, cafés and attractions were left with no customers.',
      'Each tower now draws its own visitors from its own open venues. A new, empty tower no longer takes the first tower\'s visitors away.',
      'Saved games are fixed too: visitors come back as soon as you play.',
    ],
  },
  {
    id: 40,
    date: '8 Dec 2026',
    title: 'Booms, slumps and planning permission',
    items: [
      'From ★3 the city\'s economy rises and falls. In a boom office rents rise 15%, home rents 7%, tenants sign faster and more visitors come. A slump does the opposite. Each lasts about 8–12 days.',
      'The Metro Ledger\'s business column (Press panel) warns you about 5 days before a boom or slump starts, so you can fill empty units before a slump or get units ready for a boom.',
      'Planning permission: from ★3, building above 40 floors needs a permit (Rank panel). The first needs a public plaza, affordable homes or a transit upgrade. The second, up to 110 floors, needs any two. The third, any height, needs all three.',
      'A public plaza is 12 tiles of park, playground or dog run on the street. Affordable homes are at least 4 homes, and 15% of all of them, let at Low rent. A transit upgrade is a Metro Station with an upgrade, or a Drone Port.',
      'Saved towers keep every floor they have: they get the permits their height needs.',
    ],
  },
  {
    id: 39,
    date: '8 Dec 2026',
    title: 'Neighbours matter: food halls and anchor stores',
    items: [
      'Food halls: three or more cafés, restaurants or bars side by side on a floor (with gaps of up to 3 tiles) make a food hall. Each one gets more custom, up to 30% more, and the hall draws visitors in from the street. You\'ll see festoon lights strung across it.',
      'Anchor stores: a Supermarket, Department Store, Cinema or Food Court lifts the shops, services and leisure places on its floor (+25% custom) and up to 2 floors away (+13%).',
      'Shopkeepers notice: an empty unit that would join a food hall or sit by an anchor leases sooner.',
      'Offices like a café, bakery or bubble tea on their own floor, and homes like a corner shop on theirs. Homes right next door to a restaurant put up with the cooking smells.',
      'A shop\'s or restaurant\'s panel now has a Neighbours section saying what\'s helping it.',
    ],
  },
  {
    id: 38,
    date: '8 Dec 2026',
    title: 'Tall towers need holding up, and rooms wear out',
    items: [
      'Outrigger Truss (★2, Build → Utilities): giant steel trusses that hold the frame steady. Floors more than 25 above the street, or above the last truss, now sway, and the people there grumble. Build one every 25 floors or so.',
      'A truss\'s floor is a plant floor: Substations, Water Tanks & Pumps and Comms Rooms on it supply a quarter more and reach 5 floors further.',
      'Wind Damper (★4): a huge steel ball hung near the top. A tower over 60 floors needs one within 15 floors of its top, or the floors above 60 sway in the wind. Storms are worst, and the lifts up there slow down too.',
      'Rooms wear out with age and use: busy places faster, empty ones slower. Once a room looks tired its people are less happy, and worn plant rooms supply less. Tap a room and press Refurbish to make it like new; its people are pleased for a week.',
      'New Condition view (Views): rooms coloured from like new to worn out, swaying floors in purple, and a summary of your trusses, damper and refurbishing bill.',
      'Saved towers get 10 days before swaying starts to count, and every room starts like new.',
    ],
  },
  {
    id: 37,
    date: '8 Dec 2026',
    title: 'Every kind of room has its own upgrades',
    items: [
      'Every kind of room now has 2–3 upgrades of its own, over 200 in all. A Café gets an espresso machine, a Car Park gets car stackers, a Substation a bigger transformer, the Rooftop Pool gets heating, a Sky Link a moving walkway. Tap a room and open Upgrades: its own come first, then the general ones.',
      'Hotel rooms, function rooms, plant rooms, staff rooms, transit, parks and the links between towers can be upgraded for the first time. Rooms the tower runs itself take big jobs any time.',
      'Upgrades do new things. They improve food quality (the Brass Spoon inspector notices) and hold more people. They pull in more visitors, supply more power, water or data, and keep more lift cars going in a power cut. They make a park count as nearer, win back custom on bad-weather days outdoors, help cleaners and crews work faster, and cut trouble.',
      'You can see many of them in the room: potted plants, warm pendant lights, wall screens, framed art, neon, equipment racks, canopies and fountains.',
      'A few top-end upgrades open at ★3 or ★4.',
    ],
  },
  {
    id: 36,
    date: '8 Dec 2026',
    title: 'Towers joined at ground level, the Underground Concourse, double-deck lifts',
    items: [
      'Extending a lift or shaft up past your top floor now builds the floor it needs, and charges for it, so nothing floats or overlaps. Saved towers with a lift reaching unbuilt floors get those floors free when they load.',
      'Towers on your site are joined across the lawn from the start, with a paved path between their front doors. Each one\'s shops, cafés, gyms and green space count as in reach for the other, with the walk added. The walk takes longer in rain, storms, snow and heat.',
      'Underground Concourse (★3, a basement room): a walkway under the lawn to another tower. It\'s quicker than the lawn in any weather. If this tower has no Metro Station or Car Park and the other tower does, people come by train or car through the concourse. Drivers pay the other tower for parking.',
      'Double-deck lift cars (★4): pick Double-deck in a lift\'s panel. Each car serves two floors at once (Ground and 1F, 2F and 3F, and so on up). It makes half the stops and carries twice the people in the same shaft. A shaft fits 3 cars one behind another; the lift panel now explains this.',
    ],
  },
  {
    id: 35,
    date: '5 Dec 2026',
    title: 'Everything fits on your screen',
    items: [
      'Build menu: every category now shows at once as small chips, two or three rows of them, so none are cut off. The "open for rent" switch and the how-to tip scroll with the list, so you see more rooms.',
      'The tool rail never runs off the bottom of the screen. Inspect, Build, Demolish, Views and Site always show; Finances, Cleaning, Rank, Press, Pets, Advisor and Undo fill whatever room is left, and the rest wait under More. Ctrl+Z still undoes.',
      'Phones held sideways get the side rail and a slim one-line top bar, with panels opening full height beside the rail. Held upright, nothing changes.',
      'Panels, the inspector and the site panel now start just under the top bar on every screen, and on narrow screens opening a panel closes the inspector instead of covering it.',
    ],
  },
  {
    id: 34,
    date: '5 Dec 2026',
    title: 'Your site: more than one tower',
    items: [
      'New Site button: the camera flies out to your whole site in 3D, with a lawn and park trees between towers and the city all round. Tap a tower to fly back in and build it side-on, as before.',
      'Add a tower from the site view (Tower 2 at ★3, then ★4 and ★5, up to 4 towers): drag its outline anywhere on the lawn, turn it a quarter at a time, and buy the land.',
      'Your towers share one bank balance, star rating and level. Stars count every tower: people are added up, and a room the checklist asks for can be in any of them. Each tower keeps its own tenants, reputation and Finances.',
      'Sky Link (★3): a room that joins a tower to another one. Nobody walks across, but the other tower\'s shops, cafés, gyms and green space count as in reach, with the crossing time added (further apart counts for less). Tap it to pick which tower it goes to.',
    ],
  },
  {
    id: 33,
    date: '5 Dec 2026',
    title: 'Build over your terraces, and more land',
    items: [
      'Outdoor rooms no longer block the sky forever. Keep the 3 floors above a terrace, pool, park or playground empty, and you can build over it from the 4th floor up.',
      'A floor that reaches out over one stands on a heavy steel truss and columns. Between twin towers it can rest on both towers instead. Either way that stretch of floor costs more to build.',
      'The Drone Port and the Sky Pavilion still need open sky all the way up.',
      'Your land now shows all the time: a soft line at each edge, and a "For sale" board with the price on the plot next door. There are 10 plots for sale on each side now (up to 560 m of land).',
    ],
  },
  {
    id: 32,
    date: '4 Dec 2026',
    title: 'The tutorial coach and your grand opening',
    items: [
      'New players get a coach: a glowing ring shows what to press next, and a gold outline on the tower shows where to build. Drop a room anywhere on the outline and it snaps into place.',
      'Eight first steps, from your lobby to your first day in profit. On your first tower the lobby, office and lift come first, then you can skip. The clock waits until your floors are connected.',
      'Finish the steps for your tower\'s grand opening: cut the ribbon, enjoy the confetti, and the city sends a $15,000 gift and a crowd of first-day visitors.',
      'After that, one short tip the first time something new turns up: a queue at the lift, a dirty lobby, an emergency, your first season goals and more. Switch them on or off in the Menu.',
    ],
  },
  {
    id: 31,
    date: '4 Dec 2026',
    title: 'Load your towers on a new device',
    items: [
      'A new first screen on a new device: start a new tower, or load your towers. Type your email, then sign in from the email we send (a link to open, or a code to type in) and pick a tower to carry on with.',
      'Menu → Cloud saves uses the same sign-in, and lists towers that are saved in the cloud but not on this device yet.',
      'An expired sign-in link now tells you so, instead of leaving you guessing.',
    ],
  },
  {
    id: 30,
    date: '4 Dec 2026',
    title: 'Kids',
    items: [
      'Families now have kids (everyone after the two parents), drawn kid-sized wherever they go. On school days they set off around 07:30 with a parent and head to a school in town, or to your new Tower School (★3) if there\'s one in reach with a seat free. Slow lifts at the school run cost families happiness.',
      'Kids\' Club (★2): kids whose parents both work outside the tower go there after school until a parent is home, and to its day camp in the summer holidays.',
      'Playground (★1): free, outdoors on the plaza or a roof. Kids play there (or at the Arcade) after school, at weekends and all summer. Families like having one nearby, and in the summer holidays kids with nowhere to play get bored.',
      'Summer is the school holidays: the Tower School shuts and the kids are home all day.',
      'Three new event cards: a walking bus, a birthday party and chalk drawings all over the lobby.',
    ],
  },
  {
    id: 29,
    date: '4 Dec 2026',
    title: 'The tower has depth',
    items: [
      'Lift cars now stand one behind another, up to 3 deep, before a bank gets any wider: a 6-car bank takes a third of the width it used to. Tap a lift and choose 1, 2 or 3 deep under Depth.',
      'Lifts can stand behind lifts: build a new lift on top of one that has room behind it (an express behind a local, say) and it goes in the row behind. The inspector shows which lifts share the shaft.',
      'Escalators now run in front of the shopfronts, so a shop, café or office can sit right behind one. Tap the moving stairs to select an escalator, or above or below them for the room behind.',
      'Lift banks you built before stay side by side until you change their depth.',
    ],
  },
  {
    id: 28,
    date: '4 Dec 2026',
    title: 'Brands, food quality and parking fees',
    items: [
      'Every shop and restaurant now has its own name and sign: the tenant brings their brand when they move in. Rename the places you run yourself.',
      'Tenants come in four levels, from Quick & cheap to Star chef (or Discount to Luxury flagship). Posher ones pay more rent and draw more visitors, but expect a higher star rank, cleaner floors and quicker lifts. Tap an empty unit to see who might move in.',
      'Food quality: every café, restaurant and bar has a score out of 100. Better food brings more customers. For places you run, skilled staff raise it.',
      'The Brass Spoon Guide (from ★2): an anonymous inspector eats at one of your places every week or so and awards up to three spoons. Spoons bring visitors from across the city, more customers and higher rent. See them in the Press tab.',
      'Set your own parking fee: tap a Car Park. Drivers pay by the hour on the way out. Cheap parking draws more visitors; a high fee earns more per car but puts some drivers off.',
      'Variety pays: more kinds of food and shops make visitors and tenants happier, and a third café nobody needs draws fewer customers.',
      'Nine new places: Dim Sum House, Thai Kitchen, Taqueria, Dessert Parlour, Sports Store, Toy Store, Jewellery, Beauty Store and a Department Store.',
    ],
  },
  {
    id: 27,
    date: '4 Dec 2026',
    title: 'Pets: get your tower certified',
    items: [
      'A Pet-Friendly Certificate (from ★2): open the new Pets panel, apply, and the city\'s inspector checks your tower two days later. Bronze, Silver and Gold each need more: places for dogs to go, a pet shop or vet, cleaners, few complaints and happy pet floors.',
      'Pet floors: each tier lets you choose more floors (Bronze 2, Silver 5, Gold 12). Households there may keep a dog or a cat, pay 15% pet rent and are happier, and empty homes fill faster.',
      'Not everyone likes pets: retirees, law firms and wealthy households lose happiness on a pet floor (and a little next door), and may complain about the barking. Mess in the corridors brings complaints too, so keep cleaners on shift.',
      'New rooms: Pet Relief Room and Dog Run (dogs are walked there morning and evening, and you can see them trotting along), Pet Shop, Vet Clinic and Pet Groomer.',
      'The inspector comes back every two weeks: fail and you drop a tier, and pet floors over the new limit have to rehome their pets.',
    ],
  },
  {
    id: 26,
    date: '4 Dec 2026',
    title: 'Time well spent, critics with character, grand lobbies',
    items: [
      'Every minute counts: tenants now notice how long they wait for lifts and how long their trips take. Homes and offices show separate Lift waits and Travel time lines, slow visits hurt your reputation, and shops whose customers had a long trip sell less.',
      'Meet the critics: each paper sends its own critic with their own taste. The food critic heads for your restaurants, the business columnist times every lift, the bargain hunter checks every price. Reviews now say what they ate, what it cost, who served them and how long they waited. See them all in the Press tab.',
      'Upgrade your lobby: tap the ground-floor lobby (or Build → Lobbies) for Modern, Luxe and Future looks that make tenants happier, draw visitors and raise rents.',
      'Lobby features: a concierge desk, robot cleaners, a media wall, destination-dispatch lift kiosks and moving walkways, each with a real job to do.',
    ],
  },
  {
    id: 25,
    date: '4 Dec 2026',
    title: 'Room to grow, crowds to draw',
    items: [
      'Star targets rebalanced: half the population (★3 now needs 500 people), but more visitors a day (★3 now wants 600). Drawing a crowd is the new challenge.',
      'Visitors come and go: the top bar shows how many are in your tower right now. Finances shows the busiest moment of the day, a two-week chart and why today is busy or quiet (weekends, weather, a big match in town, a transport strike…).',
      'Buy more land: get the plot next door on either side (Build → Lobbies → Land) for a street plaza, wider floors or a twin tower later.',
      'Rooftop rooms (terraces, pool, cinema) can now go on the roof even when your tower is at its floor limit.',
    ],
  },
  {
    id: 24,
    date: '4 Dec 2026',
    title: 'Shops after time away',
    items: [
      'Fixed: after the game ran in the background or was closed, most shops showed 0 customers and their tenants grew unhappy. Each shop now keeps its usual day while you\'re away, so its customer count and satisfaction carry on where they were.',
      'A business you run keeps filling its till for the hours you missed. Nothing is paid twice.',
    ],
  },
  {
    id: 23,
    date: '3 Dec 2026',
    title: 'Outdoors',
    items: [
      'Build out in the open: a Pocket Park or Market Stalls on the street beside your tower (★1), a Terrace Café or Terrace Garden on any roof or setback (★2), and a Rooftop Pool or Open-Air Cinema up top (★3). Look for the Outdoors headings in Build.',
      'They follow the seasons: packed in summer, quiet in winter. From ★2 storms shut them for the day, rain cancels the open-air film, and the pool closes all winter.',
      'Parks and terrace gardens count as green space for the homes and offices nearby, and their trees change with the seasons.',
      'Fixed: staff of a business you run who were stuck in a long lift queue overnight no longer miss the whole next day.',
    ],
  },
  {
    id: 22,
    date: '3 Dec 2026',
    title: 'Seasons',
    items: [
      'The year now turns: spring, summer, autumn and winter, 30 days each. Tap the season by the clock for the forecast and what each season brings.',
      'Summer brings tourists, winter holiday shoppers, spring weddings and autumn conferences.',
      'From ★2 the weather bites: rain and snow keep visitors away, storms ground air taxis, and heatwaves push power use up. Each season also sets three goals that pay cash and XP.',
      'From ★3 the city invites your tower to a festival every season, with crowds and lights along the lobby.',
    ],
  },
  {
    id: 21,
    date: '3 Dec 2026',
    title: 'Twin tower',
    items: [
      'At level 24 (★5) you can raise a twin tower: pick Empty Floor (Build → Lobbies) and lay floor at least 6 tiles from your tower, on floor 1 or higher. The hint says "starts a twin tower" before you build.',
      'The towers share the ground floor. Paint a Sky Bridge across the gap on any floor to let people walk between them; give each tower its own lift.',
      'Level 25 opens the Sky Pavilion, a glass lounge and bar that crowns your tower and draws visitors from across the city.',
      'The Icon rank (★6) is now open: 20 twin floors joined by a sky bridge, the Sky Pavilion, 12,000 people and 100+ floors.',
    ],
  },
  {
    id: 20,
    date: '3 Dec 2026',
    title: 'Future transit',
    items: [
      'Three ★5 levels open future transit: the Maglev Lift (level 21), the Drone Port (level 22) and the Cargo Hub (level 23).',
      'Maglev cabins circulate up one shaft and down the other, stopping only where someone gets on or off. Up to 12 cabins share a 4-tile shaft, reaching 200 floors, with no cables to wear out.',
      'A Drone Port has an open-air landing pad. Air taxis fly visitors straight to its floor and home again, for a landing fee, and bring more visitors to the tower.',
      'A Cargo Hub in the basement runs tubes to every floor: Bin Stores hold twice as much, and stock for the businesses you run costs 15% less.',
    ],
  },
  {
    id: 19,
    date: '3 Dec 2026',
    title: 'Destinations',
    items: [
      'Four destinations open in the ★4 levels: an Observation Deck, an Expo Hall, a Sky Garden and the Sky Arena (Build → Leisure).',
      'The Observation Deck sells tickets to the view, and the higher you build it, the more visitors come. The Sky Garden is free green space that families and big companies love.',
      'The Expo Hall hosts trade fairs and fan expos: visitors drift in and out all day. The Sky Arena holds 450 for concerts and fight nights, all arriving before the show, so build big lifts.',
      'Promoters now offer shows on event cards: take a flat fee, or gamble on ticket sales.',
      'An Expo Hall or a Sky Arena is now what ★5 asks for as its event venue.',
    ],
  },
  {
    id: 18,
    date: '3 Dec 2026',
    title: 'A smoother climb to ★2',
    items: [
      '★2 now needs 200 people instead of 300.',
      'Levels are spread out: instead of reaching level 5 on your first day, each level arrives every few days, and level 5 comes about when the rest of ★2 is in reach.',
      'Daily profit and visitors now earn more XP, and each new tenant a little less.',
    ],
  },
  {
    id: 17,
    date: '3 Dec 2026',
    title: 'Levels and unlocks',
    items: [
      'Your tower now has a level (the Lv badge in the top bar). Tenants, new kinds of rooms, profit, visitors, reviews, emergencies and decisions all earn XP.',
      'New towers start small, with one office, one home and a café; each level opens something new. Tap one on the level-up card to build it.',
      'Every fifth level needs the next star, and each star brings new challenges: emergencies and event cards from ★2, power cuts and the city\'s height limit from ★3. The Rank panel shows what\'s coming.',
      'Towers you already have keep everything their star had opened, and start at the top level of that star.',
    ],
  },
  {
    id: 16,
    date: '3 Dec 2026',
    title: 'Easier building on phones and tablets',
    items: [
      'Tap where you want to build: a preview appears. Drag it into place, pull the ends of a lobby, floor or lift to stretch it, then tap ✓.',
      'One finger on empty space always moves the view, even while building. There\'s an undo button in the build bar.',
      'Drag a panel down by its top edge to close it.',
      'A new tower now opens looking straight at your lot, and the clock waits while you name it.',
    ],
  },
  {
    id: 15,
    date: '3 Dec 2026',
    title: 'Lift servicing',
    items: [
      'Lift cars now wear out as they work, and worn cars get stuck more often. Tap a lift to see how worn each car is.',
      'A Maintenance Room\'s crew now services worn cars between 1am and 5am. You can watch them work with the doors open.',
      'Fixing a stuck lift helps too: the lift engineer leaves the car like new, and your own crew takes half the wear off.',
    ],
  },
  {
    id: 14,
    date: '3 Dec 2026',
    title: 'Medical Bay',
    items: [
      'New emergency: someone collapses in a busy venue, the lobby or by a lift. Send help quickly, or the crowd and your reputation suffer.',
      'New Medical Bay (Build → Services, ★2): two medics on call, day and night. They walk over in minutes, for free.',
      'No Medical Bay? Call an ambulance (it takes a while to arrive), or ask whether anyone nearby is a doctor.',
    ],
  },
  {
    id: 13,
    date: '3 Dec 2026',
    title: 'Security HQ',
    items: [
      'New Security HQ (Build → Services, ★3): a control room for a team of 4. Two patrol your lobbies, shops and venues; you can watch them walk the floors.',
      'With an HQ, trouble at the bar and thefts happen about a third as often, and its team answers emergencies in force and sooner.',
      'New theft cards: a shoplifter, and laptops stolen from an office. With an HQ, your guards can check the cameras for free.',
      '4★ now needs a Security HQ.',
    ],
  },
  {
    id: 12,
    date: '3 Dec 2026',
    title: 'Power cuts and backup generators',
    items: [
      'Power cuts now depend on your supply: likelier when floors run short of power or a Substation runs flat out, rarer when every floor is on your own supply.',
      'New Backup Generator (Build → Utilities, ★2). In a power cut it keeps up to 8 lift cars within 30 floors running at full speed instead of crawling on batteries.',
      'Views → Utilities shows your power-cut risk and why. Inspect a generator to see which lifts it covers.',
    ],
  },
  {
    id: 11,
    date: '3 Dec 2026',
    title: 'Rubbish and the morning truck',
    items: [
      'Homes, offices, hotel guests and busy restaurants now make rubbish through the day.',
      'A collection truck comes at 6:00 every morning and takes it all away, for a small charge per bag.',
      'New Bin Store (Build → Utilities, ground floor or basement) holds 80 bags. With no room left, bags pile up on the pavement and people grumble.',
      'Inspect a Bin Store to see how full the bins are and how much rubbish the tower makes. Small towers can get by with the kerbside bins.',
      'Existing towers get 3 game days before overflowing rubbish starts to bother anyone.',
    ],
  },
  {
    id: 10,
    date: '3 Dec 2026',
    title: 'Power, water and data',
    items: [
      'Every room now needs power, water and data. The city supplies floors up to 10F, for a daily utility bill.',
      'New Build → Utilities tab: a Substation, Water Tanks & Pumps and a Comms Room. Each supplies a set amount to a band of floors around it, so tall towers need plant floors higher up.',
      'Floors nobody supplies run short: tenants grumble and lifts slow down in a brownout. Nothing shuts down.',
      'Views → Utilities shows who supplies each floor, and the city\'s bill. Inspect a plant room to see how much of it is in use.',
      'Towers taller than 10 floors get 3 game days before shortages start to bite. 5★ now needs every floor on your own supply.',
    ],
  },
  {
    id: 9,
    date: '3 Dec 2026',
    title: 'Getting started goals',
    items: [
      'New towers can start with a short goal list: paint a lobby, build an office, connect the floors, sign a tenant and more.',
      'Each goal has a hint and a button that picks the right thing to build. Goals tick themselves off as you play.',
      'Fold the list to a small chip, or skip it any time. Bring it back from Menu → Getting started goals.',
    ],
  },
  {
    id: 8,
    date: '3 Dec 2026',
    title: 'Service lifts',
    items: [
      'New in Build → Transport (from 2★): the Service Lift. It\'s cheaper and slower, and only staff ride it.',
      'Cleaners, housekeepers, venue staff and emergency crews take it instead of your guest lifts, so the queues there get shorter.',
      'A Janitor\'s Room, Linen Room, Maintenance Room or Security Office can sit on a floor that only the Service Lift reaches.',
      'Service Lifts have sage-green doors and green shaft lights, so you can tell them apart.',
    ],
  },
  {
    id: 7,
    date: '3 Dec 2026',
    title: 'Conference rooms, ballrooms and hotel drama',
    items: [
      'New in Build → Hotel (from 3★): a Conference Room for 20 and a Ballroom for 80.',
      'Groups book them up to a week ahead: meetings and conferences on weekdays, weddings, galas and parties at weekends. They pay when the event starts.',
      'Guests arrive all at once, so your lifts get a workout. Some go out to your restaurants for lunch or a bar afterwards, and some stay over in your hotel.',
      'Inspect a function room to see its calendar, set its price level, and see how past events went. Long lift waits and no-shows mark an event down.',
      'New event cards: a celebrity wants a suite, a party in a hotel room, a conference asking for a discount, and a tour group booking a block of rooms.',
    ],
  },
  {
    id: 6,
    date: '3 Dec 2026',
    title: 'Hotels',
    items: [
      'New Build → Hotel tab (from 3★): a Front Desk, Standard Rooms, Twin / Family Rooms, Suites and a Linen Room.',
      'Guests book in the afternoon, queue at the Front Desk to check in, stay 1–3 nights, eat in your restaurants and check out in the morning. They count toward your population.',
      'Set each room\'s nightly rate. Guests book rooms they like: height, quiet, restaurants nearby, short lift waits and no queue at the desk.',
      'Rooms need making up after guests leave: hire housekeepers in a Linen Room, or book contract housekeepers in the Cleaning panel.',
      'A hotel (a Front Desk and 10 rooms) is now on the 4★ checklist.',
    ],
  },
  {
    id: 5,
    date: '3 Dec 2026',
    title: 'Bank loans',
    items: [
      'Short of money? Finances → Bank loan lets you borrow up to half of what your tower is worth.',
      'You repay the same amount every midnight for 30 days (about 9.5% interest in all), or pay it off early with no fee.',
    ],
  },
  {
    id: 4,
    date: '3 Dec 2026',
    title: 'Five new restaurants',
    items: [
      'Curry House (1★), Trattoria and Sushi Bar (2★), Steakhouse and Korean BBQ (3★), each with its own look, menu and staff.',
      'Build → Food now lists Quick bites, Restaurants and Bars separately.',
    ],
  },
  {
    id: 3,
    date: '3 Dec 2026',
    title: 'Your choice while you\'re away',
    items: [
      'New in Menu: "When the game is closed". Pause, or let your tower keep running for up to 1, 3 or 7 game days (1 real hour = 1 game day).',
      'Leaving the game in a background tab or app for a while counts as being away too.',
    ],
  },
  {
    id: 2,
    date: '3 Dec 2026',
    title: 'Floors build themselves',
    items: [
      'Place a room, lift or stairs where there\'s no floor yet and the game builds the floor for you, including any floors underneath and gaps. You see it in blue first, and the price includes it.',
      'Undo takes back the floor it built, too, with a full refund.',
      'When the game updates, a pop-up like this one tells you what\'s new.',
    ],
  },
  {
    id: 1,
    date: '3 Dec 2026',
    title: 'Reviews, events and emergencies',
    items: [
      'Mystery shoppers visit and write an article about your tower. Follow one to read their thoughts as they go. Old articles are in the Press tab.',
      'Star ranks now ask for visitors a day and a good mystery shopper review.',
      'Event cards pause the game and ask you to decide. Some choices are a gamble.',
      'Emergencies: fires, jammed lifts, burst pipes, power cuts and rowdy crowds. Call someone out, or try a free option and hope.',
      'New: Maintenance Room and Security Office (from 2★), whose crews handle emergencies for free.',
    ],
  },
];
