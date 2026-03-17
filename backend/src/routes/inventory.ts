import { Router } from 'express';
import {
  listItems,
  getItem,
  createItem,
  updateItem,
  deleteItem,
  listMovements,
  createMovement,
  getLowStockAlerts,
  getCogsSummary,
  getInventoryValuation,
} from '../controllers/inventory.controller';

const router = Router({ mergeParams: true });

router.get('/alerts/low-stock', getLowStockAlerts);
router.get('/cogs', getCogsSummary);
router.get('/valuation', getInventoryValuation);

router.get('/', listItems);
router.post('/', createItem);
router.get('/:itemId', getItem);
router.patch('/:itemId', updateItem);
router.delete('/:itemId', deleteItem);

router.get('/:itemId/movements', listMovements);
router.post('/:itemId/movements', createMovement);

export default router;
