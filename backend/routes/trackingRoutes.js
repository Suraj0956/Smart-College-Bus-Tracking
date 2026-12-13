const router = require('express').Router();
const c = require('../controllers/trackingController');
const { authenticate } = require('../middlewares/auth');

router.get('/snapshot', authenticate, c.snapshot);

module.exports = router;