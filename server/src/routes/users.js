const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const Review = require('../models/Review');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

const EDITABLE_FIELDS = ['name', 'designation', 'bio', 'location', 'avatarUrl', 'coverUrl', 'skills', 'categories', 'portfolio', 'socials', 'currency'];
const CURRENCIES = ['USD', 'EUR', 'BDT'];

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}
function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ============================================================
// AUTHENTICATED — must come before public /search and /:id matches
// ============================================================

// PATCH /api/users/me — update the logged-in user's profile
router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const updates = {};
    for (const key of EDITABLE_FIELDS) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.skills && !Array.isArray(updates.skills)) {
      return res.status(400).json({ error: 'skills must be an array of strings' });
    }
    if (updates.skills) {
      updates.skills = updates.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 30);
    }
    if (updates.categories && !Array.isArray(updates.categories)) {
      return res.status(400).json({ error: 'categories must be an array of slugs' });
    }
    if (updates.categories) {
      updates.categories = [...new Set(
        updates.categories.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
      )].slice(0, 12);
    }
    if (updates.portfolio && !Array.isArray(updates.portfolio)) {
      return res.status(400).json({ error: 'portfolio must be an array of image URLs' });
    }
    if (updates.portfolio) {
      updates.portfolio = updates.portfolio.map((s) => String(s).trim()).filter(Boolean).slice(0, 24);
    }
    if (updates.currency !== undefined && !CURRENCIES.includes(updates.currency)) {
      return res.status(400).json({ error: `currency must be one of ${CURRENCIES.join(', ')}` });
    }

    const user = await User.findByIdAndUpdate(req.userId, updates, {
      new: true,
      runValidators: true,
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: user.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// PUBLIC — search and read-only profile views (no auth required)
// ============================================================

// GET /api/users/search — search user profiles. Used by HelpersBrowse and
// the unified /search page (both Helpers and Seekers tabs).
//   ?q=...               text in name / designation / bio / skills / categories / location
//   ?location=...        partial match
//   ?skill=<slug>        single skill (matched against User.skills[])
//   ?category=<slug>     single category (matched against User.categories[])
//   ?minRating=4         minimum average rating
//   ?role=helper|seeker  filters by activity: seeker => has posted ≥1 order
//   ?minHelpedDone=N     filters helpers by verified orders helped on
//   ?minSoughtDone=N     filters seekers by total orders posted (any status)
//   ?sort=topRated|newest|mostHelped|mostPosted
router.get('/search', async (req, res, next) => {
  try {
    const { q, location, skill, category, minRating, role, minHelpedDone, minSoughtDone, sort } = req.query;

    const filter = {};
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [
        { name: re },
        { designation: re },
        { bio: re },
        { skills: re },
        { categories: re },
        { location: re },
      ];
    }
    if (location) filter.location = new RegExp(escapeRegex(location), 'i');
    if (skill) filter.skills = String(skill).toLowerCase().trim();
    if (category) filter.categories = String(category).toLowerCase().trim();

    // Cap raw fetch — for prototype scale this is fine.
    const users = await User.find(filter).limit(200).lean();

    const ids = users.map((u) => u._id);

    // Parallel aggregates: ratings, helped (verified orders as helper),
    // sought (any order as seeker). Cheap, well-indexed.
    const [ratings, helped, sought] = await Promise.all([
      Review.aggregate([
        { $match: { revieweeId: { $in: ids } } },
        { $group: { _id: '$revieweeId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { helperId: { $in: ids }, status: 'verified' } },
        { $group: { _id: '$helperId', count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { seekerId: { $in: ids } } },
        { $group: { _id: '$seekerId', count: { $sum: 1 } } },
      ]),
    ]);

    const ratingMap = Object.fromEntries(
      ratings.map((r) => [r._id.toString(), { avg: r.avg, count: r.count }])
    );
    const helpedMap = Object.fromEntries(helped.map((r) => [r._id.toString(), r.count]));
    const soughtMap = Object.fromEntries(sought.map((r) => [r._id.toString(), r.count]));

    let enriched = users.map((u) => {
      const r = ratingMap[u._id.toString()];
      return {
        id: u._id,
        name: u.name,
        designation: u.designation,
        avatarUrl: u.avatarUrl,
        location: u.location,
        bio: u.bio,
        skills: u.skills,
        categories: u.categories || [],
        avgRating: r ? Number(r.avg.toFixed(2)) : 0,
        reviewCount: r ? r.count : 0,
        helpedDone: helpedMap[u._id.toString()] || 0,
        soughtDone: soughtMap[u._id.toString()] || 0,
        createdAt: u.createdAt,
      };
    });

    if (role === 'seeker') {
      enriched = enriched.filter((u) => u.soughtDone > 0);
    }

    if (minRating) {
      const min = Number(minRating);
      if (Number.isFinite(min)) enriched = enriched.filter((u) => u.avgRating >= min);
    }
    if (minHelpedDone) {
      const min = Number(minHelpedDone);
      if (Number.isFinite(min)) enriched = enriched.filter((u) => u.helpedDone >= min);
    }
    if (minSoughtDone) {
      const min = Number(minSoughtDone);
      if (Number.isFinite(min)) enriched = enriched.filter((u) => u.soughtDone >= min);
    }

    if (sort === 'newest') {
      enriched.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } else if (sort === 'mostHelped') {
      enriched.sort((a, b) => b.helpedDone - a.helpedDone || b.avgRating - a.avgRating);
    } else if (sort === 'mostPosted') {
      enriched.sort((a, b) => b.soughtDone - a.soughtDone || new Date(b.createdAt) - new Date(a.createdAt));
    } else {
      // topRated default — by avg rating, then by review count, then alphabetical
      enriched.sort((a, b) =>
        b.avgRating - a.avgRating ||
        b.reviewCount - a.reviewCount ||
        (a.name || '').localeCompare(b.name || '')
      );
    }

    return res.json({ users: enriched.slice(0, 50) });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id — public profile + computed stats
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid user id' });

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [helpedDone, helpedActive, soughtDone, soughtActive, ratingAgg] = await Promise.all([
      Order.countDocuments({ helperId: id, status: 'verified' }),
      Order.countDocuments({ helperId: id, status: { $in: ['in_progress', 'completed'] } }),
      Order.countDocuments({ seekerId: id, status: 'verified' }),
      Order.countDocuments({ seekerId: id, status: { $in: ['open', 'in_progress', 'completed'] } }),
      Review.aggregate([
        { $match: { revieweeId: new mongoose.Types.ObjectId(id) } },
        { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ]);

    const ratingRow = ratingAgg[0] || { avg: 0, count: 0 };

    return res.json({
      user: user.toPublicJSON(),
      stats: {
        helpedDone,
        helpedActive,
        soughtDone,
        soughtActive,
        reviews: ratingRow.count,
        avgRating: ratingRow.avg ? Number(ratingRow.avg.toFixed(2)) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id/reviews — reviews left ABOUT this user
router.get('/:id/reviews', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid user id' });
    const reviews = await Review.find({ revieweeId: id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('reviewerId', 'name avatarUrl designation')
      .populate('orderId', 'title');
    return res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id/orders/done — orders this user helped on (completed/verified)
router.get('/:id/orders/done', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid user id' });
    const orders = await Order.find({ helperId: id, status: { $in: ['completed', 'verified'] } })
      .sort({ verifiedAt: -1, completedAt: -1 })
      .limit(50)
      .populate('seekerId', 'name avatarUrl');
    return res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id/orders/received — orders posted by this user
router.get('/:id/orders/received', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid user id' });
    const orders = await Order.find({ seekerId: id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('helperId', 'name avatarUrl');
    return res.json({ orders });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
