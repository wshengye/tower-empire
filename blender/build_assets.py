"""Tower Empire asset build entry point.

Run headless from the project root:

    "/Applications/Blender.app/Contents/MacOS/Blender" -b --factory-startup \
        -P blender/build_assets.py -- [asset names...] [--no-thumbs] [--list]

With no names, every asset in docs/ASSET_SPEC.md is built. Outputs go to
public/assets/{models,thumbs}/ and public/assets/manifest.json (merged, so a
subset build keeps the other entries).

Other options:
    --all-thumbs          also render thumbnails for props/vehicles/skyline
    --thumb-size=512      thumbnail resolution (default 256)
    --thumb-dir=PATH      write thumbnails somewhere else (e.g. for previews)
    --cam-az=30 --cam-el=8 --cam-lens=35 --cam-margin=0.05
                          override the thumbnail camera for a quick test

Then check the results without Blender:  python3 blender/verify_assets.py

Rooms also get "anchors" in the manifest (spots where people sit, stand,
browse or work; placed with b.anchor() in tower_assets/rooms.py and snapped to
the surface underneath here). Debug renders of them:
    "/Applications/Blender.app/Contents/MacOS/Blender" -b --factory-startup \
        -P blender/debug_anchors.py -- [rooms...] --out=DIR

Where to tweak things:
    tower_assets/materials.py   colour palette and EMIT_/GLASS_/TINT_ values
    tower_assets/rooms.py       room layouts and lobby segments
    tower_assets/props.py       furniture library shared by the rooms
    tower_assets/transport.py   lift shaft/doors/cabins, stairs, escalator
    tower_assets/people_vehicles.py   person, car, metro train
    tower_assets/environment.py skyline towers, street props, facade pieces
    tower_assets/street.py      rubbish truck, bin bag
    (this file)                 asset registry: budgets, origins, thumb cameras
"""

import datetime
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402

import importlib  # noqa: E402

from tower_assets import export, thumbs  # noqa: E402
from tower_assets.geo import Builder  # noqa: E402


def resolve(ref):
    """'rooms.office' -> tower_assets.rooms.office (imported lazily)."""
    mod, fn = ref.rsplit(".", 1)
    return getattr(importlib.import_module(f"tower_assets.{mod}"), fn)

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "public", "assets")
MODELS = os.path.join(OUT, "models")
THUMBS = os.path.join(OUT, "thumbs")
MANIFEST = os.path.join(OUT, "manifest.json")

# origin conventions (Blender axes)
CORNER = "corner"          # min corner at (0,0,0)
BOTTOM_CENTRE = "bottom"   # z min 0, x/y centred
CABIN = "cabin"            # z min 0, x centred, y min 0 (front edge)
CORNER_X = "corner_x"      # front-bottom-left frame but contents may start inside it
FEET = "feet"              # z min 0, x centred, origin between the feet


def A(fn, kind, budget, size=None, origin=CORNER, thumb=False, attrs=False, cam=None, tol=0.02,
      thumb_extras=()):
    """thumb_extras: other assets shown (not exported) in this asset's thumbnail,
    as (asset name, (x, y, z) offset) pairs."""
    return dict(fn=fn, kind=kind, budget=budget, size=size, origin=origin,
                thumb=thumb, attrs=attrs, cam=cam or {}, tol=tol, thumb_extras=thumb_extras)


ROOM_CAM = dict(az=22, el=7, lens=30, margin=0.03)
WIDE_CAM = dict(az=34, el=5, lens=26, margin=0.03)
METRO_CAM = dict(az=38, el=6, lens=24, margin=0.03)
XWIDE_CAM = dict(az=36, el=5, lens=24, margin=0.03)   # 32 m rooms
HUGE_CAM = dict(az=40, el=6, lens=24, margin=0.03)    # 60-80 m rooms
NARROW_CAM = dict(az=12, el=7, lens=30, margin=0.03)  # 4-6 m rooms: near-frontal, or the
                                                      # side wall hides most of the room
SEG_CAM = dict(az=26, el=6, lens=30, margin=0.04, tile_x=3)
LIFT_CAM = dict(az=28, el=4, lens=35, margin=0.05)
STAIR_CAM = dict(az=24, el=8, lens=35, margin=0.04)


