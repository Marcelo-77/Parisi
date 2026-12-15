const express = require('express');
const { body, param, query: queryValidator, validationResult } = require('express-validator');
const packingWithPalletService = require('../services/packingWithPalletService');
const pickingNoteOcrService = require('../services/pickingNoteOcrService');
const customerService = require('../services/customerService');
const { getSessionUserKey } = require('../middleware/auth');

const router = express.Router();

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: 'Invalid data', details: errors.array() });
  }
  next();
};

// Fast path: client sends a tiny header crop; server OCR returns text.
router.post(
  '/ocr',
  [body('imageDataUrl').isString().notEmpty()],
  handleValidationErrors,
  async (req, res) => {
    try {
      const result = await pickingNoteOcrService.recognize(req.body.imageDataUrl);
      const fields = result.fields || {};
      let customerAddressUpdate = { updated: false, reason: 'skipped' };

      if (fields.customerCode && fields.deliverToAddress) {
        try {
          customerAddressUpdate = await customerService.fillAddressIfEmpty(
            fields.customerCode,
            fields.deliverToAddress
          );
          if (customerAddressUpdate.updated) {
            console.log(
              `Customer ${fields.customerCode}: address filled from picking note OCR`
            );
          }
        } catch (customerError) {
          console.warn('Customer address fill skipped:', customerError.message || customerError);
          customerAddressUpdate = { updated: false, reason: 'error' };
        }
      }

      res.json({
        success: true,
        text: result.text,
        fields,
        customerAddressUpdate
      });
    } catch (error) {
      console.error('Error running packing OCR:', error);
      res.status(400).json({ success: false, error: error.message || 'OCR failed' });
    }
  }
);

router.get(
  '/',
  [
    queryValidator('pickingNumber').optional().trim(),
    queryValidator('customerCode').optional().trim(),
    queryValidator('transport').optional().trim(),
    queryValidator('packType').optional().trim(),
    queryValidator('trackingNumber').optional().trim(),
    queryValidator('uploadDate').optional().trim().isISO8601({ strict: true, strictSeparator: true })
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const data = await packingWithPalletService.list(req.query);
      res.json({ success: true, data, total: data.length });
    } catch (error) {
      console.error('Error listing packing with pallet:', error);
      res.status(500).json({ success: false, error: error.message || 'Error listing packing records' });
    }
  }
);

router.get(
  '/:id/photo',
  [param('id').isUUID()],
  handleValidationErrors,
  async (req, res) => {
    try {
      const photo = await packingWithPalletService.getPhoto(req.params.id);
      if (!photo?.buffer?.length) {
        return res.status(404).type('text/plain').send('Photo not found');
      }
      res.setHeader('Content-Type', photo.mimeType || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.send(photo.buffer);
    } catch (error) {
      console.error('Error loading packing photo:', error);
      return res.status(500).type('text/plain').send('Error loading photo');
    }
  }
);

router.get(
  '/:id',
  [param('id').isUUID()],
  handleValidationErrors,
  async (req, res) => {
    try {
      const data = await packingWithPalletService.getById(req.params.id);
      if (!data) return res.status(404).json({ success: false, error: 'Packing record not found' });
      res.json({ success: true, data });
    } catch (error) {
      console.error('Error loading packing with pallet:', error);
      res.status(500).json({ success: false, error: error.message || 'Error loading packing record' });
    }
  }
);

router.post(
  '/',
  [
    body('pickingNumber').isString().trim().notEmpty().isLength({ max: 40 }),
    body('customerCode').optional({ nullable: true }).isString().isLength({ max: 40 }),
    body('customerReference').optional({ nullable: true }).isString().isLength({ max: 80 }),
    body('soNumber').optional({ nullable: true }).isString().isLength({ max: 40 }),
    body('deliverToAddress').optional({ nullable: true }).isString(),
    body('packType').isString().trim().notEmpty(),
    body('packCount').optional({ nullable: true }),
    body('trackingNumber').optional({ nullable: true }).isString().isLength({ max: 80 }),
    body('freightAmount').optional({ nullable: true }),
    body('transport').optional({ nullable: true }).isString().isLength({ max: 40 }),
    body('parcelSize').optional({ nullable: true }).isString().isLength({ max: 20 }),
    body('express').optional({ nullable: true }),
    body('notes').optional({ nullable: true }).isString(),
    body('photoKind').optional({ nullable: true }).isString().isLength({ max: 20 }),
    body('storePhoto').optional({ nullable: true }),
    body('photoDataUrl').optional({ nullable: true }).isString(),
    body('items').optional({ nullable: true }).isArray()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const created = await packingWithPalletService.create(req.body, getSessionUserKey(req));
      res.status(201).json({ success: true, message: 'Packing saved', data: created });
    } catch (error) {
      console.error('Error creating packing with pallet:', error);
      res.status(400).json({ success: false, error: error.message || 'Error saving packing record' });
    }
  }
);

router.patch(
  '/:id',
  [
    param('id').isUUID(),
    body('pickingNumber').optional().isString().trim().isLength({ max: 40 }),
    body('customerCode').optional({ nullable: true }).isString().isLength({ max: 40 }),
    body('customerReference').optional({ nullable: true }).isString().isLength({ max: 80 }),
    body('soNumber').optional({ nullable: true }).isString().isLength({ max: 40 }),
    body('deliverToAddress').optional({ nullable: true }).isString(),
    body('packType').optional().isString().trim(),
    body('packCount').optional({ nullable: true }),
    body('trackingNumber').optional({ nullable: true }).isString().isLength({ max: 80 }),
    body('freightAmount').optional({ nullable: true }),
    body('transport').optional({ nullable: true }).isString().isLength({ max: 40 }),
    body('parcelSize').optional({ nullable: true }).isString().isLength({ max: 20 }),
    body('express').optional({ nullable: true }),
    body('notes').optional({ nullable: true }).isString(),
    body('photoKind').optional({ nullable: true }).isString().isLength({ max: 20 }),
    body('storePhoto').optional({ nullable: true }),
    body('photoDataUrl').optional({ nullable: true }).isString(),
    body('items').optional({ nullable: true }).isArray()
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const updated = await packingWithPalletService.update(req.params.id, req.body);
      res.json({ success: true, message: 'Packing updated', data: updated });
    } catch (error) {
      console.error('Error updating packing with pallet:', error);
      const status = /not found/i.test(error.message || '') ? 404 : 400;
      res.status(status).json({ success: false, error: error.message || 'Error updating packing record' });
    }
  }
);

router.delete(
  '/:id',
  [param('id').isUUID()],
  handleValidationErrors,
  async (req, res) => {
    try {
      const deleted = await packingWithPalletService.remove(req.params.id);
      res.json({ success: true, message: 'Packing deleted', data: deleted });
    } catch (error) {
      console.error('Error deleting packing with pallet:', error);
      const status = /not found/i.test(error.message || '') ? 404 : 400;
      res.status(status).json({ success: false, error: error.message || 'Error deleting packing record' });
    }
  }
);

module.exports = router;
