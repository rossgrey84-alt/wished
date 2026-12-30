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
