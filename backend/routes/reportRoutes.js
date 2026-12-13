const router = require('express').Router();
const { query } = require('express-validator');
const c = require('../controllers/reportController');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');

const dateRule = (name) =>
  query(name)
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage(`${name} must be YYYY-MM-DD`)
    .bail()
    .isISO8601({ strict: true })
    .withMessage(`${name} is not a valid date`);

const range = [dateRule('from'), dateRule('to')];

router.use(authenticate, authorize('ADMIN', 'MANAGER'));
router.get('/daily-distance', range, validate, c.dailyDistance);
router.get('/bus-utilization', range, validate, c.busUtilization);
router.get('/route-performance', range, validate, c.routePerformance);
router.get('/delayed', c.delayed);
router.get('/today', c.today);

module.exports = router;