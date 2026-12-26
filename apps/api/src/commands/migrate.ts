import { migrate } from '../core/migrate.ts';

const done = await migrate();
console.log(done.length ? `Applied: ${done.join(', ')}` : 'Database is up to date');
