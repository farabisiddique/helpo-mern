/* eslint-disable no-console */
/**
 * Demo seeder. Run with: `npm run seed --prefix server`
 *
 * WIPES users, orders, and bids, then re-creates a curated dataset that
 * exercises every UI view (Seeker managing bids, Helper marking complete,
 * Bidder placing/withdrawing, all 5 order statuses, all 4 bid statuses).
 *
 * Demo login: demo@helpo.test / helpo1234  (this user has the most activity).
 */

require('dotenv').config();

const dns = require('dns');
// Same DNS workaround the main server uses — the user's network refuses SRV
// lookups, so node can't resolve mongodb+srv:// without these public resolvers.
dns.setServers(['8.8.8.8', '1.1.1.1']);

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const Order = require('../src/models/Order');
const Bid = require('../src/models/Bid');
const Review = require('../src/models/Review');
const Notification = require('../src/models/Notification');
const ChatThread = require('../src/models/ChatThread');
const Message = require('../src/models/Message');
const Admin = require('../src/models/Admin');
const Setting = require('../src/models/Setting');
const Category = require('../src/models/Category');
const Skill = require('../src/models/Skill');
const Wallet = require('../src/models/Wallet');
const WalletTransaction = require('../src/models/WalletTransaction');
const { DEFAULT_PLATFORM_FEE_PERCENT, DEFAULT_MIN_WITHDRAWAL_AMOUNT } = require('../src/lib/settings');
const { credit } = require('../src/lib/wallet');
const { toCents } = require('../src/lib/money');

const PASSWORD = 'helpo1234';

const SAMPLE_USERS = [
  {
    email: 'demo@helpo.test', name: 'Demo User',
    designation: 'Full Stack Developer',
    location: 'Boston, MA',
    lat: 42.3601, lng: -71.0589, // Downtown Boston
    bio: "I'm here to test HELPO end-to-end. Build websites by day, edit podcasts by night, and have done a few people's taxes on the side. Always up for an interesting problem.",
    avatarUrl: '/img/propic.jpg',
    coverUrl: '/img/profCover.jpeg',
    skills: ['React', 'Node.js', 'Audio editing', 'Tax basics'],
    categories: ['web dev', 'media', 'tax'],
    portfolio: ['/img/sliderimg1.jpg', '/img/sliderimg2.jpg', '/img/sliderimg3.jpg', '/img/sliderimg4.jpg'],
    socials: { facebook: 'https://facebook.com/demo', linkedin: 'https://linkedin.com/in/demo' },
  },
  {
    email: 'alice@helpo.test', name: 'Alice Chen',
    designation: 'Web Developer',
    location: 'Cambridge, MA',
    lat: 42.3736, lng: -71.1097, // Cambridge — ~4 km from downtown Boston
    bio: 'Front-end engineer with 6 years of experience. Weekend handywoman. I help neighbors with everything from React bugs to flat-pack furniture.',
    skills: ['React', 'TypeScript', 'CSS', 'Furniture assembly'],
    categories: ['web dev', 'handyman'],
    socials: { instagram: 'https://instagram.com/alice', linkedin: 'https://linkedin.com/in/alice' },
  },
  {
    email: 'bob@helpo.test', name: 'Bob Martinez',
    designation: 'Mover & Handyman',
    location: 'Somerville, MA',
    lat: 42.3876, lng: -71.0995, // Somerville — ~4.5 km from downtown Boston
    bio: 'Have truck, will travel. 10+ years of moving heavy things, hanging shelves, and assembling things from confusing instructions.',
    skills: ['Moving', 'Furniture assembly', 'Light handyman'],
    categories: ['errands', 'handyman'],
    socials: { facebook: 'https://facebook.com/bob' },
  },
  {
    email: 'carol@helpo.test', name: 'Carol Singh',
    designation: 'Audio Engineer',
    location: 'Back Bay, Boston, MA',
    lat: 42.3503, lng: -71.0810, // Back Bay — ~2 km from downtown Boston
    bio: 'Audio engineer at a podcast network. I edit conversations into stories. Logic Pro and iZotope RX are my best friends.',
    skills: ['Logic Pro', 'iZotope RX', 'Mastering', 'Mixing'],
    categories: ['media'],
    portfolio: ['/img/sliderimg2.jpg', '/img/sliderimg4.jpg'],
    socials: { instagram: 'https://instagram.com/carol', linkedin: 'https://linkedin.com/in/carol' },
  },
  {
    email: 'david@helpo.test', name: "David O'Brien",
    designation: 'Math Tutor',
    location: 'Fenway, Boston, MA',
    lat: 42.3429, lng: -71.0965, // Fenway — ~3.5 km from downtown Boston
    bio: 'Former high-school math teacher, now tutoring K–12 and undergrad. Algebra, geometry, calculus, stats. Patient, methodical, no shame in not knowing — yet.',
    skills: ['Algebra', 'Calculus', 'SAT prep', 'Statistics'],
    categories: ['tutoring'],
    socials: {},
  },
  {
    email: 'eve@helpo.test', name: 'Eve Yamamoto',
    designation: 'CPA',
    location: 'Boston, MA',
    lat: 42.3555, lng: -71.0655, // Financial District — ~1 km from downtown Boston
    bio: 'Licensed CPA, 8 years filing personal and small-business returns. Specialty in rental property and freelancer income. Plain-English tax explanations on request.',
    skills: ['Tax filing', 'Bookkeeping', 'QuickBooks', 'Schedule E'],
    categories: ['tax'],
    socials: { linkedin: 'https://linkedin.com/in/eve' },
  },
  {
    email: 'frank@helpo.test', name: 'Frank Müller',
    designation: 'IT Consultant',
    location: 'Denver, CO',
    lat: 39.7392, lng: -104.9903, // Denver — deliberately far, so radius search excludes him
    bio: 'IT consultant. I make wifi work, smart-home gear behave, and computers stop crashing. Comfortable with networking, devices, and the inside of a router.',
    skills: ['Networking', 'Smart home', 'Eero', 'Home Assistant'],
    categories: ['it'],
    currency: 'EUR',
    socials: {},
  },
  {
    email: 'grace@helpo.test', name: 'Grace Lee',
    designation: 'Photographer',
    location: 'Miami, FL',
    lat: 25.7617, lng: -80.1918, // Miami — deliberately far, so radius search excludes her
    bio: 'Event and portrait photographer. Weddings, headshots, real estate, brand shoots. Sony shooter, work fast, deliver fast.',
    skills: ['Event photography', 'Headshots', 'Real estate', 'Lightroom'],
    categories: ['photography'],
    currency: 'BDT',
    portfolio: ['/img/sliderimg1.jpg', '/img/sliderimg3.jpg', '/img/heroImage.jpg'],
    socials: { instagram: 'https://instagram.com/grace', facebook: 'https://facebook.com/grace' },
  },
];

