// Known closures that change what a plan can recommend: ride refurbishments, transport outages
// and early park closings. The planner leaves anything closed out of that day's plan and tells
// the family what's closed and what to do instead.
//
// Dates are inclusive, 'YYYY-MM-DD'. `to: null` means Disney hasn't given a reopening date.
// For those, `expected` is the latest date Disney's own wording points to ('late spring 2027'
// becomes 2027-06-30) and `expectedText` is that wording. After `expected`, a plan stops treating
// the ride as closed and tells the family to check instead.
// `name` must match how the planner names the ride ('Pirates of the Caribbean') or transport
// ('Skyliner'). `kind`: 'ride' | 'transport' | 'early-close'. Checked monthly against Disney's
// own pages and the refurbishment trackers; update CHECKED when you do.
export const CLOSURES_CHECKED = '2027-01-01';

export const CLOSURES = [
  {
    kind: 'ride', park: 'Magic Kingdom', name: 'Pirates of the Caribbean',
    from: '2027-01-11', to: null, expected: '2027-11-30', expectedText: 'late 2027',
    note: "closed for a long refurbishment until late 2027, and Disney hasn't given an exact date",
    source: "Disney's announcement (19 Nov 2026) via blogmickey.com and disneytouristblog.com; last day to ride 10 Jan 2027",
  },
  {
    kind: 'ride', park: 'Magic Kingdom', name: "Walt Disney's Carousel of Progress",
    from: '2026-07-06', to: null, expected: '2027-06-30', expectedText: 'late spring 2027',
    note: 'closed for a reimagining, and Disney says it reopens in late spring 2027',
    source: 'Disney announcement via touringplans.com and blogmickey.com; disneytouristblog.com calendar, 28 Dec 2026',
  },
  {
    kind: 'ride', park: 'Magic Kingdom', name: 'Astro Orbiter',
    from: '2027-01-05', to: '2027-01-07',
    note: 'closed for maintenance',
    source: 'disneytouristblog.com refurbishment calendar, 28 Dec 2026; magicguides.com',
  },
  {
    kind: 'transport', name: 'Skyliner',
    from: '2027-01-24', to: '2027-01-30',
    note: 'closed for maintenance, with free Disney buses running instead',
    source: 'disneyworld.disney.go.com Skyliner page',
  },
  {
    kind: 'transport', name: 'Skyliner',
    from: '2028-01-24', to: '2028-02-02',
    note: 'closed for maintenance, with free Disney buses running instead',
    source: 'Disney announcement via wdwinfo.com, Dec 2026',
  },
  {
    kind: 'early-close', park: 'Magic Kingdom', time: '4:30pm',
    from: '2027-01-26', to: '2027-01-26',
    note: 'closes early, at 4:30pm',
    source: 'Disney park hours via disneytouristblog.com',
  },
  {
    kind: 'early-close', park: 'Hollywood Studios', time: '7pm',
    from: '2027-01-03', to: '2027-01-03',
    note: 'closes early, at 7pm, for a separately ticketed Christmas party',
    source: "Jollywood Nights dates on disneyworld.disney.go.com; 7pm close in Disney park hours via wdwinfo.com and disneyfoodblog.com",
  },
  {
    kind: 'early-close', park: 'Hollywood Studios', time: '7pm',
    from: '2027-01-05', to: '2027-01-05',
    note: 'closes early, at 7pm, for a separately ticketed Christmas party',
    source: "Jollywood Nights dates on disneyworld.disney.go.com; 7pm close in Disney park hours via wdwinfo.com and disneyfoodblog.com",
  },
];

// Disney's water park schedule, as announced. Disney usually runs one of its two water parks at a
// time in the cooler months and closes the other for refurbishment. `to: null` means no reopening
// date has been announced. Source: Disney's announcement via WDWMagic (Nov 2026): Typhoon Lagoon
// closed from 9 Sep 2026 and reopens 27 Jan 2027; Blizzard Beach closes 27 Jan 2027, reopening
// not yet announced. Check with the monthly closures review and update CLOSURES_CHECKED.
export const WATER_PARK_CLOSURES = [
  { park: 'Typhoon Lagoon', from: '2026-09-09', to: '2027-01-26' },
  { park: 'Blizzard Beach', from: '2027-01-27', to: null },
];
// Disney publishes the water park schedule a few months ahead. Beyond this many days after the
// last check, a plan says the schedule isn't confirmed yet rather than guessing.
export const WATER_PARK_HORIZON_DAYS = 150;
