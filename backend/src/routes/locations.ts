import { Router } from 'express';
import {
  listLocations,
  createLocation,
  getLocation,
  updateLocation,
  deactivateLocation,
  createStockTransfer,
  listTransfers,
  getConsolidatedReport,
} from '../controllers/location.controller';

const router = Router();

router.get('/consolidated-report', getConsolidatedReport);
router.get('/', listLocations);
router.post('/', createLocation);
router.get('/:id', getLocation);
router.patch('/:id', updateLocation);
router.delete('/:id', deactivateLocation);

router.post('/:id/transfers', createStockTransfer);
router.get('/:id/transfers', listTransfers);

export default router;
