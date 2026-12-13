const router = require('express').Router();
const { body } = require('express-validator');
const c = require('../controllers/routeController');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParam } = require('../middlewares/validators');

const rules = (create) => {
  const f = (n) => (create ? body(n) : body(n).optional());
  return [
    f('name').trim().notEmpty().withMessage('Name is required'),
    body('description').optional({ values: 'null' }).isString(),
    f('stopIds').isArray({ min: 1 }).withMessage('stopIds must be a non-empty array'),
    body('stopIds.*').isInt({ min: 1 }).withMessage('Each stop id must be a positive integer').toInt(),
  ];
};

router.use(authenticate);
router.get('/mine', authorize('STUDENT', 'DRIVER'), c.mine); // must be before /:id
router.get('/', authorize('ADMIN', 'MANAGER'), c.list);
router.get('/:id', authorize('ADMIN', 'MANAGER'), idParam, validate, c.getOne);
router.post('/', authorize('ADMIN'), rules(true), validate, c.create);
router.patch('/:id', authorize('ADMIN'), idParam, rules(false), validate, c.update);
router.delete('/:id', authorize('ADMIN'), idParam, validate, c.remove);

module.exports = router;