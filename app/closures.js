// Known closures that change what a plan can recommend: ride refurbishments, transport outages
// and early park closings. The planner leaves anything closed out of that day's plan and tells
// the family what's closed and what to do instead.
//
// Dates are inclusive, 'YYYY-MM-DD'. `to: null` means Disney hasn't given a reopening date.
// `name` must match how the planner names the ride ('Pirates of the Caribbean') or transport
// ('Skyliner'). `kind`: 'ride' | 'transport' | 'early-close'. Checked monthly against Disney's
// own pages and the refurbishment trackers; update CHECKED when you do.
export const CLOSURES_CHECKED = '2026-12-30';

export const CLOSURES = [
  {
    kind: 'ride', park: 'Magic Kingdom', name: 'Pirates of the Caribbean',
    from: '2027-01-11', to: null,
    note: "closed for a long refurbishment, and Disney hasn't given a reopening date (expected late 2027)",
    source: 'wdwinfo.com refurbishment list, Dec 2026',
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
