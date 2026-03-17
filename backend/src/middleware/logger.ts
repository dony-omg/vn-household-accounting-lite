import morgan from 'morgan';
import { env } from '../config/env';

// Use concise 'dev' format locally, combined Apache-style in production
const logger = morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev');

export default logger;
