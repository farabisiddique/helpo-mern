const express = require('express');
const Category = require('../models/Category');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

function slugify(s) {
  return String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ============================================================
// GET /api/categories — public list of approved+active categories.
// Used by OrderNew's <select> and the profile-edit multi-select.
// ============================================================
router.get('/', async (req, res, next) => {
  try {
    const cats = await Category.find({ active: true, pending: { $ne: true } })
      .sort({ sortOrder: 1, name: 1 })
      .select('slug name description iconName sortOrder')
      .lean();
    return res.json({ categories: cats });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/categories — propose a new category (requires auth).
// Creates a pending Category that's invisible to others until an admin
// approves it. The proposer can immediately reference the slug on their
// own profile; it shows up to others only after approval.
// Body: { name }
// ============================================================
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const name = (req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'name is required' });
    if (name.length > 80) return res.status(400).json({ error: 'name is too long' });

    const slug = slugify(name);
    if (!slug) return res.status(400).json({ error: 'name must contain a letter or number' });

    // If a category with this slug already exists, return it as-is — no
    // duplicates, and the proposer gets a usable slug either way.
    const existing = await Category.findOne({ slug });
    if (existing) return res.json({ category: existing });

    const cat = await Category.create({
      slug,
      name,
      pending: true,
      active: false,
      proposedBy: req.userId,
    });

    return res.status(201).json({ category: cat });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/categories/mine — fetch by slugs. Useful for the profile-edit
// multi-select to render its current selections (including pending ones
// the user proposed) without leaking other pending categories.
//
// ?slugs=a,b,c
// ============================================================
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const raw = String(req.query.slugs || '').trim();
    if (!raw) return res.json({ categories: [] });
    const slugs = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
    const cats = await Category.find({ slug: { $in: slugs } })
      .select('slug name description iconName sortOrder pending active proposedBy')
      .lean();
    // Only expose pending categories that the caller proposed themselves.
    const filtered = cats.filter((c) => {
      if (!c.pending) return true;
      return c.proposedBy?.toString() === req.userId;
    });
    return res.json({ categories: filtered });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