async function main() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is not set. Edit server/.env first.');
    process.exit(1);
  }

  await connectDB(process.env.MONGO_URI);

  console.log('[seed] wiping users, orders, bids, reviews, notifications, chats, admins, settings, categories…');
  await Promise.all([
    User.deleteMany({}),
    Order.deleteMany({}),
    Bid.deleteMany({}),
    Review.deleteMany({}),
    Notification.deleteMany({}),
    ChatThread.deleteMany({}),
    Message.deleteMany({}),
    Admin.deleteMany({}),
    Setting.deleteMany({}),
    Category.deleteMany({}),
    Skill.deleteMany({}),
    Wallet.deleteMany({}),
    WalletTransaction.deleteMany({}),
  ]);

  console.log('[seed] creating admin, settings, categories…');
  const adminPasswordHash = await bcrypt.hash(PASSWORD, 10);
  await Admin.create({
    email: 'admin@helpo.test',
    name: 'Platform Admin',
    passwordHash: adminPasswordHash,
    isSuperAdmin: true,
  });

  await Setting.create({
    key: 'global',
    platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT,
    minWithdrawalAmount: DEFAULT_MIN_WITHDRAWAL_AMOUNT,
  });

  // Slugs match the strings the existing demo orders already use as
  // free-form categories (errands, tutoring, pet care, web dev, media, etc.)
  // so the dynamic <select> on OrderNew shows familiar buckets immediately.
  await Category.create([
    { slug: 'errands',    name: 'Errands & moving',    iconName: 'box-seam',     sortOrder: 10, description: 'Pickup, drop-off, packing, light moving help.' },
    { slug: 'handyman',   name: 'Handyman & repairs',  iconName: 'tools',        sortOrder: 20, description: 'Furniture assembly, hanging shelves, small fixes.' },
    { slug: 'tutoring',   name: 'Tutoring',            iconName: 'mortarboard',  sortOrder: 30, description: 'Academic tutoring, test prep, language learning.' },
    { slug: 'web dev',    name: 'Web development',     iconName: 'code-slash',   sortOrder: 40, description: 'Websites, landing pages, fixing bugs.' },
    { slug: 'media',      name: 'Audio & video',       iconName: 'mic',          sortOrder: 50, description: 'Podcast editing, video editing, transcription.' },
    { slug: 'pet care',   name: 'Pet care',            iconName: 'github',       sortOrder: 60, description: 'Walks, sitting, drop-in visits.' },
    { slug: 'photography', name: 'Photography',        iconName: 'camera',       sortOrder: 70, description: 'Events, headshots, real estate, products.' },
    { slug: 'tax',        name: 'Tax & bookkeeping',   iconName: 'calculator',   sortOrder: 80, description: 'Tax filing, bookkeeping, financial admin.' },
    { slug: 'it',         name: 'IT & smart home',     iconName: 'router',       sortOrder: 90, description: 'Wifi help, smart home setup, device support.' },
  ]);

  // Skill set covers everything the demo users advertise + a handful of
  // common adjacent ones so the picker isn't empty for new signups either.
  const SKILL_DEFS = [
    { slug: 'react',                name: 'React' },
    { slug: 'node-js',              name: 'Node.js' },
    { slug: 'typescript',           name: 'TypeScript' },
    { slug: 'css',                  name: 'CSS' },
    { slug: 'html',                 name: 'HTML' },
    { slug: 'audio-editing',        name: 'Audio editing' },
    { slug: 'tax-basics',           name: 'Tax basics' },
    { slug: 'tax-filing',           name: 'Tax filing' },
    { slug: 'bookkeeping',          name: 'Bookkeeping' },
    { slug: 'quickbooks',           name: 'QuickBooks' },
    { slug: 'schedule-e',           name: 'Schedule E' },
    { slug: 'furniture-assembly',   name: 'Furniture assembly' },
    { slug: 'moving',               name: 'Moving' },
    { slug: 'light-handyman',       name: 'Light handyman' },
    { slug: 'logic-pro',            name: 'Logic Pro' },
    { slug: 'izotope-rx',           name: 'iZotope RX' },
    { slug: 'mastering',            name: 'Mastering' },
    { slug: 'mixing',               name: 'Mixing' },
    { slug: 'algebra',              name: 'Algebra' },
    { slug: 'calculus',             name: 'Calculus' },
    { slug: 'sat-prep',             name: 'SAT prep' },
    { slug: 'statistics',           name: 'Statistics' },
    { slug: 'networking',           name: 'Networking' },
    { slug: 'smart-home',           name: 'Smart home' },
    { slug: 'eero',                 name: 'Eero' },
    { slug: 'home-assistant',       name: 'Home Assistant' },
    { slug: 'event-photography',    name: 'Event photography' },
    { slug: 'headshots',            name: 'Headshots' },
    { slug: 'real-estate-photo',    name: 'Real estate photography' },
    { slug: 'lightroom',            name: 'Lightroom' },
    { slug: 'figma',                name: 'Figma' },
    { slug: 'wordpress',            name: 'WordPress' },
    { slug: 'python',               name: 'Python' },
    { slug: 'spanish-tutoring',     name: 'Spanish tutoring' },
  ];
  await Skill.create(SKILL_DEFS.map((s, i) => ({ ...s, sortOrder: i + 1 })));

  // Map the human-readable skill names the SAMPLE_USERS arrays currently use
  // to the canonical slugs we just seeded.
  const SKILL_NAME_TO_SLUG = Object.fromEntries(SKILL_DEFS.map((s) => [s.name, s.slug]));
  SAMPLE_USERS.forEach((u) => {
    if (Array.isArray(u.skills)) {
      u.skills = u.skills
        .map((label) => SKILL_NAME_TO_SLUG[label] || null)
        .filter(Boolean);
    }
  });

  console.log('[seed] creating users…');
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const userDocs = await User.create(
    SAMPLE_USERS.map(({ lat, lng, ...u }) => ({
      ...u,
      passwordHash,
      emailVerified: true,
      // GeoJSON stores [lng, lat]. Only set when we have coordinates.
      geo: (typeof lat === 'number' && typeof lng === 'number')
        ? { type: 'Point', coordinates: [lng, lat] }
        : undefined,
    }))
  );
  // Look up by short alias (the part before @)
  const u = Object.fromEntries(
    userDocs.map((doc) => [doc.email.split('@')[0], doc])
  );

  console.log('[seed] creating orders + bids…');
  let orderCount = 0;
  let bidCount = 0;
  let reviewCount = 0;
  let notifCount = 0;
  let chatCount = 0;
  let chatMsgCount = 0;

  // -----------------------------------------------------------
  // 1. OPEN — demo posted, three pending bids waiting for review
  // -----------------------------------------------------------
  const o1 = await Order.create({
    seekerId: u.demo._id,
    title: 'Help me move a couch on Saturday',
    description: 'Two-seater leather couch from a 3rd-floor walk-up to a ground-floor apartment 8 blocks away. Need someone with a truck and an extra pair of hands.',
    category: 'errands',
    maxCommission: 80,
    status: 'open',
  });
  await Bid.create([
    { orderId: o1._id, helperId: u.alice._id, amount: 70, message: "I have an SUV — should fit a 2-seater. Free Saturday morning.",      status: 'pending' },
    { orderId: o1._id, helperId: u.bob._id,   amount: 75, message: "Pickup truck + dolly. Done a dozen of these. Let's do it.",          status: 'pending' },
    { orderId: o1._id, helperId: u.frank._id, amount: 80, message: "I can bring a friend if needed. Free anytime Saturday.",             status: 'pending' },
  ]);
  orderCount++; bidCount += 3;

  // -----------------------------------------------------------
  // 2. OPEN — alice posted, demo placed a pending bid (so demo's My Bids has data)
  // -----------------------------------------------------------
  const o2 = await Order.create({
    seekerId: u.alice._id,
    title: 'Tutor my daughter in 9th-grade algebra',
    description: 'She has a quiz coming up Friday on quadratics and is stuck on factoring. Looking for 1–2 sessions this week, ideally evenings.',
    category: 'tutoring',
    maxCommission: 40,
    status: 'open',
  });
  await Bid.create([
    { orderId: o2._id, helperId: u.demo._id,  amount: 35, message: "I tutored math through college. Can do Tue and Thu evening over Zoom.", status: 'pending' },
    { orderId: o2._id, helperId: u.david._id, amount: 30, message: "Math teacher by training. Happy to help her get unstuck.",              status: 'pending' },
    { orderId: o2._id, helperId: u.eve._id,   amount: 40, message: "I tutored part-time during my CPA studies. Available evenings.",        status: 'pending' },
  ]);
  orderCount++; bidCount += 3;

  // -----------------------------------------------------------
  // 3. OPEN — bob posted, no bids yet (empty-bid-state demo)
  // -----------------------------------------------------------
  const o3 = await Order.create({
    seekerId: u.bob._id,
    title: 'Walk my dog twice this weekend',
    description: 'Energetic 3-year-old golden retriever. Two 45-min walks each day, Saturday and Sunday. He loves people.',
    category: 'pet care',
    maxCommission: 50,
    status: 'open',
  });
  orderCount++;

  // -----------------------------------------------------------
  // 4. OPEN — carol posted, demo has NOT bid (so demo sees the bid form on this one)
  // -----------------------------------------------------------
  const o4 = await Order.create({
    seekerId: u.carol._id,
    title: 'Set up a wifi mesh network in my home',
    description: 'Three-bedroom apartment, Eero Pro 6 hardware already purchased. Need someone to install nodes, configure SSIDs, and get my smart-home devices reconnected.',
    category: 'tech support',
    maxCommission: 120,
    status: 'open',
  });
  await Bid.create([
    { orderId: o4._id, helperId: u.frank._id, amount: 100, message: "Networking is my day job. Can do this in 90 minutes.",         status: 'pending' },
    { orderId: o4._id, helperId: u.grace._id, amount: 110, message: "Done several Eero installs. Can come by tomorrow evening.",    status: 'pending' },
  ]);
  orderCount++; bidCount += 2;

  // -----------------------------------------------------------
  // 5. IN_PROGRESS — demo posted, alice was accepted (others rejected)
  //    Demo views it as Seeker, sees alice's bid as accepted, others rejected.
  // -----------------------------------------------------------
  const o5 = await Order.create({
    seekerId: u.demo._id,
    helperId: u.alice._id,
    title: 'Build me a simple website for my bakery',
    description: 'Single-page site: hero image, menu, hours, contact form. Custom domain already registered. I have all the photos and copy ready.',
    category: 'web dev',
    maxCommission: 600,
    agreedCommission: 500,
    status: 'in_progress',
  });
  const o5Accepted = await Bid.create({
    orderId: o5._id, helperId: u.alice._id, amount: 500,
    message: "Astro + a CMS for the menu. 1-week turnaround.",
    status: 'accepted',
  });
  await Bid.create([
    { orderId: o5._id, helperId: u.bob._id,   amount: 580, message: "I do these in WordPress, fast and proven.", status: 'rejected' },
    { orderId: o5._id, helperId: u.carol._id, amount: 600, message: "Squarespace expert, 3-day turnaround.",     status: 'rejected' },
  ]);
  o5.acceptedBidId = o5Accepted._id;
  await o5.save();
  orderCount++; bidCount += 3;

  // -----------------------------------------------------------
  // 6. IN_PROGRESS — carol posted, DEMO is the assigned helper
  //    Demo views it -> HelperAssignedView -> can click "Mark as completed".
  // -----------------------------------------------------------
  const o6 = await Order.create({
    seekerId: u.carol._id,
    helperId: u.demo._id,
    title: 'Edit a 30-min podcast episode',
    description: 'Two-host conversational podcast. Need: noise reduction, level matching, music bed under intro/outro, and a 1-min trailer cut.',
    category: 'media',
    maxCommission: 80,
    agreedCommission: 70,
    status: 'in_progress',
  });
  const o6Accepted = await Bid.create({
    orderId: o6._id, helperId: u.demo._id, amount: 70,
    message: "Logic Pro + iZotope RX. 24-hour turnaround.",
    status: 'accepted',
  });
  await Bid.create([
    { orderId: o6._id, helperId: u.david._id, amount: 75, message: "Reaper + RX. Quick turnaround.",            status: 'rejected' },
    { orderId: o6._id, helperId: u.eve._id,   amount: 80, message: "Pro Tools, 5+ years editing podcasts.",     status: 'rejected' },
  ]);
  o6.acceptedBidId = o6Accepted._id;
  await o6.save();
  orderCount++; bidCount += 3;

  // -----------------------------------------------------------
  // 7. COMPLETED — demo posted, bob marked complete. Demo can verify.
  // -----------------------------------------------------------
  const o7 = await Order.create({
    seekerId: u.demo._id,
    helperId: u.bob._id,
    title: 'Help organizing my garage',
    description: 'Two-car garage, mostly bins and tools. Need to sort into keep / donate / trash, then build a basic shelving system on the back wall.',
    category: 'errands',
    maxCommission: 100,
    agreedCommission: 90,
    status: 'completed',
    completedAt: new Date(Date.now() - 1000 * 60 * 60 * 8), // 8 hours ago
  });
  const o7Accepted = await Bid.create({
    orderId: o7._id, helperId: u.bob._id, amount: 90,
    message: "I do this professionally. Done in a Saturday.",
    status: 'accepted',
  });
  await Bid.create({
    orderId: o7._id, helperId: u.alice._id, amount: 100,
    message: "Half a day, plus I'll donate the donate-pile for you.",
    status: 'rejected',
  });
  o7.acceptedBidId = o7Accepted._id;
  await o7.save();
  orderCount++; bidCount += 2;

  // -----------------------------------------------------------
  // 8. VERIFIED — eve posted, DEMO was the helper (full lifecycle done)
  //    Demo's My Bids will show this; OrderDetail -> HelperAssignedView shows verified.
  // -----------------------------------------------------------
  const o8 = await Order.create({
    seekerId: u.eve._id,
    helperId: u.demo._id,
    title: 'Federal + state tax filing for last year',
    description: "W-2 income only, one rental property, standard deductions otherwise. Need it filed before deadline.",
    category: 'professional',
    maxCommission: 150,
    agreedCommission: 130,
    status: 'verified',
    completedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 14), // 14 days ago
    verifiedAt:  new Date(Date.now() - 1000 * 60 * 60 * 24 * 13), // 13 days ago
  });
  const o8Accepted = await Bid.create({
    orderId: o8._id, helperId: u.demo._id, amount: 130,
    message: "CPA-trained. Can handle the rental Schedule E cleanly.",
    status: 'accepted',
  });
  await Bid.create({
    orderId: o8._id, helperId: u.frank._id, amount: 145,
    message: "I do my own taxes every year, comfortable with rentals.",
    status: 'rejected',
  });
  o8.acceptedBidId = o8Accepted._id;
  await o8.save();
  orderCount++; bidCount += 2;
  await Review.create([
    { orderId: o8._id, reviewerId: u.eve._id,  revieweeId: u.demo._id, rating: 5,
      text: "Filed everything cleanly and explained every line. Patient with my dumb questions about Schedule E. Hire again in a heartbeat." },
    { orderId: o8._id, reviewerId: u.demo._id, revieweeId: u.eve._id,  rating: 5,
      text: "Eve was super organized — had every document ready and answered follow-ups within minutes. Easiest filing I've ever done." },
  ]);
  reviewCount += 2;

  // -----------------------------------------------------------
  // 9. CANCELLED — frank posted, then cancelled (bids auto-rejected on cancel)
  // -----------------------------------------------------------
  const o9 = await Order.create({
    seekerId: u.frank._id,
    title: 'Deliver groceries (no car required)',
    description: "Walking distance to the store from my place. Just need someone to pick up a small order and bring it back.",
    category: 'errands',
    maxCommission: 25,
    status: 'cancelled',
  });
  await Bid.create([
    { orderId: o9._id, helperId: u.david._id, amount: 20, message: "I live nearby, can do this any time.", status: 'rejected' },
    { orderId: o9._id, helperId: u.grace._id, amount: 25, message: "I'm walking by anyway tomorrow.",      status: 'rejected' },
  ]);
  orderCount++; bidCount += 2;

  // -----------------------------------------------------------
  // 10–13. Past VERIFIED orders with mutual reviews — populate
  //        ratings on bob, carol, frank, grace, alice profiles.
  // -----------------------------------------------------------
  async function makeVerifiedWithReviews({ seeker, helper, title, description, category, max, agreed,
                                            seekerStars, seekerText, helperStars, helperText, daysAgo = 30 }) {
    const completedAt = new Date(Date.now() - 1000 * 60 * 60 * 24 * (daysAgo + 1));
    const verifiedAt  = new Date(Date.now() - 1000 * 60 * 60 * 24 * daysAgo);
    const order = await Order.create({
      seekerId: seeker._id, helperId: helper._id,
      title, description, category, maxCommission: max, agreedCommission: agreed,
      status: 'verified', completedAt, verifiedAt,
    });
    const accepted = await Bid.create({ orderId: order._id, helperId: helper._id, amount: agreed, message: 'Happy to help.', status: 'accepted' });
    order.acceptedBidId = accepted._id;
    await order.save();
    await Review.create([
      { orderId: order._id, reviewerId: seeker._id, revieweeId: helper._id, rating: seekerStars, text: seekerText },
      { orderId: order._id, reviewerId: helper._id, revieweeId: seeker._id, rating: helperStars, text: helperText },
    ]);
    orderCount++; bidCount += 1; reviewCount += 2;
  }

  await makeVerifiedWithReviews({
    seeker: u.alice, helper: u.bob,
    title: 'Move a desk and dresser to a new apartment',
    description: 'Two large items across town, 3rd-floor walk-up to elevator building. Took about 90 minutes plus drive time.',
    category: 'errands', max: 120, agreed: 100, daysAgo: 25,
    seekerStars: 5, seekerText: "Bob showed up on time, careful with the corners, and somehow the dresser didn't even leave a scuff. Tipped him for the trouble.",
    helperStars: 5, helperText: "Alice had everything wrapped and ready, building staff knew we were coming. Painless gig.",
  });

  await makeVerifiedWithReviews({
    seeker: u.david, helper: u.carol,
    title: 'Clean up audio for an online lecture series',
    description: 'Six 50-minute lectures recorded on a USB mic. Removed mouse clicks, levelled the dialogue, exported as MP3.',
    category: 'media', max: 250, agreed: 220, daysAgo: 22,
    seekerStars: 5, seekerText: "Night and day difference. Got back files I can actually publish, and turnaround was 36 hours.",
    helperStars: 4, helperText: "Smooth project. Files were well-labelled. Would have liked the source files unlocked from the start.",
  });

  await makeVerifiedWithReviews({
    seeker: u.grace, helper: u.frank,
    title: 'Replace flaky home wifi with a mesh network',
    description: 'Old single-router setup replaced with three Eero nodes. Migrated 18 smart-home devices, no downtime longer than 2 minutes.',
    category: 'tech support', max: 150, agreed: 140, daysAgo: 18,
    seekerStars: 5, seekerText: "Frank labelled every cable and explained what each node was doing. My HomeKit is finally usable.",
    helperStars: 5, helperText: "Grace had the new gear out of the box and ready to go. In and out in 90 minutes.",
  });

  await makeVerifiedWithReviews({
    seeker: u.eve, helper: u.grace,
    title: 'Photography for a small office holiday party',
    description: '40-person event, 3 hours, casual coverage plus a few group shots. ~80 edited photos delivered.',
    category: 'events', max: 500, agreed: 450, daysAgo: 12,
    seekerStars: 5, seekerText: "Grace blended in, didn't make anyone feel posed, and the photos arrived 3 days later edited beautifully.",
    helperStars: 5, helperText: "Eve was a fantastic point of contact — clear brief, easy day. Would shoot her events again.",
  });

  // Plus one extra review on demo (so demo's profile shows multiple reviews from different people)
  // Demo also helped frank in the past — quick 4-star.
  await makeVerifiedWithReviews({
    seeker: u.frank, helper: u.demo,
    title: 'Build me a one-page portfolio site',
    description: 'Single-page site with hero, project grid, contact form. Hosted on Netlify.',
    category: 'web dev', max: 400, agreed: 350, daysAgo: 35,
    seekerStars: 4, seekerText: "Site looks great and works. One round of revisions took longer than I'd hoped, but the result is solid.",
    helperStars: 5, helperText: "Frank was decisive about what he wanted and gave good feedback fast.",
  });

  // -----------------------------------------------------------
  // Notifications — populate the demo user's bell with real items
  // so the prototype shows immediate signal.
  // -----------------------------------------------------------
  console.log('[seed] creating notifications…');
  const now = Date.now();
  const minsAgo = (m) => new Date(now - m * 60 * 1000);
  const hoursAgo = (h) => new Date(now - h * 60 * 60 * 1000);
  const daysAgo  = (d) => new Date(now - d * 24 * 60 * 60 * 1000);

  await Notification.create([
    // Three pending bids on demo's "move a couch" order — most recent unread items
    { userId: u.demo._id, actorId: u.frank._id, type: 'bid_placed', read: false,
      title: `Frank Müller placed a bid of $80 on "Help me move a couch on Saturday"`,
      link: `/orders/${o1._id}`, orderId: o1._id, createdAt: minsAgo(15), updatedAt: minsAgo(15) },
    { userId: u.demo._id, actorId: u.bob._id, type: 'bid_placed', read: false,
      title: `Bob Martinez placed a bid of $75 on "Help me move a couch on Saturday"`,
      link: `/orders/${o1._id}`, orderId: o1._id, createdAt: hoursAgo(2), updatedAt: hoursAgo(2) },
    { userId: u.demo._id, actorId: u.alice._id, type: 'bid_placed', read: false,
      title: `Alice Chen placed a bid of $70 on "Help me move a couch on Saturday"`,
      link: `/orders/${o1._id}`, orderId: o1._id, createdAt: hoursAgo(5), updatedAt: hoursAgo(5) },

    // Carol accepted demo's bid on the podcast order — unread
    { userId: u.demo._id, actorId: u.carol._id, type: 'bid_accepted', read: false,
      title: `Carol Singh accepted your bid on "Edit a 30-min podcast episode"`,
      link: `/orders/${o6._id}`, orderId: o6._id, createdAt: hoursAgo(8), updatedAt: hoursAgo(8) },

    // Eve's verification + review on demo's tax filing — already read (older)
    { userId: u.demo._id, actorId: u.eve._id, type: 'review_received', read: true,
      title: `Eve Yamamoto left you a 5-star review on "Federal + state tax filing for last year"`,
      link: `/orders/${o8._id}`, orderId: o8._id, createdAt: daysAgo(13), updatedAt: daysAgo(13) },
    { userId: u.demo._id, actorId: u.eve._id, type: 'order_verified', read: true,
      title: `Eve Yamamoto verified your work on "Federal + state tax filing for last year"`,
      link: `/orders/${o8._id}`, orderId: o8._id, createdAt: daysAgo(13), updatedAt: daysAgo(13) },
  ]);
  notifCount += 6;

  // A couple for Alice too, so logging in as alice@helpo.test also shows signal
  await Notification.create([
    { userId: u.alice._id, actorId: u.demo._id, type: 'bid_accepted', read: false,
      title: `Demo User accepted your bid on "Build me a simple website for my bakery"`,
      link: `/orders/${o5._id}`, orderId: o5._id, createdAt: hoursAgo(20), updatedAt: hoursAgo(20) },
    { userId: u.alice._id, actorId: u.demo._id, type: 'bid_placed', read: false,
      title: `Demo User placed a bid of $35 on "Tutor my daughter in 9th-grade algebra"`,
      link: `/orders/${o2._id}`, orderId: o2._id, createdAt: hoursAgo(3), updatedAt: hoursAgo(3) },
  ]);
  notifCount += 2;

  // -----------------------------------------------------------
  // CHAT THREADS — a handful of realistic conversations so the
  // demo user's inbox is populated. Helper-side will mirror.
  // -----------------------------------------------------------
  async function makeChat({ order, seeker, helper, messages, unreadFor }) {
    const thread = await ChatThread.create({
      orderId: order._id,
      seekerId: seeker._id,
      helperId: helper._id,
    });
    const docs = [];
    for (const m of messages) {
      const sender = m.who === 'seeker' ? seeker._id : helper._id;
      docs.push({ threadId: thread._id, senderId: sender, text: m.text, createdAt: m.at, updatedAt: m.at });
    }
    const created = await Message.insertMany(docs);
    const last = created[created.length - 1];
    thread.lastMessageAt = last.createdAt;
    thread.lastMessageText = last.text.slice(0, 200);
    thread.lastMessageSenderId = last.senderId;
    if (unreadFor === 'seeker') thread.seekerUnread = messages.filter((m) => m.who === 'helper').length;
    if (unreadFor === 'helper') thread.helperUnread = messages.filter((m) => m.who === 'seeker').length;
    await thread.save();
    chatCount++;
    chatMsgCount += created.length;
  }

  // 1. demo (seeker of o1: couch move) ↔ bob — active negotiation, demo has 1 unread
  await makeChat({
    order: o1, seeker: u.demo, helper: u.bob,
    unreadFor: 'seeker',
    messages: [
      { who: 'helper', text: "Hey! Saw your couch-move order. I have a pickup with straps + a dolly. What's the pickup address?", at: hoursAgo(6) },
      { who: 'seeker', text: 'Thanks Bob! 412 Oak St, 3rd floor walk-up. Drop is 8 blocks east.', at: hoursAgo(5) },
      { who: 'helper', text: 'Easy. Want me there at 10am Saturday? I can be in and out in under an hour.', at: hoursAgo(4) },
      { who: 'seeker', text: '10am works. Door buzzer is broken so just call when you arrive.', at: hoursAgo(3) },
      { who: 'helper', text: 'Got it. One quick thing — is there an elevator or stairs only? Affects whether I bring my buddy.', at: hoursAgo(1) },
    ],
  });

  // 2. demo (bidder on o2: algebra tutoring) ↔ alice — alice accepted in a friendly back-and-forth
  await makeChat({
    order: o2, seeker: u.alice, helper: u.demo,
    unreadFor: 'helper',
    messages: [
      { who: 'seeker', text: "Hi! Your math background sounds perfect. Could you do Tuesday 7pm over Zoom?", at: daysAgo(2) },
      { who: 'helper', text: "Absolutely. I'll send a link Tuesday afternoon. Anything specific she's stuck on?", at: daysAgo(2) },
      { who: 'seeker', text: 'Factoring trinomials and the quadratic formula. She gets the mechanics but freezes on word problems.', at: daysAgo(2) },
      { who: 'helper', text: "Classic. I'll prep a handful of word problems we can walk through together.", at: daysAgo(1) },
      { who: 'seeker', text: 'Perfect, thank you! Going to accept your bid right now.', at: hoursAgo(20) },
    ],
  });

  // 3. demo (seeker of o4: bakery website, accepted alice) ↔ alice — short kickoff thread
  await makeChat({
    order: o5, seeker: u.demo, helper: u.alice,
    messages: [
      { who: 'seeker', text: "Hi Alice! Excited to work with you on the bakery site.", at: daysAgo(3) },
      { who: 'helper', text: "Same! Want to do a 20-min call this week so I can see the menu / branding you've already got?", at: daysAgo(3) },
      { who: 'seeker', text: 'Thursday afternoon works. I have a logo and rough copy in a Google Doc — sending it over.', at: daysAgo(2) },
      { who: 'helper', text: "Great. I'll mock something up in Figma before we talk so we can react to a draft instead of starting from zero.", at: daysAgo(2) },
    ],
  });

  // -----------------------------------------------------------
  // Wallets + escrow. Give every user a starting deposit so the demo can run
  // the full hire flow immediately, and reflect escrow state on non-open orders
  // so the model data is coherent (and verifying the "verify-ready" order pays).
  // -----------------------------------------------------------
  console.log('[seed] creating wallets + escrow ledger…');
  const STARTING_BALANCE = {
    demo: 1000, // plenty to accept bids and exercise withdrawal
    alice: 120, bob: 240, carol: 90, david: 60, eve: 310, frank: 75, grace: 180,
  };
  let walletCount = 0;
  for (const doc of userDocs) {
    const alias = doc.email.split('@')[0];
    const usd = STARTING_BALANCE[alias] ?? 100;
    await credit(doc._id, toCents(usd), { type: 'deposit', meta: { brand: 'Visa', last4: '4242' } });
    walletCount += 1;
  }

  // Reflect the escrow model on seeded orders so the documents are coherent:
  //  · open        → full budget (maxCommission) held
  //  · in_progress/completed → reduced to the agreed bid, still held
  //  · verified    → released
  await Order.updateMany(
    { status: 'open' },
    [{ $set: { escrowCents: { $round: [{ $multiply: ['$maxCommission', 100] }, 0] }, escrowStatus: 'held' } }]
  );
  await Order.updateMany(
    { status: { $in: ['in_progress', 'completed'] }, agreedCommission: { $ne: null } },
    [{ $set: { escrowCents: { $round: [{ $multiply: ['$agreedCommission', 100] }, 0] }, escrowStatus: 'held' } }]
  );
  await Order.updateMany(
    { status: 'verified', agreedCommission: { $ne: null } },
    [{ $set: { escrowCents: { $round: [{ $multiply: ['$agreedCommission', 100] }, 0] }, escrowStatus: 'released' } }]
  );

  console.log();
  console.log('======================================');
  console.log('  HELPO seed complete');
  console.log('======================================');
  console.log(`  ${userDocs.length} users · ${orderCount} orders · ${bidCount} bids · ${reviewCount} reviews · ${notifCount} notifications · ${chatCount} chat threads (${chatMsgCount} messages) · ${walletCount} wallets`);
  console.log();
  console.log('  Sample logins (all use password: ' + PASSWORD + ')');
  console.log('  --------------------------------------');
  SAMPLE_USERS.forEach((s) => console.log('  ' + s.email.padEnd(22) + s.name));
  console.log();
  console.log('  Admin login (separate page at /admin/login)');
  console.log('  --------------------------------------');
  console.log('  admin@helpo.test    Platform Admin');
  console.log();
  console.log('  Recommended demo login: demo@helpo.test');
  console.log('  This user has activity in every UI state:');
  console.log('   · My orders: open (with 3 bids), in-progress, completed (verify-ready)');
  console.log('   · My bids: pending, accepted (in-progress, can mark complete), accepted (verified)');
  console.log('   · Browse: 3 other open orders to bid on');
  console.log('======================================');

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
