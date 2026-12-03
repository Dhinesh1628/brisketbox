import express from 'express';
import { getAvailableDeliverySlots } from '../services/deliverySlotService.js';
import { getExpressAvailability } from '../services/expressDelivery.js';
import { cityForPincode, serviceCityFromName } from '../services/serviceArea.js';

const router = express.Router();

/**
 * GET /api/delivery/slots
 * Returns only future available delivery slots based on India time (Asia/Kolkata),
 * cut-off times before each slot, opening hours, and per-slot limits from config.
 */
router.get('/slots', async (req, res) => {
  try {
    const now = req.query.simulatedTime ? new Date(req.query.simulatedTime) : undefined;
    const slotsData = await getAvailableDeliverySlots({ now });
    res.json(slotsData);
  } catch (err) {
    console.error('[Delivery Slots Error]:', err);
    res.status(500).json({ error: 'Failed to retrieve delivery slots', details: err.message });
  }
});

/**
 * GET /api/delivery/express
 * Whether express delivery (fixed fee, delivered within N minutes) can be offered right now.
 * Optional ?pincode= or ?city= limits it to shops and riders in that city.
 */
router.get('/express', async (req, res) => {
  try {
    const city = cityForPincode(req.query.pincode) || serviceCityFromName(req.query.city) || null;
    res.json(await getExpressAvailability(new Date(), { city }));
  } catch (err) {
    console.error('[Express Availability Error]:', err);
    res.status(500).json({ error: 'Failed to check express availability' });
  }
});

export default router;
