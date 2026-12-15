const express = require('express');
const { body, param, query: queryValidator, validationResult } = require('express-validator');
const customerService = require('../services/customerService');

const router = express.Router();

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: 'Invalid data', details: errors.array() });
  }
  next();
};

const customerBodyValidators = [
  body('custNmCustomer').optional({ nullable: true }).isLength({ max: 100 }).trim(),
  body('custCdCode').optional({ nullable: true }).isLength({ max: 20 }).trim(),
  body('custDsAddress').optional({ nullable: true }).isLength({ max: 100 }).trim(),
  body('custDsRegion').optional({ nullable: true }).isLength({ max: 20 }).trim(),
  body('custDsPhone').optional({ nullable: true }).isLength({ max: 30 }).trim(),
  body('custDsCategory').optional({ nullable: true }).isLength({ max: 20 }).trim()
];

// GET /api/customers - list
router.get(
  '/',
  [
    queryValidator('custNmCustomer').optional().trim(),
    queryValidator('custCdCode').optional().trim(),
    queryValidator('custDsRegion').optional().trim(),
    queryValidator('custDsPhone').optional().trim(),
    queryValidator('custDsCategory').optional().trim()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const filters = {
        custNmCustomer: req.query.custNmCustomer,
        custCdCode: req.query.custCdCode,
        custDsRegion: req.query.custDsRegion,
        custDsPhone: req.query.custDsPhone,
        custDsCategory: req.query.custDsCategory
      };
      const list = await customerService.list(filters);
      res.json({ success: true, data: list, total: list.length });
    } catch (error) {
      console.error('Error listing customers:', error);
      res.status(500).json({
        success: false,
        error: 'Error listing customers',
        message: error.message
      });
    }
  }
);

// GET /api/customers/by-code/:code
router.get(
  '/by-code/:code',
  [param('code').isString().trim().notEmpty().isLength({ max: 40 })],
  handleValidationErrors,
  async (req, res) => {
    try {
      const customer = await customerService.getByCode(req.params.code);
      if (!customer) {
        return res.status(404).json({ success: false, error: 'Customer not found' });
      }
      res.json({ success: true, data: customer });
    } catch (error) {
      console.error('Error loading customer by code:', error);
      res.status(500).json({
        success: false,
        error: 'Error loading customer',
        message: error.message
      });
    }
  }
);

// GET /api/customers/:id
router.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  handleValidationErrors,
  async (req, res) => {
    try {
      const customer = await customerService.getById(req.params.id);
      if (!customer) {
        return res.status(404).json({ success: false, error: 'Customer not found' });
      }
      res.json({ success: true, data: customer });
    } catch (error) {
      console.error('Error loading customer:', error);
      res.status(500).json({
        success: false,
        error: 'Error loading customer',
        message: error.message
      });
    }
  }
);

// POST /api/customers - create
router.post('/', customerBodyValidators, handleValidationErrors, async (req, res) => {
  try {
    const created = await customerService.create(req.body);
    res.status(201).json({ success: true, message: 'Customer created', data: created });
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Error creating customer'
    });
  }
});

// PATCH /api/customers/:id - update
router.patch(
  '/:id',
  [param('id').isInt({ min: 1 }), ...customerBodyValidators],
  handleValidationErrors,
  async (req, res) => {
    try {
      const updated = await customerService.update(req.params.id, req.body);
      res.json({ success: true, message: 'Customer updated', data: updated });
    } catch (error) {
      console.error('Error updating customer:', error);
      const status = /not found/i.test(error.message || '') ? 404 : 400;
      res.status(status).json({
        success: false,
        error: error.message || 'Error updating customer'
      });
    }
  }
);

module.exports = router;
