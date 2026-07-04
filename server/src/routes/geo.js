const express = require('express');
const geocode = require('../lib/geocode');

const router = express.Router();

// Public — logged-out visitors need to geocode a place to search the map too.

// GET /api/geo/search?q=Boston — address/place -> candidate coordinates
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const results = await geocode.search(q, { limit: req.query.limit });
    return res.json({ results });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

// GET /api/geo/reverse?lat=..&lng=.. — coordinates -> a place label
router.get('/reverse', async (req, res, next) => {
  try {
    const place = await geocode.reverse(req.query.lat, req.query.lng);
    return res.json({ place });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

module.exports = router;
