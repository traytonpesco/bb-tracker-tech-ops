// Seed tasks spanning several initiatives and all three stages.
// These load once into localStorage on first run.

export const SEED_TASKS = [
  // Long-Term Listings
  {
    id: 'LTL-1',
    initiative: 'long-term-listings',
    stage: 'bidding',
    view: 'admin-internal',
    title: 'Define long-term listing pricing tiers',
    description:
      'Model out 6, 12, and 24 month commitment tiers with volume discounts. Align with finance on margin floors.',
    owner: 'Priya Shah',
    team: 'Product',
    status: 'done',
    priority: 'high',
    startDate: '2026-05-04',
    dueDate: '2026-05-20',
    percentDone: 100,
    dependencies: '',
    linkedPRD: 'https://prd.brightblue.co/ltl-pricing',
    tags: ['Commercial pricing']
  },
  {
    id: 'LTL-2',
    initiative: 'long-term-listings',
    stage: 'acceptance-go-live',
    view: 'customer-facing',
    title: 'Contract acceptance flow',
    description:
      'Build the multi-step acceptance flow so advertisers can review and sign long-term commitments in product.',
    owner: 'Marcus Lee',
    team: 'Engineering',
    status: 'in-progress',
    priority: 'urgent',
    startDate: '2026-06-01',
    dueDate: '2026-06-28',
    percentDone: 55,
    dependencies: 'LTL-1',
    linkedPRD: 'https://prd.brightblue.co/ltl-acceptance',
    tags: ['Brand facing']
  },
  {
    id: 'LTL-3',
    initiative: 'long-term-listings',
    stage: 'post-go-live',
    view: 'both',
    title: 'Renewal reminder notifications',
    description:
      'Send advertisers automated reminders 30 and 7 days before a long-term listing expires.',
    owner: 'Dana Ortiz',
    team: 'Engineering',
    status: 'not-started',
    priority: 'medium',
    startDate: '2026-07-06',
    dueDate: '2026-07-24',
    percentDone: 0,
    dependencies: 'LTL-2',
    linkedPRD: '',
    tags: ['Brand facing']
  },

  // Retail Media
  {
    id: 'RM-1',
    initiative: 'retail-media',
    stage: 'bidding',
    view: 'admin-internal',
    title: 'Auction engine spike',
    description:
      'Prototype a second-price auction for sponsored placements. Benchmark latency at 2k QPS.',
    owner: 'Sofia Ramos',
    team: 'Engineering',
    status: 'in-progress',
    priority: 'high',
    startDate: '2026-06-08',
    dueDate: '2026-06-30',
    percentDone: 40,
    dependencies: '',
    linkedPRD: 'https://prd.brightblue.co/rm-auction',
    tags: ['Internal']
  },
  {
    id: 'RM-2',
    initiative: 'retail-media',
    stage: 'bidding',
    view: 'customer-facing',
    title: 'Campaign budget builder UI',
    description:
      'Design and build the campaign setup screen where advertisers set daily budgets and bid caps.',
    owner: 'Jordan Kim',
    team: 'Design',
    status: 'not-started',
    priority: 'medium',
    startDate: '2026-06-22',
    dueDate: '2026-07-15',
    percentDone: 10,
    dependencies: 'RM-1',
    linkedPRD: '',
    tags: ['Brand facing']
  },
  {
    id: 'RM-3',
    initiative: 'retail-media',
    stage: 'acceptance-go-live',
    view: 'both',
    title: 'Reporting dashboard v1',
    description:
      'Impressions, clicks, spend, and ROAS reporting for live retail media campaigns.',
    owner: 'Sofia Ramos',
    team: 'Data',
    status: 'not-started',
    priority: 'high',
    startDate: '2026-07-13',
    dueDate: '2026-08-04',
    percentDone: 0,
    dependencies: 'RM-1',
    linkedPRD: 'https://prd.brightblue.co/rm-reporting',
    tags: ['Reporting', 'Brand facing']
  },

  // Exclusive Storefront
  {
    id: 'ES-1',
    initiative: 'exclusive-storefront',
    stage: 'bidding',
    view: 'customer-facing',
    title: 'Storefront theme templates',
    description:
      'Ship three branded storefront templates advertisers can customize with logo and colors.',
    owner: 'Jordan Kim',
    team: 'Design',
    status: 'in-progress',
    priority: 'medium',
    startDate: '2026-06-15',
    dueDate: '2026-07-08',
    percentDone: 65,
    dependencies: '',
    linkedPRD: 'https://prd.brightblue.co/es-templates',
    tags: ['Brand facing']
  },
  {
    id: 'ES-2',
    initiative: 'exclusive-storefront',
    stage: 'acceptance-go-live',
    view: 'admin-internal',
    title: 'Storefront approval queue',
    description:
      'Internal review queue so ops can approve storefronts before they go live.',
    owner: 'Dana Ortiz',
    team: 'Operations',
    status: 'not-started',
    priority: 'low',
    startDate: '2026-07-06',
    dueDate: '2026-06-25',
    percentDone: 0,
    dependencies: 'ES-1',
    linkedPRD: ''
  },

  // Boost My Listing
  {
    id: 'BML-1',
    initiative: 'boost-my-listing',
    stage: 'bidding',
    view: 'customer-facing',
    title: 'One-click boost purchase',
    description:
      'Let sellers boost a single listing for a fixed fee with a one-click checkout.',
    owner: 'Marcus Lee',
    team: 'Engineering',
    status: 'done',
    priority: 'high',
    startDate: '2026-05-11',
    dueDate: '2026-06-02',
    percentDone: 100,
    dependencies: '',
    linkedPRD: 'https://prd.brightblue.co/bml-checkout',
    tags: ['Brand facing', 'Commercial pricing']
  },
  {
    id: 'BML-2',
    initiative: 'boost-my-listing',
    stage: 'post-go-live',
    view: 'both',
    title: 'Boost performance insights',
    description:
      'Show sellers before and after metrics so they can see the lift from boosting.',
    owner: 'Priya Shah',
    team: 'Data',
    status: 'in-progress',
    priority: 'medium',
    startDate: '2026-06-18',
    dueDate: '2026-07-10',
    percentDone: 30,
    dependencies: 'BML-1',
    linkedPRD: '',
    tags: ['Reporting']
  },

  // Media Only
  {
    id: 'MO-1',
    initiative: 'media-only',
    stage: 'bidding',
    view: 'admin-internal',
    title: 'Media-only inventory model',
    description:
      'Define the standalone media inventory that is not tied to a product listing.',
    owner: 'Sofia Ramos',
    team: 'Product',
    status: 'not-started',
    priority: 'medium',
    startDate: '2026-07-01',
    dueDate: '2026-07-22',
    percentDone: 0,
    dependencies: '',
    linkedPRD: ''
  },

  // Local & Small Business
  {
    id: 'LSB-1',
    initiative: 'local-small-business',
    stage: 'bidding',
    view: 'customer-facing',
    title: 'Simplified onboarding for SMBs',
    description:
      'A lightweight three-step onboarding tuned for local businesses with no ad experience.',
    owner: 'Jordan Kim',
    team: 'Design',
    status: 'in-progress',
    priority: 'high',
    startDate: '2026-06-09',
    dueDate: '2026-06-29',
    percentDone: 45,
    dependencies: '',
    linkedPRD: 'https://prd.brightblue.co/lsb-onboarding'
  },
  {
    id: 'LSB-2',
    initiative: 'local-small-business',
    stage: 'acceptance-go-live',
    view: 'both',
    title: 'Local radius targeting',
    description:
      'Let small businesses target customers within a set radius of their location.',
    owner: 'Marcus Lee',
    team: 'Engineering',
    status: 'not-started',
    priority: 'medium',
    startDate: '2026-07-13',
    dueDate: '2026-08-08',
    percentDone: 0,
    dependencies: 'LSB-1',
    linkedPRD: ''
  },

  // Platform & Infra
  {
    id: 'INF-1',
    initiative: 'platform-infra',
    stage: 'bidding',
    view: 'admin-internal',
    title: 'Shared billing service',
    description:
      'Centralize billing across all initiatives so each does not build its own charge logic.',
    owner: 'Dana Ortiz',
    team: 'Engineering',
    status: 'in-progress',
    priority: 'urgent',
    startDate: '2026-05-26',
    dueDate: '2026-06-30',
    percentDone: 70,
    dependencies: '',
    linkedPRD: 'https://prd.brightblue.co/inf-billing'
  },
  {
    id: 'INF-2',
    initiative: 'platform-infra',
    stage: 'post-go-live',
    view: 'admin-internal',
    title: 'Observability and alerting',
    description:
      'Dashboards and on-call alerts for the auction, billing, and reporting pipelines.',
    owner: 'Sofia Ramos',
    team: 'Engineering',
    status: 'not-started',
    priority: 'high',
    startDate: '2026-07-20',
    dueDate: '2026-08-15',
    percentDone: 0,
    dependencies: 'INF-1',
    linkedPRD: ''
  }
]