def VIEW_LIGHTS(W, y=6.4, z=3.45, watts=200):
    """Thumbnail-only lights on a room's painted back view (its ceiling shades the
    view from the studio lights; in the game rooms are lit without shadows)."""
    n = max(1, round(W / 8))
    return tuple(((W * (i + 0.5) / n, y, z), (W * (i + 0.5) / n, 8.0, 1.4), 3.0, watts) for i in range(n))

ASSETS = {
    # rooms: size in game axes [x width, y height, z depth]
    "office":        A("rooms.office", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "apartment":     A("rooms.apartment", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "cafe":          A("rooms.cafe", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "restaurant":    A("rooms.restaurant", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "shop":          A("rooms.shop", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "food_court":    A("rooms.food_court", "room", 15000, (24, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "car_park":      A("rooms.car_park", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "metro_station": A("rooms.metro_station", "room", 15000, (48, 3.7, 8), thumb=True, cam=METRO_CAM),
    # economy update rooms (one module per batch; W = tiles x 2)
    "janitor":         A("rooms_homes.janitor", "room", 15000, (4, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "maintenance":     A("rooms_service.maintenance", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "security":        A("rooms_service.security", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "apt_studio":      A("rooms_homes.apt_studio", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "apt_1bed":        A("rooms_homes.apt_1bed", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "apt_3bed":        A("rooms_homes.apt_3bed", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "penthouse":       A("rooms_homes.penthouse", "room", 15000, (32, 3.7, 8), thumb=True, cam=XWIDE_CAM),
    "office_small":    A("rooms_offices.office_small", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "office_exec":     A("rooms_offices.office_exec", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "coworking":       A("rooms_offices.coworking", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "office_hq":       A("rooms_offices.office_hq", "room", 15000, (32, 3.7, 8), thumb=True, cam=dict(XWIDE_CAM, az=18)),
    "bakery":          A("rooms_food.bakery", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "bubble_tea":      A("rooms_food.bubble_tea", "room", 15000, (4, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "noodle_bar":      A("rooms_food.noodle_bar", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "curry_house":     A("rooms_dining.curry_house", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "trattoria":       A("rooms_dining.trattoria", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "sushi_bar":       A("rooms_dining.sushi_bar", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "steakhouse":      A("rooms_dining.steakhouse", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "korean_bbq":      A("rooms_dining.korean_bbq", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "hotel_standard":  A("rooms_hotel.hotel_standard", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "hotel_twin":      A("rooms_hotel.hotel_twin", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "hotel_suite":     A("rooms_hotel.hotel_suite", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "front_desk":      A("rooms_hotel.front_desk", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "linen_room":      A("rooms_hotel.linen_room", "room", 15000, (4, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "conference_room": A("rooms_functions.conference_room", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "ballroom":        A("rooms_functions.ballroom", "room", 22000, (40, 3.7, 8), thumb=True, cam=METRO_CAM),
    # Milestone 3 plant rooms
    "substation":      A("rooms_utility.substation", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "water_pumps":     A("rooms_utility.water_pumps", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "comms_room":      A("rooms_utility.comms_room", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "bin_store":       A("rooms_utility.bin_store", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "generator_room":  A("rooms_utility.generator_room", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "security_hq":     A("rooms_service.security_hq", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "medical_bay":     A("rooms_wellness.medical_bay", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "fast_food":       A("rooms_food.fast_food", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "fine_dining":     A("rooms_food.fine_dining", "room", 15000, (24, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "bar":             A("rooms_food.bar", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "convenience":     A("rooms_retail.convenience", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "pharmacy":        A("rooms_retail.pharmacy", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "bookshop":        A("rooms_retail.bookshop", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "florist":         A("rooms_retail.florist", "room", 15000, (4, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "electronics":     A("rooms_retail.electronics", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "supermarket":     A("rooms_retail.supermarket", "room", 15000, (24, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "gym":             A("rooms_wellness.gym", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "salon":           A("rooms_wellness.salon", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "clinic":          A("rooms_wellness.clinic", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "laundromat":      A("rooms_wellness.laundromat", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "daycare":         A("rooms_wellness.daycare", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "spa":             A("rooms_wellness.spa", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "cinema":          A("rooms_leisure.cinema", "room", 15000, (32, 3.7, 8), thumb=True, cam=XWIDE_CAM),
    "arcade":          A("rooms_leisure.arcade", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "karaoke":         A("rooms_leisure.karaoke", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "rooftop_bar":     A("rooms_leisure.rooftop_bar", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM),
    # Milestone 4 destinations
    "observation_deck": A("rooms_destinations.observation_deck", "room", 15000, (24, 3.7, 8), thumb=True,
                          cam=dict(WIDE_CAM, extra_lights=VIEW_LIGHTS(24))),
    "sky_garden":      A("rooms_destinations.sky_garden", "room", 15000, (32, 3.7, 8), thumb=True, cam=XWIDE_CAM),
    "expo_hall":       A("rooms_destinations.expo_hall", "room", 22000, (60, 3.7, 8), thumb=True, cam=HUGE_CAM),
    "sky_arena":       A("rooms_destinations.sky_arena", "room", 22000, (80, 3.7, 8), thumb=True, cam=HUGE_CAM),
    # Milestone 5 future transit (the maglev shaft and cabin are with the transport below)
    "drone_port":      A("transit_future.drone_port", "room", 15000, (20, 3.7, 8), thumb=True, cam=WIDE_CAM,
                         thumb_extras=(("drone", (14.3, 4.0, 0.15)),)),
    "cargo_hub":       A("transit_future.cargo_hub", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    # connections round: structure (rooms_structure.py)
    "outrigger":       A("rooms_structure.outrigger", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "wind_damper":     A("rooms_structure.wind_damper", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    # connections round: the walkway under the lawn to another tower
    "concourse":       A("rooms.concourse", "room", 15000, (16, 3.7, 8), thumb=True, cam=ROOM_CAM),
    # Milestone 6 twin tower (the sky bridge segment is with the tileable segments below)
    "sky_pavilion":    A("twin_tower.sky_pavilion", "room", 18000, (40, 3.7, 8), thumb=True,
                         cam=dict(METRO_CAM, extra_lights=VIEW_LIGHTS(40, watts=320))),
    # Milestone 8 outdoors (open-air: no ceiling, back/side walls or painted sky; low edges only)
    "pocket_park":     A("rooms_outdoor.pocket_park", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "market_stalls":   A("rooms_outdoor.market_stalls", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "terrace_cafe":    A("rooms_outdoor.terrace_cafe", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "terrace_garden":  A("rooms_outdoor.terrace_garden", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "rooftop_pool":    A("rooms_outdoor.rooftop_pool", "room", 18000, (28, 3.7, 8), thumb=True, cam=XWIDE_CAM),
    "open_air_cinema": A("rooms_outdoor.open_air_cinema", "room", 18000, (32, 3.7, 8), thumb=True, cam=XWIDE_CAM),
    # Pets update (rooms_pets.py); dog_run is open-air like the Milestone 8 rooms
    "pet_relief":      A("rooms_pets.pet_relief", "room", 15000, (4, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "dog_run":         A("rooms_pets.dog_run", "room", 15000, (16, 3.7, 8), thumb=True, cam=dict(ROOM_CAM, el=12)),
    # Horse racing (rooms_racing.py); the stable block is open-air like dog_run
    "stable_block": A("rooms_racing.stable_block", "room", 15000, (20, 3.7, 8), thumb=True, cam=dict(ROOM_CAM, el=12)),
    "pet_shop":        A("rooms_pets.pet_shop", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "vet":             A("rooms_pets.vet", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "pet_groomer":     A("rooms_pets.pet_groomer", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    # Venues update 2: more restaurants and shops (rooms_venues2.py)
    "dim_sum":          A("rooms_venues2.dim_sum", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "thai_kitchen":     A("rooms_venues2.thai_kitchen", "room", 15000, (10, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "taqueria":         A("rooms_venues2.taqueria", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "dessert_parlour":  A("rooms_venues2.dessert_parlour", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "sports_store":     A("rooms_venues2.sports_store", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "toy_store":        A("rooms_venues2.toy_store", "room", 15000, (10, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "jewellery":        A("rooms_venues2.jewellery", "room", 15000, (6, 3.7, 8), thumb=True, cam=NARROW_CAM),
    "beauty_store":     A("rooms_venues2.beauty_store", "room", 15000, (8, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "department_store": A("rooms_venues2.department_store", "room", 18000, (32, 3.7, 8), thumb=True,
                          cam=dict(XWIDE_CAM, az=18)),
    # Milestone 10 kids (rooms_kids.py); the playground is open-air like dog_run
    "tower_school":     A("rooms_kids.tower_school", "room", 18000, (24, 3.7, 8), thumb=True, cam=WIDE_CAM),
    "kids_club":        A("rooms_kids.kids_club", "room", 15000, (12, 3.7, 8), thumb=True, cam=ROOM_CAM),
    "playground":       A("rooms_kids.playground", "room", 15000, (16, 3.7, 8), thumb=True, cam=dict(ROOM_CAM, el=12)),
    # tileable segments
    "lobby_segment":     A("rooms.lobby_segment", "segment", 3000, (2, 3.7, 8), thumb=True,
                           cam=SEG_CAM),
    "lobby_entrance":    A("rooms.lobby_entrance", "segment", 3000, (2, 3.7, 8), thumb=True,
                           cam=dict(SEG_CAM, tile_x=1, az=24, lens=35)),
    "sky_lobby_segment": A("rooms.sky_lobby_segment", "segment", 3000, (2, 3.7, 8), thumb=True,
                           cam=SEG_CAM),
    "sky_bridge_segment": A("twin_tower.sky_bridge_segment", "segment", 3000, (2, 3.7, 8), thumb=True,
                            cam=SEG_CAM),
    # lobby looks (Modern, Luxe, Future) and lobby feature props
    **{f"{seg}_{look}": A(f"lobby_styles.{seg}_{look}", "segment", 3000, (2, 3.7, 8), thumb=True,
                          cam=dict(SEG_CAM, tile_x=1, az=24, lens=35) if seg == "lobby_entrance" else SEG_CAM)
       for look in ("modern", "luxe", "future")
       for seg in ("lobby_segment", "lobby_entrance", "sky_lobby_segment")},
    "lobby_concierge":  A("lobby_styles.lobby_concierge", "prop", 3000, None, origin=BOTTOM_CENTRE, thumb=True,
                          cam=dict(az=24, el=10, lens=50, margin=0.06)),
    "lobby_kiosk":      A("lobby_styles.lobby_kiosk", "prop", 800, None, origin=BOTTOM_CENTRE, thumb=True,
                          cam=dict(az=30, el=10, lens=50, margin=0.08)),
    "lobby_walkway":    A("lobby_styles.lobby_walkway", "prop", 800, (2, 0.106, 1.4), origin=BOTTOM_CENTRE, thumb=True,
                          cam=dict(az=24, el=20, lens=50, margin=0.06)),
    "lobby_robot":      A("lobby_styles.lobby_robot", "prop", 1200, None, origin=BOTTOM_CENTRE, thumb=True,
                          cam=dict(az=30, el=18, lens=50, margin=0.08)),
    "lobby_media_wall": A("lobby_styles.lobby_media_wall", "prop", 3000, None, origin=BOTTOM_CENTRE, thumb=True,
                          cam=dict(az=12, el=6, lens=40, margin=0.05)),
    # racing trophies (lobby_trophies.py): the cabinet's shelves stay empty, the game adds cups
    "lobby_trophy_cabinet": A("lobby_trophies.lobby_trophy_cabinet", "prop", 3000, None, origin=BOTTOM_CENTRE,
                              thumb=True, cam=dict(az=22, el=8, lens=50, margin=0.06)),
    "lobby_trophy_cup":     A("lobby_trophies.lobby_trophy_cup", "prop", 900, None, origin=BOTTOM_CENTRE,
                              thumb=True, cam=dict(az=24, el=14, lens=50, margin=0.08)),
    # transport
    "elevator_shaft":         A("transport.elevator_shaft", "transport", 4000, (4, 4, 8), thumb=True,
                                cam=dict(az=6, el=5, lens=35, margin=0.04, tile_z=2),
                                thumb_extras=(("elevator_doors", (0, 0, 0)),
                                              ("elevator_cabin", (2.0, 1.0, 4.0)))),
    "elevator_doors":         A("transport.elevator_doors", "transport", 4000, None, origin=CORNER_X, thumb=True,
                                cam=dict(az=24, el=6, lens=50, margin=0.06)),
    "elevator_cabin":         A("transport.elevator_cabin", "transport", 4000, (3.2, 2.8, 3.5), origin=CABIN,
                                thumb=True, cam=LIFT_CAM),
    "elevator_cabin_express": A("transport.elevator_cabin_express", "transport", 4000, (3.2, 2.8, 3.5),
                                origin=CABIN, thumb=True, cam=LIFT_CAM),
    "elevator_cabin_service": A("transport.elevator_cabin_service", "transport", 4000, (3.2, 2.8, 3.5),
                                origin=CABIN, thumb=True, cam=LIFT_CAM),
    "maglev_shaft":           A("transit_future.maglev_shaft", "transport", 4000, (8, 4, 8), thumb=True,
                                cam=dict(az=6, el=5, lens=35, margin=0.04, tile_z=2),
                                thumb_extras=(("elevator_doors", (0, 0, 0)), ("elevator_doors", (4, 0, 0)),
                                              ("maglev_cabin", (2.0, 1.0, 4.0)),
                                              ("maglev_cabin", (6.0, 1.0, 2.0)))),
    "maglev_cabin":           A("transit_future.maglev_cabin", "transport", 4000, (3.2, 2.8, 3.5),
                                origin=CABIN, thumb=True, cam=LIFT_CAM),
    "stairs":                 A("transport.stairs", "transport", 4000, (4, 4, 8), thumb=True,
                                cam=STAIR_CAM),
    "escalator":              A("transport.escalator", "transport", 4000, (6, 4, 1.6), thumb=True,
                                cam=STAIR_CAM),
    # people and vehicles
    "person":      A("people_vehicles.person", "person", 900, None, origin=FEET, attrs=True),
    "car":         A("people_vehicles.car", "car", 2500, None, origin=BOTTOM_CENTRE),
    "metro_train": A("people_vehicles.metro_train", "train", 12000, None, origin=BOTTOM_CENTRE),
    "bin_truck":   A("street.bin_truck", "car", 4000, None, origin=BOTTOM_CENTRE),
    "bin_bag":     A("street.bin_bag", "prop", 400, None, origin=BOTTOM_CENTRE),
    "drone":       A("transit_future.drone", "car", 3000, None, origin=BOTTOM_CENTRE),
    # environment
    "skyline_a":    A("environment.skyline_a", "skyline", 600, None, origin=BOTTOM_CENTRE),
    "skyline_b":    A("environment.skyline_b", "skyline", 600, None, origin=BOTTOM_CENTRE),
    "skyline_c":    A("environment.skyline_c", "skyline", 600, None, origin=BOTTOM_CENTRE),
    "skyline_d":    A("environment.skyline_d", "skyline", 600, None, origin=BOTTOM_CENTRE),
    "skyline_e":    A("environment.skyline_e", "skyline", 600, None, origin=BOTTOM_CENTRE),
    "skyline_f":    A("environment.skyline_f", "skyline", 600, None, origin=BOTTOM_CENTRE),
    "tree":         A("environment.tree", "prop", 800, None, origin=BOTTOM_CENTRE),
    "street_lamp":  A("environment.street_lamp", "prop", 800, None, origin=BOTTOM_CENTRE),
    "bench":        A("environment.bench", "prop", 800, None, origin=BOTTOM_CENTRE),
    "facade_panel": A("environment.facade_panel", "prop", 800, (2, 4, 0.15), origin=CORNER),
    "roof_crown":   A("environment.roof_crown", "prop", 800, None, origin=CORNER),
    "cleaning_cart": A("rooms_homes.cleaning_cart", "prop", 800, None, origin=BOTTOM_CENTRE, thumb=True,
                       cam=dict(az=30, el=14, lens=50, margin=0.08)),
    # pets (rooms_pets.py): dog and cat face +X like the cart; coats are TINT_coat
    "dog":           A("rooms_pets.dog", "prop", 600, None, origin=BOTTOM_CENTRE, thumb=True,
                       cam=dict(az=50, el=12, lens=50, margin=0.08)),
    "cat":           A("rooms_pets.cat", "prop", 600, None, origin=BOTTOM_CENTRE, thumb=True,
                       cam=dict(az=50, el=12, lens=50, margin=0.08)),
    "pet_sign":      A("rooms_pets.pet_sign", "prop", 600, None, origin=BOTTOM_CENTRE, thumb=True,
                       cam=dict(az=24, el=10, lens=50, margin=0.08)),
}


def check(name, entry, st):
    """Return a list of problems for one built asset."""
    probs = []
    lo, hi = st["min"], st["max"]
    size_game = [hi[0] - lo[0], hi[2] - lo[2], hi[1] - lo[1]]
    tol = entry["tol"]
    if st["tris"] > entry["budget"]:
        probs.append(f"tris {st['tris']} > budget {entry['budget']}")
    if entry["size"]:
        for axis, want, got in zip("whd", entry["size"], size_game):
            if abs(want - got) > tol:
                probs.append(f"size {axis}={got:.3f} expected {want}")
    o = entry["origin"]
    if o == CORNER:
        if any(abs(v) > tol for v in lo):
            probs.append(f"min corner {['%.3f' % v for v in lo]} != 0")
    elif o == CORNER_X:
        if lo[2] < -tol or lo[0] < -tol or lo[1] < -tol:
            probs.append("geometry below/left/in front of the origin")
    elif o == BOTTOM_CENTRE:
        if abs(lo[2]) > tol:
            probs.append(f"z min {lo[2]:.3f} != 0")
        if abs(lo[0] + hi[0]) / 2 > max(tol, 0.03 * (hi[0] - lo[0])):
            probs.append("not centred in x")
        if abs(lo[1] + hi[1]) / 2 > max(tol, 0.03 * (hi[1] - lo[1])):
            probs.append("not centred in y")
    elif o == FEET:
        if abs(lo[2]) > tol or abs(lo[0] + hi[0]) / 2 > tol or not (lo[1] < 0 < hi[1]):
            probs.append("person origin is not at the feet")
    elif o == CABIN:
        if abs(lo[2]) > tol or abs(lo[1]) > tol or abs(lo[0] + hi[0]) > tol:
            probs.append("cabin origin not at bottom-centre of front edge")
    for m in st["materials"]:
        if m.startswith("EMIT_"):
            pass
    return probs, size_game


def place_anchors(b, objs):
    """Snap the Builder's people anchors to the surface really under them and
    convert them to game axes (x, y up, z = -Blender y). Returns (anchors, problems)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    if not b.anchors:
        return None, []
    verts, polys = [], []
    for ob in objs:                      # realized objects have identity transforms
        off = len(verts)
        verts.extend(v.co.copy() for v in ob.data.vertices)
        polys.extend(tuple(off + i for i in p.vertices) for p in ob.data.polygons)
    bvh = BVHTree.FromPolygons(verts, polys)
    down = Vector((0, 0, -1))
    out, probs = [], []
    for i, a in enumerate(b.anchors):
        x, y, z = a["pos"]
        lift = 0.08 if a["type"] == "seat" else 0.5
        hit = bvh.ray_cast(Vector((x, y, z + lift)), down, lift + 0.1)[0]
        what = f"anchor {i} ({a['type']} {a['tag']} at {x:.2f}, {y:.2f})"
        if hit is None:
            probs.append(f"{what}: nothing underneath")
        elif abs(hit.z - z) > 0.03:
            probs.append(f"{what}: surface at {hit.z:.3f}, expected {z:.3f}")
        else:
            z = hit.z
        yaw = round(a["yaw"], 1)
        yaw = 180.0 if yaw <= -179.95 else (0.0 if abs(yaw) < 0.05 else yaw)
        item = {"type": a["type"], "x": round(x, 3), "y": round(z, 3), "z": round(-y, 3) + 0.0,
                "yaw": yaw}
        if a["tag"]:
            item["tag"] = a["tag"]
        out.append(item)
    return out, probs


def dump_manifest(manifest):
    """json with one anchor per line (otherwise each anchor takes 8 lines)."""
    rows = {}
    m = json.loads(json.dumps(manifest))
    for name, entry in m["assets"].items():
        if "anchors" in entry:
            key = f"@@anchors:{name}@@"
            rows[key] = entry["anchors"]
            entry["anchors"] = key
    text = json.dumps(m, indent=2)
    for key, anchors in rows.items():
        body = ",\n".join("        " + json.dumps(a, separators=(", ", ": ")) for a in anchors)
        text = text.replace(f'"{key}"', "[\n" + body + "\n      ]")
    return text + "\n"


def write_manifest(built):
    """Merge this run's entries into manifest.json. Re-reads the file under an
    exclusive lock, so several builds running at once keep each other's entries."""
    import fcntl
    import tempfile
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(tempfile.gettempdir(), "tower_assets_manifest.lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        manifest = {"generated": None, "assets": {}}
        if os.path.exists(MANIFEST):
            with open(MANIFEST) as f:
                manifest = json.load(f)
        manifest["assets"].update(built)
        manifest["generated"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
        manifest["assets"] = {k: manifest["assets"][k] for k in ASSETS if k in manifest["assets"]}
        tmp = MANIFEST + ".tmp"
        with open(tmp, "w") as f:
            f.write(dump_manifest(manifest))
        os.replace(tmp, MANIFEST)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = {a for a in argv if a.startswith("--")}
    names = [a for a in argv if not a.startswith("--")]
    return names, opts


def main():
    names, opts = parse_args()
    if "--list" in opts:
        print("\n".join(ASSETS))
        return
    unknown = [n for n in names if n not in ASSETS]
    if unknown:
        raise SystemExit(f"unknown assets: {unknown}. Use --list.")
    names = names or list(ASSETS)
    do_thumbs = "--no-thumbs" not in opts
    kv = dict(o[2:].split("=", 1) for o in opts if "=" in o)
    thumb_size = int(kv.get("thumb-size", 256))
    thumb_dir = kv.get("thumb-dir", THUMBS)
    cam_override = {k[4:]: float(v) for k, v in kv.items() if k.startswith("cam-")}

    built = {}

    t_all = time.time()
    report = []
    failures = 0
    for name in names:
        entry = ASSETS[name]
        t0 = time.time()
        export.clear_scene()
        b = Builder(name)
        resolve(entry["fn"])(b)
        objs = export.realize(b)
        st = export.stats(objs)
        export.export_glb(objs, os.path.join(MODELS, f"{name}.glb"), attributes=entry["attrs"])
        t_thumb = 0.0
        if do_thumbs and (entry["thumb"] or "--all-thumbs" in opts):
            t1 = time.time()
            cam = dict(entry["cam"], **cam_override)
            extras = []
            for (other, off) in entry["thumb_extras"]:
                xb = Builder(other)
                resolve(ASSETS[other]["fn"])(xb)
                for ob in export.realize(xb):
                    ob.location = off
                    extras.append(ob)
            thumbs.render_thumb(objs, os.path.join(thumb_dir, f"{name}.png"), size=thumb_size,
                                extras=extras, **cam)
            t_thumb = time.time() - t1
        probs, size_game = check(name, entry, st)
        anchors, aprobs = place_anchors(b, objs)
        probs += aprobs
        failures += bool(probs)
        built[name] = {
            "file": f"models/{name}.glb",
            "tris": st["tris"],
            "size": [round(v, 3) for v in size_game],
            "materials": st["materials"],
        }
        if anchors:
            built[name]["anchors"] = anchors
        dt = time.time() - t0
        line = (f"{name:24s} tris {st['tris']:6d}/{entry['budget']:<6d} size "
                f"{size_game[0]:7.2f} x {size_game[1]:6.2f} x {size_game[2]:6.2f}  "
                f"mats {len(st['materials']):2d}  {dt:5.1f}s (thumb {t_thumb:4.1f}s)"
                + (f"  anchors {len(anchors)}" if anchors else "")
                + ("  !! " + "; ".join(probs) if probs else ""))
        print(line, flush=True)
        report.append(line)

    write_manifest(built)
    print(f"\nBuilt {len(names)} asset(s) in {time.time() - t_all:.1f}s; "
          f"{failures} with problems. Manifest: {MANIFEST}")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
