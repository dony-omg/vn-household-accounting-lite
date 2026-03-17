import { Router } from 'express';
import { scanDocument, listDocuments, getDocument, linkDocument, deleteDocument } from '../controllers/ocr.controller';

const router = Router();

router.post('/scan', scanDocument);
router.get('/', listDocuments);
router.get('/:id', getDocument);
router.patch('/:id/link', linkDocument);
router.delete('/:id', deleteDocument);

export default router;
